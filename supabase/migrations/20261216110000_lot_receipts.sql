-- Every new receipt line has its own lot, even when the supplier did not
-- provide a lot code. Store balances and aggregate stock are posted together.
create function qr_service.received_lot(
  venue_id uuid, store_id uuid, ingredient_id uuid, quantity numeric, price integer,
  lot_code text, expiry date, received date, receipt_id uuid, receipt_line integer,
  supplier text, document text, origin text, reference_id uuid
) returns uuid language plpgsql security definer set search_path = '' as $$
declare lot_id uuid;
begin
  if not exists (select from qr_service.stock_stores s where s.id = store_id and s.venue = venue_id)
    or not exists (select from qr_service.ingredients i where i.id = ingredient_id and i.venue = venue_id)
  then raise invalid_parameter_value; end if;
  insert into qr_service.stock_lots(
    ingredient_id, lot_code, expires_on, received_on, unit_bani, receipt_id, receipt_line, supplier, document, origin
  ) values (ingredient_id, lot_code, expiry, received, price, receipt_id, receipt_line, supplier, document, origin)
    returning id into lot_id;
  update qr_service.ingredients i set unit_bani = price where i.id = ingredient_id;
  perform qr_service.post_lot(store_id, ingredient_id, lot_id, quantity, 'receipt', reference_id, document);
  return lot_id;
end;
$$;

