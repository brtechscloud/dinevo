create function qr_service.touch_bill(target uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v uuid;
begin
  for v in select d.venue from qr_service.bill_deliveries d where d.bill_id = target order by d.venue
  loop perform qr_service.touch(v); end loop;
end;
$$;

create function qr_service.resolve_bill_delivery(
  venue_slug text, delivery_id uuid, lines jsonb, request_id uuid
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v uuid := qr_service.lock_bill_delivery(venue_slug, delivery_id, 'receive');
  b uuid;
  quantities jsonb;
  details jsonb;
  saved uuid;
begin
  select bill_id into b from qr_service.bill_deliveries where id = delivery_id;
  if jsonb_typeof(lines) is distinct from 'array' or jsonb_array_length(lines) not between 1 and 100
    or exists (
      select from jsonb_array_elements(lines) e where jsonb_typeof(e) <> 'object'
        or e - array['line','quantity','kind','reason'] <> '{}'::jsonb
        or coalesce(e->>'kind','') not in ('missing','damaged','refused')
        or jsonb_typeof(e->'kind') is distinct from 'string'
        or jsonb_typeof(e->'reason') is distinct from 'string'
        or coalesce(length(btrim(e->>'reason')),0) not between 1 and 500
    ) then raise invalid_parameter_value; end if;
  select jsonb_agg(jsonb_build_object('line', e->'line', 'quantity', e->'quantity') order by e->'line')
    into quantities from jsonb_array_elements(lines) e;
  quantities := qr_service.bill_quantities(quantities);
  select jsonb_agg(jsonb_build_object('line', p.line, 'quantity', p.quantity, 'kind', e->>'kind',
    'reason', btrim(e->>'reason')) order by p.line) into details
    from jsonb_array_elements(lines) e join jsonb_to_recordset(quantities) p(line integer, quantity numeric)
      on p.line = (e->>'line')::integer;
  if exists (select from qr_service.bill_events where actor = auth.uid() and bill_events.request_id = resolve_bill_delivery.request_id)
  then return qr_service.bill_event(b, delivery_id, null, null, 'resolve', details, 'Diferențe de recepție', request_id); end if;
  if exists (
    select from jsonb_to_recordset(quantities) p(line integer, quantity numeric)
    left join qr_service.bill_progress(delivery_id) a on a.line = p.line
    where a.line is null or p.quantity > a.remaining
  ) then raise serialization_failure; end if;
  saved := qr_service.bill_event(b, delivery_id, null, null, 'resolve', details, 'Diferențe de recepție', request_id);
  perform qr_service.touch_bill(b);
  return saved;
end;
$$;

create function qr_service.close_bill_delivery(
  venue_slug text, delivery_id uuid, reason text, request_id uuid
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v uuid := qr_service.lock_bill_delivery(venue_slug, delivery_id, 'receive');
  b uuid;
  previous qr_service.bill_events;
  details jsonb;
  saved uuid;
begin
  select bill_id into b from qr_service.bill_deliveries where id = delivery_id;
  select * into previous from qr_service.bill_events e where e.actor = auth.uid() and e.request_id = close_bill_delivery.request_id;
  if found then
    return qr_service.bill_event(b, delivery_id, null, null, 'close', previous.details, reason, request_id);
  end if;
  select jsonb_agg(jsonb_build_object('line', p.line, 'quantity', p.remaining) order by p.line)
    into details from qr_service.bill_progress(delivery_id) p where p.remaining > 0;
  if details is null then raise serialization_failure; end if;
  saved := qr_service.bill_event(b, delivery_id, null, null, 'close', details, reason, request_id);
  perform qr_service.touch_bill(b);
  return saved;
end;
$$;

create function qr_service.move_bill_delivery(
  venue_slug text, delivery_id uuid, destination_slug text, lines jsonb, reason text, request_id uuid
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v uuid := qr_service.lock_bill_delivery(venue_slug, delivery_id, 'transfer');
  dest uuid := qr_service.require_capability(destination_slug, 'transfer');
  b uuid;
  firm uuid;
  dest_delivery uuid;
  details jsonb := qr_service.bill_quantities(lines);
  saved uuid;
begin
  select d.bill_id, c.company into b, firm from qr_service.bill_deliveries d
    join qr_service.company_bills c on c.id = d.bill_id where d.id = delivery_id;
  if dest = v or not exists (
    select from qr_service.company_venues cv join public.menus m on m.id = cv.venue
    join qr_service.fiscal_companies f on f.id = cv.company and f.owner_id = m.owner_id
    where cv.venue = dest and cv.company = firm
  ) then raise insufficient_privilege; end if;
  insert into qr_service.bill_deliveries(bill_id, venue, lines) values (b, dest, '[]'::jsonb)
    on conflict (bill_id, venue) do nothing;
  select id into dest_delivery from qr_service.bill_deliveries where bill_id = b and venue = dest;
  if exists (select from qr_service.bill_events e where e.actor = auth.uid() and e.request_id = move_bill_delivery.request_id)
  then return qr_service.bill_event(b, delivery_id, dest_delivery, null, 'transfer', details, reason, request_id); end if;
  if exists (
    select from jsonb_to_recordset(details) p(line integer, quantity numeric)
    left join qr_service.bill_progress(delivery_id) a on a.line = p.line
    where a.line is null or p.quantity > a.remaining
  ) then raise serialization_failure; end if;
  saved := qr_service.bill_event(b, delivery_id, dest_delivery, null, 'transfer', details, reason, request_id);
  perform qr_service.touch_bill(b);
  return saved;
end;
$$;

create function qr_service.return_bill_receipt(
  venue_slug text, receipt_id uuid, lines jsonb, reason text, request_id uuid
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  delivery uuid;
  v uuid;
  b uuid;
  r qr_service.bill_receipts;
  details jsonb := qr_service.bill_quantities(lines);
  part record;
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
  if exists (
    select from jsonb_to_recordset(details) p(line integer, quantity numeric)
    join jsonb_to_recordset(r.lines) s(line integer, ingredient_id uuid) on s.line = p.line
    left join qr_service.ingredients i on i.id = s.ingredient_id and i.venue = v
    group by s.ingredient_id, i.stock having i.stock is null or sum(p.quantity) > i.stock
  ) then raise exception 'Stoc insuficient pentru retur.' using errcode = 'PT409'; end if;
  saved := qr_service.bill_event(b, delivery, null, receipt_id, 'return', details, reason, request_id);
  for part in select s.ingredient_id, p.quantity from jsonb_to_recordset(details) p(line integer, quantity numeric)
    join jsonb_to_recordset(r.lines) s(line integer, ingredient_id uuid) on s.line = p.line
    order by s.ingredient_id, p.line
  loop
    perform qr_service.move_stock(part.ingredient_id, -part.quantity, 'Retur furnizor · NIR ' || r.nir_number || ' · ' || btrim(reason));
  end loop;
  perform qr_service.touch_bill(b);
  return saved;
end;
$$;

-- Credit notes adjust the financial document only. A physical return has its
-- own stock movement, so recording the credit never debits stock a second time.
create function qr_service.record_bill_storno(
  venue_slug text, bill_id uuid, reference text, amount_bani bigint, lines jsonb, request_id uuid
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v uuid := qr_service.require_venue(venue_slug, true);
  delivery uuid;
  b qr_service.company_bills;
  details jsonb := qr_service.bill_quantities(lines);
  saved uuid;
  expected numeric;
  old_amount bigint;
begin
  select d.id into delivery from qr_service.bill_deliveries d where d.bill_id = record_bill_storno.bill_id and d.venue = v;
  if not found then raise insufficient_privilege; end if;
  perform qr_service.lock_bill_delivery(venue_slug, delivery, 'finance');
  select * into b from qr_service.company_bills where id = bill_id;
  if coalesce(length(btrim(reference)),0) not between 1 and 100 or amount_bani is null or amount_bani < 0
  then raise invalid_parameter_value; end if;
  select e.amount_bani into old_amount from qr_service.bill_events e
    where e.actor = auth.uid() and e.request_id = record_bill_storno.request_id;
  if found then
    if old_amount is distinct from amount_bani then raise serialization_failure; end if;
    return qr_service.bill_event(bill_id, null, null, null, 'storno', details, reference, request_id);
  end if;
  if exists (
    select from jsonb_to_recordset(details) p(line integer, quantity numeric)
    left join lateral (
      select sum(q.quantity) quantity from qr_service.bill_events e
      cross join lateral jsonb_to_recordset(e.details) q(line integer, quantity numeric)
      where e.bill = bill_id and e.kind = 'storno' and q.line = p.line
    ) old on true
    where p.line >= jsonb_array_length(b.lines)
      or p.quantity > (b.lines -> p.line ->> 'quantity')::numeric - coalesce(old.quantity, 0)
  ) then raise serialization_failure; end if;
  select round(sum(p.quantity * (b.lines -> p.line ->> 'unit_bani')::numeric))
    into expected from jsonb_to_recordset(details) p(line integer, quantity numeric);
  if expected is distinct from amount_bani::numeric then raise invalid_parameter_value
    using message = 'Valoarea storno trebuie să coincidă cu valoarea netă a liniilor.'; end if;
  saved := qr_service.bill_event(bill_id, null, null, null, 'storno', details, reference, request_id);
  update qr_service.bill_events e set amount_bani = record_bill_storno.amount_bani where e.id = saved;
  perform qr_service.touch_bill(bill_id);
  return saved;
end;
$$;

create function public.resolve_bill_delivery(venue_slug text, delivery_id uuid, lines jsonb, request_id uuid)
returns uuid language sql security invoker set search_path = '' as $$
  select qr_service.resolve_bill_delivery($1,$2,$3,$4)
$$;
create function public.close_bill_delivery(venue_slug text, delivery_id uuid, reason text, request_id uuid)
returns uuid language sql security invoker set search_path = '' as $$
  select qr_service.close_bill_delivery($1,$2,$3,$4)
$$;
create function public.move_bill_delivery(venue_slug text, delivery_id uuid, destination_slug text, lines jsonb, reason text, request_id uuid)
returns uuid language sql security invoker set search_path = '' as $$
  select qr_service.move_bill_delivery($1,$2,$3,$4,$5,$6)
$$;
create function public.return_bill_receipt(venue_slug text, receipt_id uuid, lines jsonb, reason text, request_id uuid)
returns uuid language sql security invoker set search_path = '' as $$
  select qr_service.return_bill_receipt($1,$2,$3,$4,$5)
$$;
create function public.record_bill_storno(venue_slug text, bill_id uuid, reference text, amount_bani bigint, lines jsonb, request_id uuid)
returns uuid language sql security invoker set search_path = '' as $$
  select qr_service.record_bill_storno($1,$2,$3,$4,$5,$6)
$$;

revoke execute on function qr_service.touch_bill, qr_service.resolve_bill_delivery, qr_service.close_bill_delivery,
  qr_service.move_bill_delivery, qr_service.return_bill_receipt, qr_service.record_bill_storno,
  public.resolve_bill_delivery, public.close_bill_delivery, public.move_bill_delivery,
  public.return_bill_receipt, public.record_bill_storno from public, anon, authenticated, service_role;
grant execute on function qr_service.resolve_bill_delivery, qr_service.close_bill_delivery,
  qr_service.move_bill_delivery, qr_service.return_bill_receipt, qr_service.record_bill_storno,
  public.resolve_bill_delivery, public.close_bill_delivery, public.move_bill_delivery,
  public.return_bill_receipt, public.record_bill_storno to authenticated;
notify pgrst, 'reload schema';
