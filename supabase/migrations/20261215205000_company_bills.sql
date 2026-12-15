-- One source document per company. Both manual imports and confirmed SPV
-- downloads create delivery plans. Posting stock is a separate operation.
create table qr_service.company_bills (
  id uuid primary key default gen_random_uuid(),
  company uuid not null references qr_service.fiscal_companies on delete cascade,
  supplier text not null check (length(supplier) between 1 and 100),
  supplier_cif text check (supplier_cif ~ '^[0-9]{2,10}$'),
  number text not null check (length(number) between 1 and 60),
  issued_on date not null check (isfinite(issued_on)),
  lines jsonb not null check (jsonb_array_length(lines) between 1 and 100),
  message_id text check (message_id ~ '^[0-9]{1,32}$'),
  created_at timestamptz not null default now(),
  request_id uuid not null,
  payload_hash bytea not null,
  unique (company, request_id),
  unique (company, message_id)
);
create unique index company_bill_document
  on qr_service.company_bills(company, lower(supplier), lower(number));
create unique index company_bill_supplier_cif
  on qr_service.company_bills(company, supplier_cif, lower(number)) where supplier_cif is not null;

create table qr_service.bill_deliveries (
  id uuid primary key default gen_random_uuid(),
  bill_id uuid not null references qr_service.company_bills on delete cascade,
  venue uuid not null references public.menus on delete cascade,
  lines jsonb not null check (jsonb_array_length(lines) between 1 and 100),
  unique (bill_id, venue)
);
create index bill_deliveries_venue on qr_service.bill_deliveries(venue);
alter table qr_service.company_bills enable row level security;
alter table qr_service.bill_deliveries enable row level security;
revoke all on qr_service.company_bills, qr_service.bill_deliveries
  from public, anon, authenticated, service_role;

-- Lock the same menu row as company assignment, including when a membership
-- does not yet exist. Check the link only after acquiring that lock.
create function qr_service.guard_legacy_receipt() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform from public.menus where id = new.venue for update;
  if exists (select from qr_service.company_venues where venue = new.venue) then
    raise exception 'Repartizează factura în firmă înainte de recepția la locație.' using errcode = 'PT409';
  end if;
  return new;
end;
$$;
create trigger guard_legacy_receipt before insert on qr_service.invoices
  for each row execute function qr_service.guard_legacy_receipt();

-- Preserve source order. Delivery line numbers are zero-based offsets into
-- this array. Reject unrecognized fields and JSON strings posing as numbers.
create function qr_service.normalize_bill_lines(entries jsonb) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare
  normalized jsonb;
begin
  if jsonb_typeof(entries) is distinct from 'array' or jsonb_array_length(entries) not between 1 and 100
    or exists (
      select from jsonb_array_elements(entries) e
      where jsonb_typeof(e) <> 'object' or e - array['name','quantity','unit','unit_bani'] <> '{}'::jsonb
        or jsonb_typeof(e->'name') is distinct from 'string'
        or jsonb_typeof(e->'quantity') is distinct from 'number'
        or jsonb_typeof(e->'unit') is distinct from 'string'
        or jsonb_typeof(e->'unit_bani') is distinct from 'number' or (e->>'unit_bani') !~ '^[0-9]{1,8}$'
    )
  then raise invalid_parameter_value; end if;

  select jsonb_agg(jsonb_build_object(
    'name', item, 'quantity', trim_scale(qty), 'unit', entry->'unit', 'unit_bani', entry->'unit_bani'
  ) order by idx) into normalized
  from (
    select e as entry, idx, btrim(regexp_replace(e->>'name', '[[:space:]]+', ' ', 'g')) as item,
      (e->>'quantity')::numeric as qty
    from jsonb_array_elements(entries) with ordinality as t(e, idx)
  ) source
  where length(item) between 1 and 100 and entry->>'unit' in ('kg','l','buc')
    and qty between 0.001 and 999999.999 and qty = round(qty, 3)
  having count(*) = jsonb_array_length(entries);
  if normalized is null then raise invalid_parameter_value; end if;
  return normalized;