create or replace function qr_service.confirm_bill_receipt(
  venue_slug text, delivery_id uuid, lines jsonb, received_on date, request_id uuid
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v uuid := qr_service.lock_bill_delivery(venue_slug, delivery_id, 'receive');
  kitchen uuid;
  bill record;
  previous qr_service.bill_receipts;
  posted jsonb;
  saved qr_service.bill_receipts;
  part record;
  actual_date date := coalesce(received_on, (now() at time zone 'Europe/Bucharest')::date);
begin
  select s.id into strict kitchen from qr_service.stock_stores s where s.venue = v and s.kind = 'kitchen';
  if request_id is null or not isfinite(actual_date)
    or actual_date > (now() at time zone 'Europe/Bucharest')::date or actual_date < date '0001-01-01'
    or jsonb_typeof(lines) is distinct from 'array' or jsonb_array_length(lines) not between 1 and 100
    or exists (
      select from jsonb_array_elements(lines) e where jsonb_typeof(e) <> 'object'
        or e - array['line','ingredient_id','quantity','lot','expires_on','store_id'] <> '{}'::jsonb
        or jsonb_typeof(e->'line') is distinct from 'number' or (e->>'line') !~ '^[0-9]{1,2}$'
        or jsonb_typeof(e->'ingredient_id') is distinct from 'string'
        or jsonb_typeof(e->'quantity') is distinct from 'number'
        or coalesce(jsonb_typeof(e->'lot'), 'null') not in ('string','null')
        or coalesce(length(btrim(e->>'lot')), 0) > 100
        or coalesce(jsonb_typeof(e->'expires_on'), 'null') not in ('string','null')
        or (e->>'expires_on' is not null and e->>'expires_on' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$')
        or coalesce(jsonb_typeof(e->'store_id'), 'null') not in ('string','null')
    ) then raise invalid_parameter_value; end if;
  select b.*, m.name as venue_name, f.name as company_name, f.cif
    into bill from qr_service.bill_deliveries d join qr_service.company_bills b on b.id = d.bill_id
    join qr_service.fiscal_companies f on f.id = b.company join public.menus m on m.id = d.venue
    where d.id = delivery_id;

  select jsonb_agg(jsonb_build_object(
    'line', p.line, 'ingredient_id', p.ingredient_id, 'quantity', trim_scale(p.quantity),
    'unit', bill.lines -> p.line -> 'unit', 'unit_bani', bill.lines -> p.line -> 'unit_bani',
    'lot', nullif(btrim(p.lot), ''), 'expires_on', p.expires_on, 'store_id', coalesce(p.store_id, kitchen),
    'store_name', (select s.name from qr_service.stock_stores s where s.id = coalesce(p.store_id, kitchen) and s.venue = v)
  ) order by p.line)
  into posted from jsonb_to_recordset(lines)
    p(line integer, ingredient_id uuid, quantity numeric, lot text, expires_on date, store_id uuid)
  where p.line between 0 and jsonb_array_length(bill.lines) - 1
    and p.quantity between 0.001 and 999999.999 and p.quantity = round(p.quantity, 3)
    and (p.expires_on is null or isfinite(p.expires_on));
  if posted is null or jsonb_array_length(posted) <> jsonb_array_length(lines)
    or (select count(distinct p.line) from jsonb_to_recordset(posted) p(line integer)) <> jsonb_array_length(lines)
  then raise invalid_parameter_value; end if;

  select * into previous from qr_service.bill_receipts r
    where r.actor = auth.uid() and r.request_id = confirm_bill_receipt.request_id;
  if found then
    if previous.delivery <> delivery_id or (received_on is not null and previous.received_on <> received_on)
      or (select jsonb_agg(jsonb_build_object(
        'line', p.line, 'ingredient_id', p.ingredient_id, 'quantity', trim_scale(p.quantity),
        'unit', p.unit, 'unit_bani', p.unit_bani, 'lot', p.lot, 'expires_on', p.expires_on,
        'store_id', coalesce(p.store_id, kitchen),
        'store_name', coalesce(p.store_name, (select s.name from qr_service.stock_stores s where s.id = coalesce(p.store_id, kitchen) and s.venue = v))
      ) order by p.line) from jsonb_to_recordset(previous.lines)
        p(line integer, ingredient_id uuid, quantity numeric, unit text, unit_bani integer,
          lot text, expires_on date, store_id uuid, store_name text)) is distinct from posted
    then raise serialization_failure; end if;
    return previous.id;
  end if;
  if exists (
    select from jsonb_to_recordset(posted) p(line integer, quantity numeric)
    left join qr_service.bill_progress(delivery_id) a on a.line = p.line
    where a.line is null or p.quantity > a.remaining
  ) then raise serialization_failure using message = 'Cantitatea depășește alocarea rămasă.'; end if;
  if exists (
    select from qr_service.invoices i where i.venue = v
      and lower(i.supplier) = lower(btrim(bill.supplier)) and lower(i.number) = lower(btrim(bill.number))
  ) then raise unique_violation; end if;
  if exists (
    select from jsonb_to_recordset(posted) p(store_id uuid)
    where not exists (select from qr_service.stock_stores s where s.id = p.store_id and s.venue = v)
  ) then raise invalid_parameter_value; end if;

  perform i.id from qr_service.ingredients i
    join jsonb_to_recordset(posted) p(ingredient_id uuid, unit text)
      on i.id = p.ingredient_id and i.unit = p.unit and i.venue = v
    order by i.id for update of i;
  if exists (
    select from jsonb_to_recordset(posted) p(ingredient_id uuid, unit text)
    where not exists (select from qr_service.ingredients i
      where i.id = p.ingredient_id and i.venue = v and i.unit = p.unit)
  ) then raise invalid_parameter_value; end if;

  insert into qr_service.bill_receipts(delivery, lines, request_id, actor, received_on, document)
    values (delivery_id, posted, request_id, auth.uid(), actual_date, '{}'::jsonb)
    on conflict do nothing returning * into saved;
  if not found then raise serialization_failure; end if;
  update qr_service.bill_receipts r set document = jsonb_build_object(
    'id', saved.id, 'number', saved.nir_number, 'received_on', saved.received_on, 'created_at', saved.created_at,
    'venue', bill.venue_name, 'company', jsonb_build_object('name', bill.company_name, 'cif', bill.cif),
    'supplier', bill.supplier, 'supplier_cif', bill.supplier_cif, 'invoice_number', bill.number,
    'issued_on', bill.issued_on, 'lines', (
      select jsonb_agg(p.item || jsonb_build_object('name', bill.lines -> (p.item->>'line')::integer -> 'name')
        order by (p.item->>'line')::integer) from jsonb_array_elements(posted) p(item)
    )
  ) where r.id = saved.id;
  for part in select * from jsonb_to_recordset(posted)
    p(line integer, ingredient_id uuid, quantity numeric, unit_bani integer, lot text, expires_on date, store_id uuid)
    order by p.ingredient_id, p.line
  loop
    perform qr_service.received_lot(v, part.store_id, part.ingredient_id, part.quantity, part.unit_bani,
      part.lot, part.expires_on, actual_date, saved.id, part.line, bill.supplier,
      'NIR ' || saved.nir_number || ' · Factură ' || bill.number || ' · ' || bill.supplier, 'receipt', saved.id);
  end loop;
  perform qr_service.touch(v);
  return saved.id;
exception when invalid_text_representation or datetime_field_overflow or invalid_datetime_format
  then raise invalid_parameter_value;
end;
$$;

-- A return follows the original receipt lot through the venue's stores.
-- Unidentified historical receipts cannot consume another lot.
create or replace function qr_service.return_bill_receipt(
  venue_slug text, receipt_id uuid, lines jsonb, reason text, request_id uuid
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  delivery uuid;
  v uuid;
  b uuid;
  r qr_service.bill_receipts;
  details jsonb := qr_service.bill_quantities(lines);
  part record;
  balance record;
  needed numeric;
  saved uuid;
begin
  select t.delivery into delivery from qr_service.bill_receipts t where t.id = receipt_id;
  if not found then raise insufficient_privilege; end if;
  v := qr_service.lock_bill_delivery(venue_slug, delivery, 'receive');
  select * into r from qr_service.bill_receipts t where t.id = receipt_id;
  select bill_id into b from qr_service.bill_deliveries where id = delivery;
  if exists (select from qr_service.bill_events e where e.actor = auth.uid() and e.request_id = return_bill_receipt.request_id)
  then return qr_service.bill_event(b, delivery, null, receipt_id, 'return', details, reason, request_id); end if;
  if exists (
    select from jsonb_to_recordset(details) p(line integer, quantity numeric)
    left join jsonb_to_recordset(r.lines) s(line integer, quantity numeric) on s.line = p.line
    left join lateral (
      select sum(q.quantity) quantity from qr_service.bill_events e
      cross join lateral jsonb_to_recordset(e.details) q(line integer, quantity numeric)
      where e.kind = 'return' and e.receipt = receipt_id and q.line = p.line
    ) old on true
    where s.line is null or p.quantity > s.quantity - coalesce(old.quantity, 0)
  ) then raise serialization_failure; end if;
  perform i.id from qr_service.ingredients i
    join jsonb_to_recordset(r.lines) p(ingredient_id uuid) on p.ingredient_id = i.id
    where i.venue = v order by i.id for update of i;
  -- Require exactly one original lot for every requested receipt line.
  if exists (
    select from jsonb_to_recordset(details) p(line integer, quantity numeric)
    join jsonb_to_recordset(r.lines) s(line integer, ingredient_id uuid) on s.line = p.line
    where (select count(*) from qr_service.stock_lots l
      where l.receipt_id = return_bill_receipt.receipt_id and l.receipt_line = p.line
        and l.ingredient_id = s.ingredient_id and l.origin = 'receipt') <> 1
  ) then raise exception 'Lotul recepției nu este identificat.' using errcode = 'PT409'; end if;
  saved := qr_service.bill_event(b, delivery, null, receipt_id, 'return', details, reason, request_id);
  for part in
    select p.line, p.quantity, s.ingredient_id, l.id lot_id
    from jsonb_to_recordset(details) p(line integer, quantity numeric)
    join jsonb_to_recordset(r.lines) s(line integer, ingredient_id uuid) on s.line = p.line
    join qr_service.stock_lots l on l.receipt_id = return_bill_receipt.receipt_id
      and l.receipt_line = p.line and l.ingredient_id = s.ingredient_id and l.origin = 'receipt'
    order by s.ingredient_id, p.line
  loop
    needed := part.quantity;
    for balance in
      select lb.store_id, lb.quantity from qr_service.lot_balances lb
      join qr_service.stock_stores s on s.id = lb.store_id and s.venue = v
      where lb.lot_id = part.lot_id and lb.ingredient_id = part.ingredient_id and lb.quantity > 0
      order by lb.store_id
    loop
      exit when needed = 0;
      perform qr_service.post_lot(balance.store_id, part.ingredient_id, part.lot_id,
        -least(needed, balance.quantity), 'supplier_return', saved,
        'Retur furnizor · NIR ' || r.nir_number || ' · ' || btrim(reason));
      needed := needed - least(needed, balance.quantity);
    end loop;
    if needed > 0 then
      raise exception 'Stoc insuficient în lotul recepției.' using errcode = 'PT409',
        detail = (part.quantity - needed)::text;
    end if;
  end loop;
  perform qr_service.touch_bill(b);
  return saved;
end;
$$;


-- Direct invoices remain available for venues without a fiscal association.
-- The same receipt metadata can be captured without changing the RPC signature.
create or replace function qr_service.receive_invoice(
  venue_slug text, supplier_name text, invoice_number text, invoice_date date,
  entries jsonb, retry_key uuid
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v uuid := qr_service.require_capability(venue_slug, 'receive');
  provider text := btrim(supplier_name);
  doc text := btrim(invoice_number);
  receipt qr_service.invoices;
  kitchen uuid;
  part record;
begin
  if retry_key is null or invoice_date is null or not isfinite(invoice_date)
    or invoice_date > (now() at time zone 'Europe/Bucharest')::date
    or provider is null or provider !~ '[^[:space:]]' or length(provider) > 100
    or doc is null or doc !~ '[^[:space:]]' or length(doc) > 60
    or jsonb_typeof(entries) is distinct from 'array' or jsonb_array_length(entries) not between 1 and 100
  then raise invalid_parameter_value; end if;
  if not qr_service.can_venue(v, 'costs') and exists (
    select from jsonb_array_elements(entries) e where e->>'unit_bani' is not null
  ) then raise insufficient_privilege; end if;
  if exists (
    select from jsonb_array_elements(entries) e where jsonb_typeof(e) <> 'object'
      or e - array['ingredient_id','unit','quantity','unit_bani','lot','expires_on','store_id'] <> '{}'::jsonb
      or jsonb_typeof(e->'ingredient_id') is distinct from 'string'
      or jsonb_typeof(e->'unit') is distinct from 'string'
      or jsonb_typeof(e->'quantity') is distinct from 'number'
      or coalesce(jsonb_typeof(e->'unit_bani'), 'null') not in ('number','null')
      or (e->>'unit_bani' is not null and e->>'unit_bani' !~ '^[0-9]{1,8}$')
      or coalesce(jsonb_typeof(e->'lot'), 'null') not in ('string','null')
      or coalesce(length(btrim(e->>'lot')), 0) > 100
      or coalesce(jsonb_typeof(e->'expires_on'), 'null') not in ('string','null')
      or (e->>'expires_on' is not null and e->>'expires_on' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$')
      or coalesce(jsonb_typeof(e->'store_id'), 'null') not in ('string','null')
  ) then raise invalid_parameter_value; end if;

  insert into qr_service.invoices(venue, supplier, number, issued_on, lines, request_id)
    values (v, provider, doc, invoice_date, entries, retry_key)
    on conflict do nothing returning * into receipt;
  if not found then
    select * into receipt from qr_service.invoices i where i.venue = v and i.request_id = retry_key;
    if not found then raise unique_violation; end if;
    if (provider, doc, invoice_date, entries) is distinct from
      (receipt.supplier, receipt.number, receipt.issued_on, receipt.lines) then raise serialization_failure; end if;
    return receipt.id;
  end if;
  select s.id into strict kitchen from qr_service.stock_stores s where s.venue = v and s.kind = 'kitchen';
  if (select count(distinct p.ingredient_id) from jsonb_to_recordset(entries) p(ingredient_id uuid))
    <> jsonb_array_length(entries) then raise invalid_parameter_value; end if;
  -- Lock ingredients before posting any lot, in the same order as service.
  perform i.id from qr_service.ingredients i
    join jsonb_to_recordset(entries) p(ingredient_id uuid, unit text)
      on i.id = p.ingredient_id and i.unit = p.unit and i.venue = v order by i.id for update of i;
  for part in
    select p.*, t.ordinality::integer - 1 as line
    from jsonb_array_elements(entries) with ordinality t(item, ordinality)
    cross join lateral jsonb_to_record(t.item)
      p(ingredient_id uuid, unit text, quantity numeric, unit_bani integer, lot text, expires_on date, store_id uuid)
    order by p.ingredient_id
  loop
    if part.quantity not between 0.001 and 999999.999 or part.quantity <> round(part.quantity, 3)
      or (part.expires_on is not null and not isfinite(part.expires_on))
      or not exists (select from qr_service.ingredients i
        where i.id = part.ingredient_id and i.venue = v and i.unit = part.unit)
    then raise invalid_parameter_value; end if;
    perform qr_service.received_lot(v, coalesce(part.store_id, kitchen), part.ingredient_id, part.quantity,
      part.unit_bani, nullif(btrim(part.lot), ''), part.expires_on, qr_service.lot_today(),
      null, part.line, provider, 'Factură ' || doc || ' · ' || provider, 'invoice', receipt.id);
  end loop;
  perform qr_service.touch(v);
  return receipt.id;
exception when invalid_text_representation or datetime_field_overflow or invalid_datetime_format
  then raise invalid_parameter_value;
end;
$$;

-- An unlinked purchase is a receipt of its own. Linked purchases are posted
-- through the invoice flow and the existing trigger prevents a second posting.
create or replace function qr_service.resolve_purchase(venue_slug text, purchase_id uuid, receive boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v uuid := qr_service.require_capability(venue_slug, case when $3 then 'receive' else 'supply' end);
  supplier_name text;
  kitchen uuid;
  part record;
begin
  if receive is null then raise invalid_parameter_value; end if;
  update qr_service.purchases set status = case when receive then 'received' else 'cancelled' end,
    resolved_at = clock_timestamp()
    where id = $2 and venue = v and status = 'open' returning supplier into supplier_name;
  if not found then raise serialization_failure; end if;
  if receive then
    select s.id into strict kitchen from qr_service.stock_stores s where s.venue = v and s.kind = 'kitchen';
    perform i.id from qr_service.ingredients i join qr_service.purchase_lines l on l.ingredient_id = i.id
      where l.purchase_id = $2 and i.venue = v order by i.id for update of i;
    for part in select l.*, (row_number() over (order by l.ingredient_id) - 1)::integer as line
      from qr_service.purchase_lines l where l.purchase_id = $2 order by l.ingredient_id
    loop
      perform qr_service.received_lot(v, kitchen, part.ingredient_id, part.quantity, part.unit_bani,
        null, null, qr_service.lot_today(), null, part.line, supplier_name,
        'Recepție · ' || supplier_name || ' · ' || purchase_id, 'purchase', purchase_id);
    end loop;
  end if;
  perform qr_service.touch(v);
end;
$$;

create function qr_service.receiving_stores(venue_slug text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v uuid := qr_service.require_capability(venue_slug, 'receive');
begin
  return coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name, 'kind', s.kind)
    order by case s.kind when 'kitchen' then 0 when 'bar' then 1 else 2 end, s.name, s.id)
    from qr_service.stock_stores s where s.venue = v), '[]'::jsonb);
end;
$$;
create function public.receiving_stores(venue_slug text) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select qr_service.receiving_stores($1)
$$;

revoke execute on function qr_service.received_lot, qr_service.receiving_stores, public.receiving_stores
  from public, anon, authenticated, service_role;
grant execute on function qr_service.receiving_stores, public.receiving_stores to authenticated;
notify pgrst, 'reload schema';
