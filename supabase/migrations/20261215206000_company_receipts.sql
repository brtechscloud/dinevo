-- Each receipt is an explicit confirmation of part or all of one allocation.
-- Keep the posted quantities, units and costs as an immutable stock snapshot.
create table qr_service.bill_receipts (
  id uuid primary key default gen_random_uuid(),
  delivery uuid not null references qr_service.bill_deliveries on delete cascade,
  lines jsonb not null check (jsonb_array_length(lines) > 0),
  request_id uuid not null,
  actor uuid references auth.users on delete set null,
  created_at timestamptz not null default now(),
  unique (delivery, request_id),
  unique (actor, request_id)
);
alter table qr_service.bill_receipts enable row level security;
revoke all on qr_service.bill_receipts from public, anon, authenticated, service_role;

create function qr_service.confirm_bill_delivery(
  venue_slug text, target uuid, entries jsonb, retry_key uuid
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v uuid := qr_service.require_venue(venue_slug, true);
  caller uuid := auth.uid();
  bill record;
  posted jsonb;
  distinct_lines integer;
  previous qr_service.bill_receipts;
  receipt_id uuid;
  part record;
begin
  if target is null or retry_key is null or jsonb_typeof(entries) is distinct from 'array'
  then raise invalid_parameter_value; end if;

  -- Hold the current company association for the entire transaction. The
  -- delivery lock serializes confirmations before reading prior receipts.
  select b.supplier, b.number, b.lines as source_lines, d.lines as allocation into bill
  from qr_service.fiscal_companies f
  join qr_service.company_venues cv on cv.company = f.id
  join public.menus m on m.id = cv.venue and m.owner_id = f.owner_id
  join qr_service.company_bills b on b.company = f.id
  join qr_service.bill_deliveries d on d.bill_id = b.id and d.venue = cv.venue
  where cv.venue = v and d.id = target
  for share of f, cv, b for update of d;
  if not found then raise insufficient_privilege; end if;

  if jsonb_array_length(entries) not between 1 and jsonb_array_length(bill.allocation)
    or exists (
      select from jsonb_array_elements(entries) e
      where jsonb_typeof(e) <> 'object' or e - array['line','ingredient_id','quantity'] <> '{}'::jsonb
        or jsonb_typeof(e->'line') is distinct from 'number' or (e->>'line') !~ '^[0-9]{1,9}$'
        or jsonb_typeof(e->'ingredient_id') is distinct from 'string'
        or jsonb_typeof(e->'quantity') is distinct from 'number'
    )
  then raise invalid_parameter_value; end if;

  -- The client chooses only the quantity and destination ingredient. Bind
  -- each source index once and derive its unit and price from the saved bill.
  select jsonb_agg(jsonb_build_object(
      'line', e.line, 'ingredient_id', e.ingredient_id, 'quantity', e.quantity,
      'unit', (bill.source_lines -> e.line) -> 'unit', 'unit_bani', (bill.source_lines -> e.line) -> 'unit_bani'
    ) order by e.line), count(distinct e.line)
  into posted, distinct_lines
  from jsonb_to_recordset(entries) e(line integer, ingredient_id uuid, quantity numeric)
  join jsonb_to_recordset(bill.allocation) a(line integer) on a.line = e.line
  where e.line between 0 and jsonb_array_length(bill.source_lines) - 1
    and e.quantity > 0 and e.quantity = round(e.quantity, 3);
  if distinct_lines <> jsonb_array_length(entries) or jsonb_array_length(posted) <> distinct_lines
  then raise invalid_parameter_value; end if;

  select * into previous from qr_service.bill_receipts r
    where r.actor = caller and r.request_id = retry_key;
  if found then
    if previous.delivery <> target or previous.lines <> posted then raise serialization_failure; end if;
    return previous.id;
  end if;
  if exists (
    select from qr_service.invoices i where i.venue = v
      and lower(i.supplier) = lower(btrim(bill.supplier)) and lower(i.number) = lower(btrim(bill.number))
  ) then raise unique_violation using message = 'Factura a fost deja recepționată la această locație.'; end if;

  insert into qr_service.bill_receipts(delivery, lines, request_id, actor)
  values (target, posted, retry_key, caller)
  on conflict do nothing returning id into receipt_id;
  if not found then raise serialization_failure; end if;

  -- Include this receipt in the total. Any failure rolls it back together
  -- with all stock changes, including those for previously validated lines.
  if exists (
    select from qr_service.bill_receipts r
    cross join lateral jsonb_to_recordset(r.lines) p(line integer, quantity numeric)
    join jsonb_to_recordset(bill.allocation) a(line integer, quantity numeric) on a.line = p.line
    where r.delivery = target
    group by p.line, a.quantity having sum(p.quantity) > a.quantity
  ) then raise serialization_failure using message = 'Cantitatea depășește alocarea rămasă.'; end if;

  -- Match the lock order of recipe consumption and other stock receipts.
  for part in
    select * from jsonb_to_recordset(posted)
      p(line integer, ingredient_id uuid, quantity numeric, unit text, unit_bani integer)
    order by p.ingredient_id, p.line
  loop
    perform from qr_service.ingredients i
      where i.id = part.ingredient_id and i.venue = v and i.unit = part.unit for update;
    if not found then raise invalid_parameter_value; end if;
    perform qr_service.move_stock(part.ingredient_id, part.quantity,
      'Factură ' || bill.number || ' · ' || bill.supplier, part.unit_bani);
  end loop;
  perform qr_service.touch(v);
  return receipt_id;
exception when invalid_text_representation then raise invalid_parameter_value;
end;
$$;

create function public.confirm_bill_delivery(
  venue_slug text, delivery_id uuid, lines jsonb, request_id uuid
) returns uuid language sql security invoker set search_path = '' as $$
  select qr_service.confirm_bill_delivery($1,$2,$3,$4)
$$;
revoke execute on function qr_service.confirm_bill_delivery, public.confirm_bill_delivery
  from public, anon, authenticated, service_role;
grant execute on function qr_service.confirm_bill_delivery, public.confirm_bill_delivery to authenticated;

notify pgrst, 'reload schema';