end;
$$;

create function qr_service.normalize_bill_allocations(destinations jsonb, source_lines jsonb) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare
  n integer := jsonb_array_length(source_lines);
  normalized jsonb;
begin
  if jsonb_typeof(destinations) is distinct from 'array' or jsonb_array_length(destinations) = 0
    or exists (
      select from jsonb_array_elements(destinations) d
      where jsonb_typeof(d) <> 'object' or d - array['slug','lines'] <> '{}'::jsonb
        or jsonb_typeof(d->'slug') is distinct from 'string' or d->>'slug' !~ '[^[:space:]]'
        or jsonb_typeof(d->'lines') is distinct from 'array' or jsonb_array_length(d->'lines') not between 1 and n
    )
  then raise invalid_parameter_value; end if;
  if exists (
    select from jsonb_array_elements(destinations) d
    cross join lateral jsonb_array_elements(d->'lines') e
    where jsonb_typeof(e) <> 'object' or e - array['line','quantity'] <> '{}'::jsonb
      or jsonb_typeof(e->'line') is distinct from 'number' or (e->>'line') !~ '^[0-9]{1,2}$'
      or jsonb_typeof(e->'quantity') is distinct from 'number'
  ) then raise invalid_parameter_value; end if;

  -- Each valid destination and each valid line must occur exactly once.
  -- Sorting here also makes the retry fingerprint independent of UI order.
  select jsonb_agg(jsonb_build_object('slug', d.slug, 'lines', a.parts) order by d.slug)
  into normalized
  from jsonb_to_recordset(destinations) d(slug text, lines jsonb)
  cross join lateral (
    select jsonb_agg(jsonb_build_object(
      'line', p.line, 'quantity', trim_scale(p.quantity)
    ) order by p.line) as parts
    from jsonb_to_recordset(d.lines) p(line integer, quantity numeric)
    where p.line between 0 and n - 1
      and p.quantity between 0.001 and 999999.999 and p.quantity = round(p.quantity, 3)
    having count(distinct p.line) = jsonb_array_length(d.lines)
  ) a
  having count(distinct d.slug) = jsonb_array_length(destinations);
  if normalized is null then raise invalid_parameter_value; end if;

  -- Checking from the source side catches missing lines as well as over-
  -- and under-allocation. Quantities are exact decimals throughout.
  if exists (
    select from jsonb_array_elements(source_lines) with ordinality s(item, idx)
    left join (
      select p.line, sum(p.quantity) as total
      from jsonb_to_recordset(normalized) d(lines jsonb)
      cross join lateral jsonb_to_recordset(d.lines) p(line integer, quantity numeric)
      group by p.line
    ) t on t.line = s.idx - 1
    where (s.item->>'quantity')::numeric is distinct from t.total
  ) then raise invalid_parameter_value; end if;
  return normalized;
end;
$$;

