-- Delivery allocations remain as originally accepted. Subsequent changes are
-- recorded separately, so a transfer or a shortage never rewrites the bill.
alter table qr_service.bill_deliveries drop constraint bill_deliveries_lines_check;
alter table qr_service.bill_deliveries add constraint bill_deliveries_lines_check
  check (jsonb_array_length(lines) between 0 and 100);

create table qr_service.bill_events (
  id uuid primary key default gen_random_uuid(),
  bill uuid not null references qr_service.company_bills on delete cascade,
  delivery uuid references qr_service.bill_deliveries on delete cascade,
  destination uuid references qr_service.bill_deliveries on delete cascade,
  receipt uuid references qr_service.bill_receipts on delete cascade,
  kind text not null check (kind in ('resolve','close','transfer','return','storno')),
  details jsonb not null,
  reason text not null,
  amount_bani bigint check (amount_bani >= 0),
  actor uuid references auth.users on delete set null,
  request_id uuid not null,
  created_at timestamptz not null default now(),
  unique (actor, request_id)
);
create index bill_events_delivery on qr_service.bill_events(delivery);
create index bill_events_destination on qr_service.bill_events(destination);
create index bill_events_receipt on qr_service.bill_events(receipt);
create index bill_events_bill on qr_service.bill_events(bill);
create unique index bill_storno_reference on qr_service.bill_events(bill, lower(reason)) where kind = 'storno';
alter table qr_service.bill_events enable row level security;
revoke all on qr_service.bill_events from public, anon, authenticated, service_role;

-- Number and date are assigned once. Older receipts get numbers and their
-- recorded local date; the source invoice and posted lines remain unchanged.
alter table qr_service.bill_receipts
  add column nir_number bigint generated always as identity,
  add column received_on date,
  add column document jsonb;
update qr_service.bill_receipts r set
  received_on = (r.created_at at time zone 'Europe/Bucharest')::date,
  document = jsonb_build_object(
    'id', r.id, 'number', r.nir_number, 'received_on', (r.created_at at time zone 'Europe/Bucharest')::date,
    'created_at', r.created_at, 'venue', m.name, 'company', jsonb_build_object('name', f.name, 'cif', f.cif),
    'supplier', b.supplier, 'supplier_cif', b.supplier_cif, 'invoice_number', b.number, 'issued_on', b.issued_on,
    'lines', (select jsonb_agg(jsonb_build_object(
      'line', p.line, 'name', b.lines -> p.line -> 'name', 'ingredient_id', p.ingredient_id,
      'quantity', p.quantity, 'unit', p.unit, 'unit_bani', p.unit_bani, 'lot', null, 'expires_on', null
    ) order by p.line) from jsonb_to_recordset(r.lines)
      p(line integer, ingredient_id uuid, quantity numeric, unit text, unit_bani integer))
  )
from qr_service.bill_deliveries d join qr_service.company_bills b on b.id = d.bill_id
join qr_service.fiscal_companies f on f.id = b.company
join public.menus m on true
where r.delivery = d.id and m.id = d.venue;
alter table qr_service.bill_receipts alter column received_on set not null,
  alter column document set not null;
create unique index bill_receipts_nir_number on qr_service.bill_receipts(nir_number);

