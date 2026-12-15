-- Delivery orders share the normal tickets, stock ledger and bill.
alter table qr_service.orders
  add column delivery_source text,
  add column delivery_reference text;

create unique index delivery_reference_once
  on qr_service.orders (venue, lower(delivery_source), delivery_reference)
  where delivery_reference is not null;

create function qr_service.import_delivery(venue_slug text, point_id uuid, delivery jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  venue_id uuid := qr_service.require_venue(venue_slug, true);
  partner text := btrim(delivery->>'source');
  reference_code text := btrim(delivery->>'reference');
  lines jsonb := delivery->'items';
  session_id uuid;
  ticket uuid;
  inserted int;
begin
  if jsonb_typeof(delivery) is distinct from 'object'
    or delivery - 'source' - 'reference' - 'items' <> '{}'::jsonb
    or jsonb_typeof(delivery->'source') is distinct from 'string'
    or jsonb_typeof(delivery->'reference') is distinct from 'string'
    or length(partner) not between 1 and 40 or length(reference_code) not between 1 and 40
    or (partner || reference_code) ~ '[[:cntrl:]]'
    or jsonb_typeof(lines) is distinct from 'array' or jsonb_array_length(lines) not between 1 and 20
  then raise invalid_parameter_value; end if;

  -- Serialize with catalog edits and retries, including a retry after the visit closed.
  perform from public.menus m where m.id = venue_id for update;
  if exists (select from qr_service.orders o where o.venue = venue_id
    and lower(o.delivery_source) = lower(partner) and o.delivery_reference = reference_code)
  then raise unique_violation; end if;

  perform from qr_service.points p
  where p.id = point_id and p.venue = venue_id and p.kind <> 'room' for update;
  if not found or exists (select from qr_service.visits v where v.point = point_id and v.closed_at is null)
  then raise serialization_failure; end if;

  if exists (
    select from jsonb_array_elements(lines) l
    where jsonb_typeof(l) <> 'object' or l - 'product_id' - 'quantity' - 'unit_bani' - 'note' <> '{}'::jsonb
      or jsonb_typeof(l->'product_id') is distinct from 'string'
      or jsonb_typeof(l->'quantity') is distinct from 'number'
      or jsonb_typeof(l->'unit_bani') is distinct from 'number'
      or (l->>'quantity') !~ '^[1-9][0-9]?$'
      or (l->>'unit_bani') !~ '^[1-9][0-9]{0,5}$'
      or (l ? 'note' and jsonb_typeof(l->'note') <> 'string') or length(l->>'note') > 100
  ) then raise invalid_parameter_value; end if;

  session_id := public.open_visit(point_id, 1);
  insert into qr_service.orders (venue, visit, delivery_source, delivery_reference)
  values (venue_id, session_id, partner, reference_code) returning id into ticket;

  insert into qr_service.order_items (order_id, product_id, name, quantity, unit_bani, station, note)
  select ticket, p.id, p.name, l.quantity, p.price_bani, coalesce(r.station, 'kitchen'),
    concat_ws(' · ', 'Livrare', partner, reference_code, nullif(btrim(l.note), ''))
  from jsonb_to_recordset(lines) l(product_id uuid, quantity int, unit_bani int, note text)
  join public.products p on p.id = l.product_id and p.menu_id = venue_id
    and p.available and p.price_bani = l.unit_bani
  left join qr_service.product_routes r on r.product_id = p.id;
  get diagnostics inserted = row_count;
  -- One missing or stale product rolls back the visit, tickets and stock mutations.
  if inserted <> jsonb_array_length(lines) then raise serialization_failure; end if;
  perform qr_service.touch(venue_id);
  return ticket;
end;
$$;

create function qr_service.integration_day(venue_slug text, business_day date)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  venue_id uuid := qr_service.require_venue(venue_slug, true);
  since timestamptz := business_day::timestamp at time zone 'Europe/Bucharest';
  until_next timestamptz := (business_day + 1)::timestamp at time zone 'Europe/Bucharest';
begin
  if business_day is null then raise invalid_parameter_value; end if;
  return jsonb_build_object(
    'pos', coalesce((
      select jsonb_agg(jsonb_build_object(
        'visit_id', v.id, 'point', v.point_label, 'kind', v.point_kind, 'closed_at', v.closed_at,
        'items', (
          select jsonb_agg(jsonb_build_object(
            'item_id', i.id, 'order_id', o.id, 'product_id', i.product_id, 'name', i.name,
            'unit_bani', i.unit_bani, 'quantity', i.quantity, 'modifiers', i.modifiers,
            'source', o.delivery_source, 'reference', o.delivery_reference
          ) order by o.created_at, i.id)
          from qr_service.orders o join qr_service.order_items i on i.order_id = o.id
          where o.visit = v.id
        ),
        'payments', (
          select jsonb_agg(jsonb_build_object(
            'payment_id', p.id, 'method', p.method, 'amount_bani', p.amount_bani,
            'tip_bani', p.tip_bani, 'created_at', p.created_at
          ) order by p.created_at, p.id)
          from qr_service.payments p where p.visit = v.id
        )
      ) order by v.closed_at, v.id)
      from qr_service.visits v where v.venue = venue_id
        and v.closed_at >= since and v.closed_at < until_next
        and exists (select from qr_service.orders o where o.visit = v.id)
    ), '[]'::jsonb),
    -- Include only the portion explicitly posted to the room, even for a split bill.
    'pms', coalesce((
      select jsonb_agg(jsonb_build_object(
        'payment_id', p.id, 'visit_id', v.id, 'room', v.point_label, 'posted_at', p.created_at,
        'amount_bani', p.amount_bani, 'tip_bani', p.tip_bani
      ) order by p.created_at, p.id)
      from qr_service.visits v join qr_service.payments p on p.visit = v.id
      where v.venue = venue_id and v.point_kind = 'room' and p.method = 'room'
        and p.created_at >= since and p.created_at < until_next
    ), '[]'::jsonb),
    'deliveries', coalesce((
      select jsonb_agg(to_jsonb(d) order by d.created_at desc, d.order_id) from (
        select o.id as order_id, o.created_at, o.delivery_source as source, o.delivery_reference as reference,
          v.point_label as point, sum(i.unit_bani::bigint * i.quantity) as total_bani,
          case when v.closed_at is not null then 'closed'
            when bool_and(i.status = 'served') then 'served'
            when bool_and(i.status in ('ready', 'served')) then 'ready'
            when bool_and(i.status = 'queued') then 'queued' else 'preparing'
          end as status
        from qr_service.orders o
        join qr_service.visits v on v.id = o.visit
        join qr_service.order_items i on i.order_id = o.id
        where o.venue = venue_id and o.delivery_reference is not null
          and o.created_at >= since and o.created_at < until_next
        group by o.id, v.id
      ) d
    ), '[]'::jsonb)
  );
end;
$$;

create function public.import_delivery(venue_slug text, point_id uuid, delivery jsonb)
returns uuid language sql security invoker set search_path = '' as $$
  select qr_service.import_delivery($1, $2, $3);
$$;
create function public.integration_day(venue_slug text, business_day date)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select qr_service.integration_day($1, $2);
$$;
revoke execute on function public.import_delivery, public.integration_day,
  qr_service.import_delivery, qr_service.integration_day from public, anon, authenticated, service_role;
grant execute on function public.import_delivery, public.integration_day,
  qr_service.import_delivery, qr_service.integration_day to authenticated;
