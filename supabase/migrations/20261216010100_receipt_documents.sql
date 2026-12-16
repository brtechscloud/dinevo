create function qr_service.confirm_bill_receipt(
  venue_slug text, delivery_id uuid, lines jsonb, received_on date, request_id uuid
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v uuid := qr_service.lock_bill_delivery(venue_slug, delivery_id, 'receive');
  bill record;
  previous qr_service.bill_receipts;
  posted jsonb;
  saved qr_service.bill_receipts;
  part record;
  actual_date date := coalesce(received_on, (now() at time zone 'Europe/Bucharest')::date);
begin
  if request_id is null or not isfinite(actual_date)
    or actual_date > (now() at time zone 'Europe/Bucharest')::date
    or actual_date < date '0001-01-01'
    or jsonb_typeof(lines) is distinct from 'array' or jsonb_array_length(lines) not between 1 and 100
    or exists (
      select from jsonb_array_elements(lines) e where jsonb_typeof(e) <> 'object'
        or e - array['line','ingredient_id','quantity','lot','expires_on'] <> '{}'::jsonb
        or jsonb_typeof(e->'line') is distinct from 'number' or (e->>'line') !~ '^[0-9]{1,2}$'
        or jsonb_typeof(e->'ingredient_id') is distinct from 'string'
        or jsonb_typeof(e->'quantity') is distinct from 'number'
        or coalesce(jsonb_typeof(e->'lot'), 'null') not in ('string','null')
        or coalesce(length(btrim(e->>'lot')), 0) > 100
        or coalesce(jsonb_typeof(e->'expires_on'), 'null') not in ('string','null')
        or (e->>'expires_on' is not null and e->>'expires_on' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$')
    ) then raise invalid_parameter_value; end if;
  select b.*, m.name as venue_name, f.name as company_name, f.cif
    into bill from qr_service.bill_deliveries d join qr_service.company_bills b on b.id = d.bill_id
    join qr_service.fiscal_companies f on f.id = b.company join public.menus m on m.id = d.venue
    where d.id = delivery_id;

  select jsonb_agg(jsonb_build_object(
    'line', p.line, 'ingredient_id', p.ingredient_id, 'quantity', trim_scale(p.quantity),
    'unit', bill.lines -> p.line -> 'unit', 'unit_bani', bill.lines -> p.line -> 'unit_bani',
    'lot', nullif(btrim(p.lot), ''), 'expires_on', p.expires_on
  ) order by p.line)
  into posted from jsonb_to_recordset(lines)
    p(line integer, ingredient_id uuid, quantity numeric, lot text, expires_on date)
  where p.line between 0 and jsonb_array_length(bill.lines) - 1 and p.quantity between 0.001 and 999999.999 and p.quantity = round(p.quantity, 3)
    and (p.expires_on is null or isfinite(p.expires_on));
  if posted is null or jsonb_array_length(posted) <> jsonb_array_length(lines)
    or (select count(distinct p.line) from jsonb_to_recordset(posted) p(line integer)) <> jsonb_array_length(lines)
  then raise invalid_parameter_value; end if;

  select * into previous from qr_service.bill_receipts r where r.actor = auth.uid() and r.request_id = confirm_bill_receipt.request_id;
  if found then
    -- Older receipts lack lot and expiry keys. Compare their canonical shape.
    if previous.delivery <> delivery_id or (received_on is not null and previous.received_on <> received_on)
      or (select jsonb_agg(jsonb_build_object(
        'line', p.line, 'ingredient_id', p.ingredient_id, 'quantity', trim_scale(p.quantity),
        'unit', p.unit, 'unit_bani', p.unit_bani, 'lot', p.lot, 'expires_on', p.expires_on
      ) order by p.line) from jsonb_to_recordset(previous.lines)
        p(line integer, ingredient_id uuid, quantity numeric, unit text, unit_bani integer, lot text, expires_on date))
        is distinct from posted
    then raise serialization_failure; end if;
    return previous.id;
  end if;
  if exists (
    select from jsonb_to_recordset(posted) p(line integer, quantity numeric)
    left join qr_service.bill_progress(delivery_id) a on a.line = p.line where a.line is null or p.quantity > a.remaining
  ) then raise serialization_failure using message = 'Cantitatea depășește alocarea rămasă.'; end if;
  if exists (
    select from qr_service.invoices i where i.venue = v
      and lower(i.supplier) = lower(btrim(bill.supplier)) and lower(i.number) = lower(btrim(bill.number))
  ) then raise unique_violation; end if;

  -- Lock all stock rows in the same order used by service consumption.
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
    p(line integer, ingredient_id uuid, quantity numeric, unit_bani integer) order by p.ingredient_id, p.line
  loop
    perform qr_service.move_stock(part.ingredient_id, part.quantity,
      'NIR ' || saved.nir_number || ' · Factură ' || bill.number || ' · ' || bill.supplier, part.unit_bani);
  end loop;
  perform qr_service.touch(v);
  return saved.id;
exception when invalid_text_representation or datetime_field_overflow or invalid_datetime_format
  then raise invalid_parameter_value;
end;
$$;

-- Keep the existing RPC for clients that do not capture lots or receipt dates.
create or replace function qr_service.confirm_bill_delivery(
  venue_slug text, target uuid, entries jsonb, retry_key uuid
) returns uuid language sql security definer set search_path = '' as $$
  select qr_service.confirm_bill_receipt($1, $2, $3, null, $4)
$$;
create function public.confirm_bill_receipt(
  venue_slug text, delivery_id uuid, lines jsonb, received_on date, request_id uuid
) returns uuid language sql security invoker set search_path = '' as $$
  select qr_service.confirm_bill_receipt($1,$2,$3,$4,$5)
$$;

revoke execute on function qr_service.confirm_bill_receipt, public.confirm_bill_receipt
  from public, anon, authenticated, service_role;
grant execute on function qr_service.confirm_bill_receipt, public.confirm_bill_receipt to authenticated;
notify pgrst, 'reload schema';