-- Serialize all operations on one invoice, and hold the current company links
-- against reassignment until commit. Company editing locks the firm first.
create function qr_service.lock_bill_delivery(venue_slug text, target uuid, capability text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v uuid := qr_service.require_capability(venue_slug, capability);
  firm uuid;
  bill_id uuid;
begin
  select b.company, b.id into firm, bill_id
  from qr_service.bill_deliveries d join qr_service.company_bills b on b.id = d.bill_id
  where d.id = target and d.venue = v;
  if not found then raise insufficient_privilege; end if;
  perform from qr_service.fiscal_companies f where f.id = firm for share;
  perform from public.menus m join qr_service.company_venues cv on cv.venue = m.id
    where cv.company = firm order by m.id for share of m;
  if not exists (
    select from qr_service.company_venues cv join public.menus m on m.id = cv.venue
    join qr_service.fiscal_companies f on f.id = cv.company and f.owner_id = m.owner_id
    where cv.venue = v and cv.company = firm
  ) then raise insufficient_privilege; end if;
  perform from qr_service.company_bills b where b.id = bill_id for update;
  return v;
end;
$$;

-- Effective allocation includes transfers. Resolutions consume outstanding
-- quantities, while physical returns never reopen a delivery.
create function qr_service.bill_progress(target uuid)
returns table(line integer, original_quantity numeric, quantity numeric, received numeric, closed numeric, remaining numeric)
language sql stable set search_path = '' as $$
  with movements as (
    select p.line, p.quantity from qr_service.bill_deliveries d
      cross join lateral jsonb_to_recordset(d.lines) p(line integer, quantity numeric) where d.id = target
    union all
    select p.line, p.quantity from qr_service.bill_events e
      cross join lateral jsonb_to_recordset(e.details) p(line integer, quantity numeric)
      where e.kind = 'transfer' and e.destination = target
    union all
    select p.line, -p.quantity from qr_service.bill_events e
      cross join lateral jsonb_to_recordset(e.details) p(line integer, quantity numeric)
      where e.kind = 'transfer' and e.delivery = target
  ), effective as (
    select line, sum(quantity) quantity from movements group by line
  ), original as (
    select p.line, p.quantity from qr_service.bill_deliveries d
      cross join lateral jsonb_to_recordset(d.lines) p(line integer, quantity numeric) where d.id = target
  ), received as (
    select p.line, sum(p.quantity) quantity from qr_service.bill_receipts r
      cross join lateral jsonb_to_recordset(r.lines) p(line integer, quantity numeric)
      where r.delivery = target group by p.line
  ), closed as (
    select p.line, sum(p.quantity) quantity from qr_service.bill_events e
      cross join lateral jsonb_to_recordset(e.details) p(line integer, quantity numeric)
      where e.delivery = target and e.kind in ('resolve','close') group by p.line
  )
  select e.line, coalesce(o.quantity, 0), e.quantity, coalesce(r.quantity, 0), coalesce(c.quantity, 0),
    e.quantity - coalesce(r.quantity, 0) - coalesce(c.quantity, 0)
  from effective e left join original o using (line) left join received r using (line)
    left join closed c using (line)
$$;

-- Only numeric, positive, three-decimal quantities and unique source indices.
create function qr_service.bill_quantities(entries jsonb) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare normalized jsonb;
begin
  if jsonb_typeof(entries) is distinct from 'array' or jsonb_array_length(entries) not between 1 and 100
    or exists (
      select from jsonb_array_elements(entries) e where jsonb_typeof(e) <> 'object'
        or e - array['line','quantity'] <> '{}'::jsonb
        or jsonb_typeof(e->'line') is distinct from 'number' or (e->>'line') !~ '^[0-9]{1,2}$'
        or jsonb_typeof(e->'quantity') is distinct from 'number'
    ) then raise invalid_parameter_value; end if;
  select jsonb_agg(jsonb_build_object('line', p.line, 'quantity', trim_scale(p.quantity)) order by p.line)
  into normalized from jsonb_to_recordset(entries) p(line integer, quantity numeric)
  where p.quantity between 0.001 and 999999.999 and p.quantity = round(p.quantity, 3)
  having count(distinct p.line) = jsonb_array_length(entries);
  if normalized is null then raise invalid_parameter_value; end if;
  return normalized;
end;
$$;

-- Event retry keys are shared across transfers, resolutions, returns and
-- credits. A repeated key must describe the same operation.
create function qr_service.bill_event(
  bill_id uuid, delivery_id uuid, destination_id uuid, receipt_id uuid,
  event_kind text, event_details jsonb, event_reason text, retry_key uuid
) returns uuid language plpgsql security definer set search_path = '' as $$
declare saved uuid; previous qr_service.bill_events;
begin
  if retry_key is null or auth.uid() is null or coalesce(length(btrim(event_reason)), 0) not between 1 and 500
  then raise invalid_parameter_value; end if;
  insert into qr_service.bill_events(bill, delivery, destination, receipt, kind, details, reason, actor, request_id)
    values (bill_id, delivery_id, destination_id, receipt_id, event_kind, event_details, btrim(event_reason), auth.uid(), retry_key)
    on conflict (actor, request_id) do nothing returning id into saved;
  if saved is not null then return saved; end if;
  select * into previous from qr_service.bill_events where actor = auth.uid() and request_id = retry_key;
  if (previous.bill, previous.delivery, previous.destination, previous.receipt, previous.kind, previous.details, previous.reason)
    is distinct from (bill_id, delivery_id, destination_id, receipt_id, event_kind, event_details, btrim(event_reason))
  then raise serialization_failure; end if;
  return previous.id;
end;
$$;

revoke execute on function qr_service.lock_bill_delivery, qr_service.bill_progress,
  qr_service.bill_quantities, qr_service.bill_event from public, anon, authenticated, service_role;