create function qr_service.allocate_company_bill(
  venue_slug text, buyer_cif text, supplier_name text, seller_cif text, invoice_number text, invoice_date date,
  entries jsonb, allocations jsonb, retry_key uuid, download_id text, proof text
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  origin uuid := qr_service.require_venue(venue_slug, true);
  caller uuid := auth.uid();
  firm uuid;
  provider text := btrim(regexp_replace(supplier_name, '[[:space:]]+', ' ', 'g'));
  tax_id text := nullif(btrim(seller_cif), '');
  doc text := btrim(regexp_replace(invoice_number, '[[:space:]]+', ' ', 'g'));
  msg text := nullif(btrim(download_id), '');
  ticket text := nullif(btrim(proof), '');
  source_lines jsonb;
  distribution jsonb;
  fingerprint bytea;
  previous qr_service.company_bills;
  saved uuid;
  destination uuid;
  target_slug text;
begin
  if retry_key is null or buyer_cif is null or buyer_cif !~ '^[1-9][0-9]{1,9}$'
    or provider is null or length(provider) not between 1 and 100
    or doc is null or length(doc) not between 1 and 60 or tax_id !~ '^[0-9]{2,10}$'
    or invoice_date is null or not isfinite(invoice_date) or invoice_date < date '0001-01-01'
    or invoice_date > (now() at time zone 'Europe/Bucharest')::date
    or msg !~ '^[0-9]{1,32}$' or (msg is null and ticket is not null)
  then raise invalid_parameter_value; end if;

  source_lines := qr_service.normalize_bill_lines(entries);
  distribution := qr_service.normalize_bill_allocations(allocations, source_lines);

  -- Match the assignment lock order. Hold all current memberships through
  -- duplicate detection, delivery creation and commit, including the origin.
  select f.id into firm from qr_service.fiscal_companies f
    where f.owner_id = caller and f.cif = buyer_cif for share;
  if not found then raise insufficient_privilege; end if;
  perform from public.menus m join qr_service.company_venues cv on cv.venue = m.id
    where cv.company = firm order by m.id for share of m;
  perform from qr_service.company_venues cv where cv.company = firm order by cv.venue for share;
  if not exists (select from qr_service.company_venues where venue = origin and company = firm)
  then raise insufficient_privilege; end if;
  for target_slug in select d.slug from jsonb_to_recordset(distribution) d(slug text) loop
    destination := qr_service.require_venue(target_slug, true);
    if not exists (select from qr_service.company_venues where venue = destination and company = firm)
    then raise insufficient_privilege; end if;
  end loop;

  if msg is not null then
    perform qr_service.verify_spv_download(venue_slug, buyer_cif, msg, ticket);
  end if;
  -- Proof authenticates a download and may expire. It is never stored as
  -- invoice content. The message ID identifies the production source.
  fingerprint := sha256(convert_to(jsonb_build_array(
    origin, buyer_cif, provider, tax_id, doc, invoice_date, source_lines, distribution, msg
  )::text, 'UTF8'));
  insert into qr_service.company_bills(
    company, supplier, supplier_cif, number, issued_on, lines, message_id, request_id, payload_hash
  ) values (firm, provider, tax_id, doc, invoice_date, source_lines, msg, retry_key, fingerprint)
  on conflict do nothing returning id into saved;
  if not found then
    select * into previous from qr_service.company_bills b where b.company = firm and b.request_id = retry_key;
    if not found then raise unique_violation; end if;
    if previous.payload_hash <> fingerprint then raise serialization_failure; end if;
    return previous.id;
  end if;

  if exists (
    select from qr_service.invoices i join qr_service.company_venues cv on cv.venue = i.venue
    where cv.company = firm
      and lower(btrim(regexp_replace(i.supplier, '[[:space:]]+', ' ', 'g'))) = lower(provider)
      and lower(btrim(regexp_replace(i.number, '[[:space:]]+', ' ', 'g'))) = lower(doc)
  ) then raise unique_violation using message = 'Factura a fost deja recepționată într-o locație a firmei.'; end if;

  insert into qr_service.bill_deliveries(bill_id, venue, lines)
    select saved, m.id, d.lines from jsonb_to_recordset(distribution) d(slug text, lines jsonb)
    join public.menus m on m.slug = d.slug and m.owner_id = caller
    join qr_service.company_venues cv on cv.venue = m.id and cv.company = firm;
  for destination in select cv.venue from qr_service.company_venues cv where cv.company = firm order by cv.venue loop
    perform qr_service.touch(destination);
  end loop;
  return saved;
end;
$$;

create function public.allocate_company_bill(
  venue_slug text, buyer_cif text, supplier_name text, supplier_cif text, invoice_number text, issued_on date,
  lines jsonb, allocations jsonb, request_id uuid, message_id text, proof text
) returns uuid language sql security invoker set search_path = '' as $$
  select qr_service.allocate_company_bill($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
$$;
revoke execute on function qr_service.guard_legacy_receipt, qr_service.normalize_bill_lines,
  qr_service.normalize_bill_allocations, qr_service.allocate_company_bill, public.allocate_company_bill
  from public, anon, authenticated, service_role;
grant execute on function qr_service.allocate_company_bill, public.allocate_company_bill to authenticated;

notify pgrst, 'reload schema';
