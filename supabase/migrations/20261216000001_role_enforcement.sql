create or replace function qr_menu_internal.claim_revision(expected uuid) returns void
language plpgsql set search_path = '' as $$
declare
  claimed uuid;
begin
  update public.menus set revision = gen_random_uuid()
    where revision = expected and qr_service.can_venue(id, 'catalog') returning id into claimed;
  if not found then
    raise exception 'Meniul a fost modificat între timp.' using errcode = 'PT409';
  end if;
  perform set_config('dinevo.claimed_menu', claimed::text, true);
end;
$$;

create or replace function qr_menu_internal.lock_my_menu() returns uuid
language plpgsql set search_path = '' as $$
declare
  claimed uuid := nullif(current_setting('dinevo.claimed_menu', true), '')::uuid;
begin
  if not qr_service.can_venue(claimed, 'catalog') then raise insufficient_privilege; end if;
  return claimed;
end;
$$;

create or replace function qr_menu_internal.edit_venue(expected uuid, label text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select from public.menus where revision = $1 and owner_id = auth.uid())
    then raise insufficient_privilege; end if;
  perform qr_menu_internal.claim_revision($1);
  perform qr_menu_internal.rename_menu($2);
end;
$$;

create or replace function qr_service.set_routing(pid uuid, target text, options jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  venue_id uuid;
  entry jsonb;
  option_id uuid;
  label text;
  normalized jsonb := '[]';
begin
  -- The product row is the common lock for price, availability and routing.
  select p.menu_id into venue_id from public.products p
  where p.id = pid and qr_service.can_venue(p.menu_id, 'catalog') for update;
  if not found then raise insufficient_privilege; end if;
  if target is null or target not in ('kitchen', 'bar')
    or jsonb_typeof(options) is distinct from 'array' then
    raise invalid_parameter_value;
  end if;
  if jsonb_array_length(options) > 30 then raise invalid_parameter_value; end if;
  for entry in select value from jsonb_array_elements(options) loop
    label := btrim(entry->>'name');
    if jsonb_typeof(entry->'name') is distinct from 'string'
      or label !~ '[^[:space:]]' or length(label) > 60
      or jsonb_typeof(entry->'price_bani') is distinct from 'number'
      or entry->>'price_bani' !~ '^[0-9]{1,6}$' then
      raise invalid_parameter_value;
    end if;
    option_id := coalesce((entry->>'id')::uuid, gen_random_uuid());
    if exists (select from jsonb_array_elements(normalized) m
      where lower(m->>'name') = lower(label) or (m->>'id')::uuid = option_id) then
      raise invalid_parameter_value;
    end if;
    normalized := normalized || jsonb_build_object(
      'id', option_id, 'name', label, 'price_bani', (entry->>'price_bani')::int
    );
  end loop;
  insert into qr_service.product_routes (product_id, station, modifiers)
  values (pid, target, normalized) on conflict (product_id)
  do update set station = excluded.station, modifiers = excluded.modifiers;
  perform qr_service.touch(venue_id);
exception when invalid_text_representation then raise invalid_parameter_value;
end;
$$;

create or replace function qr_service.configure_point(
  venue_slug text, point_label text, zone_name text, point_kind text,
  seat_count integer, sort_index integer, point_id uuid
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v uuid := qr_service.require_capability(venue_slug, 'layout');
  label_value text := btrim(point_label);
  zone_value text := coalesce(nullif(btrim(zone_name), ''), 'Sală');
begin
  if label_value is null or label_value !~ '[^[:space:]]' or length(label_value) > 60
     or length(zone_value) > 60 or zone_value !~ '[^[:space:]]'
     or point_kind is null or point_kind not in ('table','bar','room')
     or seat_count is null or seat_count not between 1 and 200
     or sort_index is null or sort_index not between 0 and 999999 then
    raise invalid_parameter_value;
  end if;
  if point_id is null then
    insert into qr_service.points(venue, label, zone, kind, seats, position)
    values (v, label_value, zone_value, point_kind, seat_count, sort_index) returning id into point_id;
  else
    perform from qr_service.points where id = point_id and venue = v for update;
    if not found then raise no_data_found; end if;
    if exists (select from qr_service.visits a where a.point = point_id and a.closed_at is null
      and (a.party_size > seat_count or a.point_kind <> $4 or a.point_label <> label_value)) then
      raise exception 'Păstrează numele, tipul și locurile ocupate până la închiderea vizitei.' using errcode = 'PT409';
    end if;
    update qr_service.points set label = label_value, zone = zone_value, kind = point_kind,
      seats = seat_count, position = sort_index where id = point_id;
  end if;
  return point_id;
end;
$$;

create or replace function qr_service.venue_layout(venue_slug text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  venue_id uuid := qr_service.require_venue(venue_slug);
begin
  if not (qr_service.can_venue(venue_id,'layout') or qr_service.can_venue(venue_id,'service')
          or qr_service.can_venue(venue_id,'reservations')) then raise insufficient_privilege; end if;
  return coalesce((
    select jsonb_build_object('revision', revision, 'plan', plan)
    from qr_service.layouts where venue = venue_id
  ), '{"revision":0,"plan":{"spaces":[],"levels":[]}}'::jsonb);
end;
$$;

create or replace function qr_service.save_venue_layout(venue_slug text, expected_revision integer, floor_plan jsonb)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  venue_id uuid := qr_service.require_capability(venue_slug, 'layout');
  placements uuid[] := qr_service.layout_points(floor_plan);
  matched integer;
  next_revision integer;
begin
  -- Match the delete path's lock order (points, layout, pulse). ANY returns
  -- each local point once, so duplicate and cross-venue IDs both fail.
  perform p.id from qr_service.points p
  where p.venue = venue_id and p.id = any(placements) order by p.id for key share;
  get diagnostics matched = row_count;

  if expected_revision = 0 then
    insert into qr_service.layouts (venue, revision, plan) values (venue_id, 1, floor_plan)
    on conflict (venue) do nothing returning revision into next_revision;
  else
    update qr_service.layouts set plan = floor_plan, revision = revision + 1
    where venue = venue_id and revision = expected_revision returning revision into next_revision;
  end if;
  if not found then raise serialization_failure; end if;
  -- A missing point caused by a concurrent deletion should report the
  -- revision conflict first. Any other invalid reference rolls back the save.
  if matched <> cardinality(placements) then raise invalid_parameter_value; end if;
  perform qr_service.touch(venue_id);
  return next_revision;
end;
$$;

create or replace function qr_service.reservation_day(venue_slug text, business_day date) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  venue_id uuid := qr_service.require_capability(venue_slug, 'reservations');
  since timestamptz := business_day::timestamp at time zone 'Europe/Bucharest';
  until_next timestamptz := (business_day + 1)::timestamp at time zone 'Europe/Bucharest';
begin
  if business_day is null then raise invalid_parameter_value; end if;
  return (
    select coalesce(jsonb_agg(to_jsonb(b) order by b.starts_at, b.id), '[]'::jsonb)
    from (
      select r.id, r.revision, r.status, r.point as point_id,
        case when r.status = 'confirmed' then coalesce(p.label, r.point_label) else r.point_label end as point_label,
        r.space_id, r.space_name, r.kind, r.customer_name, r.contact, r.guests_count, r.starts_at, r.ends_at, r.notes,
        r.preferred_point as preferred_id, r.preferred_label, a.point as proposed_id, a.label as proposed_label,
        declined.label as declined_label
      from qr_service.reservations r left join qr_service.points p on p.id = r.point
      left join qr_service.reservation_offers a on a.reservation = r.id and a.revision = r.revision
      left join qr_service.reservation_offers declined on declined.reservation = r.id
        and declined.revision = r.revision - 1 and declined.accepted = false and r.status = 'pending'
      where r.venue = venue_id and (r.status in ('pending','arrived') or (r.starts_at < until_next and r.ends_at > since))
    ) b
  );
end;
$$;

create or replace function qr_service.reservation_conflicts(venue_slug text, local_start text, local_end text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  venue_id uuid := qr_service.require_capability(venue_slug, 'reservations');
  first_at timestamptz := qr_service.reservation_time(local_start);
  last_at timestamptz := qr_service.reservation_time(local_end);
begin
  if first_at >= last_at then raise invalid_parameter_value; end if;
  return (
    select coalesce(jsonb_agg(to_jsonb(c)), '[]'::jsonb) from (
      select point as point_id, id::text as reservation_id from qr_service.reservations
      where venue = venue_id and point is not null and status in ('confirmed','arrived')
        and starts_at < last_at and ends_at > first_at
      union all
      -- A non-UUID sentinel cannot match the reservation being edited.
      select point, 'occupied' from qr_service.visits
      where venue = venue_id and closed_at is null and first_at <= now() and now() < last_at
    ) c
  );
end;
$$;

create or replace function qr_service.save_reservation(
  venue_slug text, chosen_point uuid, guest_name text, guest_contact text, party_size integer,
  local_start text, local_end text, guest_notes text, booking_id uuid, expected_revision integer
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  venue_id uuid := qr_service.require_capability(venue_slug, 'reservations');
  target qr_service.points;
  booking qr_service.reservations;
  area_id uuid;
  area_name text;
  first_at timestamptz;
  last_at timestamptz;
begin
  perform qr_service.floor_operator(venue_id);
  select * into target from qr_service.points where id = chosen_point and venue = venue_id for update;
  if not found then raise serialization_failure; end if;
  if party_size is null or party_size not between 1 and target.seats then raise invalid_parameter_value; end if;
  perform from qr_service.layouts where venue = venue_id for share;
  select p.space_id, p.space_name into strict area_id, area_name
  from qr_service.booking_points(venue_id) p where p.point_id = chosen_point;
  first_at := qr_service.reservation_time(local_start);
  last_at := qr_service.reservation_time(local_end);

  if booking_id is null then
    if expected_revision is not null then raise invalid_parameter_value; end if;
    insert into qr_service.reservations (
      venue, status, point, point_label, space_id, space_name, kind,
      customer_name, contact, guests_count, starts_at, ends_at, notes
    ) values (
      venue_id, 'confirmed', target.id, target.label, area_id, area_name, target.kind,
      guest_name, guest_contact, party_size, first_at, last_at, guest_notes
    ) returning id into booking_id;
  else
    select * into booking from qr_service.reservations where venue = venue_id and id = booking_id for update;
    if not found or booking.revision is distinct from expected_revision or booking.status not in ('pending','confirmed')
      then raise serialization_failure; end if;
    -- A pending request may move only if the requested space can no longer
    -- accommodate this party. A scheduling conflict alone does not qualify.
    if booking.status = 'pending' then
      if booking.kind <> target.kind then raise serialization_failure; end if;
      if booking.space_id is distinct from area_id and exists (
        select from qr_service.booking_points(venue_id) p
        where p.space_id is not distinct from booking.space_id
          and p.kind = booking.kind and p.capacity >= party_size
      ) then raise serialization_failure; end if;
    end if;
    update qr_service.reservations
    set status = 'confirmed', revision = revision + 1, point = target.id, point_label = target.label,
      space_id = area_id, space_name = area_name, kind = target.kind, customer_name = guest_name,
      contact = guest_contact, guests_count = party_size, starts_at = first_at, ends_at = last_at, notes = guest_notes
    where id = booking_id;
  end if;
  return booking_id;
end;
$$;

create or replace function qr_service.set_auto_stock(venue_slug text, product_id uuid, enabled boolean, expected_revision uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v uuid := qr_service.require_capability(venue_slug, 'stock');
  next_revision uuid;
begin
  if enabled is null then raise invalid_parameter_value; end if;
  update public.menus set revision = gen_random_uuid()
    where id = v and revision = expected_revision returning revision into next_revision;
  if not found then raise exception 'Meniul s-a schimbat.' using errcode = 'PT409'; end if;
  update public.products set auto_stock = enabled where id = product_id and menu_id = v;
  if not found then raise no_data_found; end if;
  perform qr_service.touch(v);
  return next_revision;
end;
$$;

create or replace function qr_service.count_stock(venue_slug text, ingredient_id uuid, expected_stock numeric,
    counted_qty numeric, min_qty numeric, reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v uuid := qr_service.require_capability(venue_slug, 'stock');
begin
  if counted_qty is null or counted_qty not between 0 and 999999.999
      or round(counted_qty, 3) <> counted_qty or round(min_qty, 3) <> min_qty
      or reason is null or length(btrim(reason)) not between 1 and 100 or reason !~ '[^[:space:]]' then
    raise invalid_parameter_value;
  end if;
  -- Do not overwrite a sale or a delivery recorded after the count began.
  update qr_service.ingredients set minimum = min_qty
    where venue = v and id = ingredient_id and stock = expected_stock;
  if not found then raise serialization_failure; end if;
  if counted_qty <> expected_stock then
    perform qr_service.move_stock(ingredient_id, counted_qty - expected_stock, btrim(reason));
  end if;
  perform qr_service.touch(v);
end;
$$;

create or replace function qr_service.record_count(
  venue_slug text, ingredient_id uuid, expected_stock numeric, counted_qty numeric,
  min_qty numeric, reason text, retry_key uuid
) returns void language plpgsql security definer set search_path = '' as $$
declare
  v uuid := qr_service.require_capability(venue_slug, 'stock');
  args jsonb := jsonb_build_array(ingredient_id, expected_stock, counted_qty, min_qty, reason);
begin
  if retry_key is null or min_qty is null then raise invalid_parameter_value; end if;
  insert into qr_service.stock_counts (venue, request_id, details)
  values (v, retry_key, args) on conflict do nothing;
  if not found then
    if exists (select from qr_service.stock_counts where venue = v and request_id = retry_key and details = args)
      then return; end if;
    raise serialization_failure;
  end if;
  perform qr_service.count_stock(venue_slug, ingredient_id, expected_stock, counted_qty, min_qty, reason);
end;
$$;

create or replace function qr_service.set_recipe(venue_slug text, product_id uuid, lines jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v uuid := qr_service.require_capability(venue_slug, 'stock');
  inserted int;
begin
  perform from public.products p where p.menu_id = v and p.id = $2 for update;
  if not found then raise no_data_found; end if;
  if lines is null or jsonb_typeof(lines) <> 'array' or jsonb_array_length(lines) > 100 then
    raise invalid_parameter_value;
  end if;
  delete from qr_service.recipes r where r.product_id = $2;
  insert into qr_service.recipes (product_id, ingredient_id, quantity)
    select $2, i.id, l.quantity
    from jsonb_to_recordset(lines) l(ingredient_id uuid, quantity numeric)
    join qr_service.ingredients i on i.id = l.ingredient_id and i.venue = v
    where round(l.quantity, 3) = l.quantity;
  get diagnostics inserted = row_count;
  if inserted <> jsonb_array_length(lines) then raise invalid_parameter_value; end if;
  perform qr_service.touch(v);
end;
$$;

create or replace function qr_service.customers(venue_slug text, search_term text, page_index integer)
returns table (
  ref text, nickname text, preferences text, revision integer, visits bigint, last_seen timestamptz,
  last_point text, paid_bani bigint, available_points bigint, redeemed bigint, total_rows bigint
)
language plpgsql stable security definer set search_path = '' as $$
declare
  venue_id uuid := qr_service.require_capability(venue_slug, 'customers');
begin
  return query
  with totals as (
    select c.account, c.customer_ref, count(*) as visits, max(c.last_seen) as last_seen,
           (array_agg(c.point_label order by c.last_seen desc))[1] as last_point,
           sum(c.paid_bani)::bigint as paid_bani
    from qr_service.customer_visits c
    where c.venue = venue_id
    group by c.account, c.customer_ref
  )
  select t.customer_ref, coalesce(p.nickname, ''), coalesce(p.preferences, ''), coalesce(p.revision, 0),
         t.visits, t.last_seen, t.last_point, case when qr_service.can_venue(venue_id, 'finance') then t.paid_bani end,
         t.paid_bani / 1000 - coalesce(p.redeemed, 0), coalesce(p.redeemed, 0), count(*) over ()
  from totals t left join qr_service.customer_profiles p on p.venue = venue_id and p.account = t.account
  where strpos(lower(concat_ws(' ', p.nickname, t.last_point, left(t.customer_ref, 8))), lower(btrim(search_term))) > 0
  order by t.last_seen desc, t.customer_ref
  limit 25 offset greatest(page_index, 0)::bigint * 25;
end;
$$;

create or replace function qr_service.customer_history(venue_slug text, customer_ref text, page_index integer)
returns table (
  order_id uuid, ordered_at timestamptz, point_label text, items text, total_bani bigint,
  settled boolean, total_rows bigint
)
language plpgsql stable security definer set search_path = '' as $$
declare
  venue_id uuid := qr_service.require_capability(venue_slug, 'customers');
begin
  return query
  select o.id, o.created_at, v.point_label,
         string_agg(i.quantity || ' × ' || i.name, ', ' order by i.name, i.id),
         case when qr_service.can_venue(venue_id,'finance') then sum(i.quantity::bigint * i.unit_bani)::bigint end, v.closed_at is not null, count(*) over ()
  from qr_service.orders o
  join qr_service.visits v on v.id = o.visit and v.venue = o.venue
  join qr_service.guests g on g.id = o.guest and g.visit = v.id
  join qr_service.order_items i on i.order_id = o.id
  where o.venue = venue_id and g.account is not null
    and encode(sha256(uuid_send(venue_id) || uuid_send(g.account)), 'hex') = customer_ref
  group by o.id, v.id
  order by o.created_at desc, o.id
  limit 10 offset greatest(page_index, 0)::bigint * 10;
end;
$$;

create or replace function qr_service.save_customer(
  venue_slug text, customer_ref text, display_name text, notes text, spend_points integer, expected_revision integer
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  venue_id uuid := qr_service.require_capability(venue_slug, 'customers');
  customer_id uuid;
  earned bigint;
  profile qr_service.customer_profiles%rowtype;
begin
  if display_name is null or char_length(btrim(display_name)) > 60 or notes is null
     or char_length(btrim(notes)) > 500 or spend_points is null or spend_points < 0 then
    raise invalid_parameter_value;
  end if;
  select c.account, sum(c.paid_bani)::bigint / 1000 into strict customer_id, earned
  from qr_service.customer_visits c where c.venue = venue_id and c.customer_ref = $2
  group by c.account;
  insert into qr_service.customer_profiles(venue, account)
  values (venue_id, customer_id) on conflict do nothing;
  select * into strict profile from qr_service.customer_profiles
  where venue = venue_id and account = customer_id for update;
  if profile.revision is distinct from expected_revision then raise serialization_failure; end if;
  if profile.redeemed + spend_points > earned then raise invalid_parameter_value; end if;
  update qr_service.customer_profiles
  set nickname = btrim(display_name), preferences = btrim(notes),
      redeemed = redeemed + spend_points, revision = revision + 1
  where venue = venue_id and account = customer_id;
  perform qr_service.touch(venue_id);
end;
$$;

create or replace function qr_service.insights_raw(venue_slug text, span_days integer) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  venue_id uuid := qr_service.require_capability(venue_slug, 'reports');
  starts_at timestamptz;
begin
  if span_days is null or span_days not in (1, 7, 30, 90) then raise invalid_parameter_value; end if;
  starts_at := ((now() at time zone 'Europe/Bucharest')::date + 1 - span_days)::timestamp at time zone 'Europe/Bucharest';
  return (
    with visits as (
      select v.id, v.party_size, v.assignee, v.assignee_name,
             extract(epoch from (v.closed_at - v.opened_at)) as seconds
      from qr_service.visits v where v.venue = venue_id and v.closed_at between starts_at and now()
    ), payments as (
      select p.visit, sum(p.amount_bani) as paid, sum(p.tip_bani) as tips
      from qr_service.payments p join visits v on v.id = p.visit group by p.visit
    ), sessions as (
      select v.*, coalesce(p.paid, 0) as paid, coalesce(p.tips, 0) as tips
      from visits v left join payments p on p.visit = v.id
    ), lines as (
      select i.name, i.quantity, i.unit_bani::bigint * i.quantity as revenue, i.cost_bani,
             extract(epoch from (i.ready_at - o.created_at)) as ready_seconds
      from visits v join qr_service.orders o on o.visit = v.id and o.venue = venue_id
      join qr_service.order_items i on i.order_id = o.id
    ), products as (
      select name, sum(quantity) as quantity, sum(revenue) as revenue,
             sum(quantity) filter (where cost_bani is null) as missing,
             sum(cost_bani) as cost, sum(revenue - cost_bani) as margin,
             round(avg(ready_seconds)) as preparation
      from lines group by name
    ), staff as (
      select coalesce(assignee_name, 'Fără alocare') as name, count(*) as visits,
             sum(party_size) as guests, sum(paid) as paid, sum(tips) as tips,
             round(avg(seconds)) as duration
      from sessions group by assignee, assignee_name
    )
    select jsonb_build_object(
      'visits', count(*), 'guests', coalesce(sum(party_size), 0),
      'paid', coalesce(sum(paid), 0), 'tips', coalesce(sum(tips), 0),
      'duration', coalesce(round(avg(seconds)), 0),
      'staff', coalesce((select jsonb_agg(s order by s.paid desc, s.name) from staff s), '[]'),
      'products', coalesce((select jsonb_agg(p order by p.revenue desc, p.name) from products p), '[]')
    ) from sessions
  );
end;
$$;

create or replace function qr_service.import_delivery(venue_slug text, point_id uuid, delivery jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  venue_id uuid := qr_service.require_capability(venue_slug, 'integrations');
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

create or replace function qr_service.integration_day(venue_slug text, business_day date)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  venue_id uuid := qr_service.require_capability(venue_slug, 'integrations');
  since timestamptz := business_day::timestamp at time zone 'Europe/Bucharest';
  until_next timestamptz := (business_day + 1)::timestamp at time zone 'Europe/Bucharest';
begin
  if not qr_service.can_venue(venue_id, 'finance') then raise insufficient_privilege; end if;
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

create or replace function qr_service.add_ingredient(venue_slug text, item_name text, unit_code text,
    opening_qty numeric, min_qty numeric, initial_unit_bani integer default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v uuid;
  ingredient uuid;
begin
  select id into v from public.menus where slug = $1;
  if not (qr_service.can_venue(v, 'stock') or qr_service.can_venue(v, 'receive')) then raise insufficient_privilege; end if;
  if $6 is not null and not qr_service.can_venue(v, 'costs') then raise insufficient_privilege; end if;
  if opening_qty is null or opening_qty not between 0 and 999999.999
      or round(opening_qty, 3) <> opening_qty or round(min_qty, 3) <> min_qty then
    raise invalid_parameter_value;
  end if;
  insert into qr_service.ingredients (venue, name, unit, minimum, unit_bani)
    values (v, btrim(item_name), unit_code, min_qty, initial_unit_bani) returning id into ingredient;
  if opening_qty > 0 then
    perform qr_service.move_stock(ingredient, opening_qty, 'Stoc inițial');
  end if;
  perform qr_service.touch(v);
end;
$$;

create or replace function qr_service.create_purchase(venue_slug text, supplier_name text, lines jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v uuid := qr_service.require_capability(venue_slug, 'supply');
  purchase uuid;
  inserted int;
begin
  if not qr_service.can_venue(v, 'costs') and exists (select from jsonb_array_elements(lines) l where l->>'unit_bani' is not null) then raise insufficient_privilege; end if;
  if lines is null or jsonb_typeof(lines) <> 'array' or jsonb_array_length(lines) not between 1 and 100 then
    raise invalid_parameter_value;
  end if;
  insert into qr_service.purchases (venue, supplier) values (v, btrim(supplier_name)) returning id into purchase;
  insert into qr_service.purchase_lines (purchase_id, ingredient_id, quantity, unit_bani)
    select purchase, i.id, l.quantity, l.unit_bani
    from jsonb_to_recordset(lines) l(ingredient_id uuid, quantity numeric, unit_bani integer)
    join qr_service.ingredients i on i.id = l.ingredient_id and i.venue = v
    where round(l.quantity, 3) = l.quantity;
  get diagnostics inserted = row_count;
  if inserted <> jsonb_array_length(lines) then raise invalid_parameter_value; end if;
  perform qr_service.touch(v);
end;
$$;

create or replace function qr_service.resolve_purchase(venue_slug text, purchase_id uuid, receive boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v uuid := qr_service.require_capability(venue_slug, case when $3 then 'receive' else 'supply' end);
  supplier_name text;
  part record;
begin
  if receive is null then raise invalid_parameter_value; end if;
  update qr_service.purchases set status = case when receive then 'received' else 'cancelled' end,
    resolved_at = clock_timestamp()
    where id = $2 and venue = v and status = 'open' returning supplier into supplier_name;
  if not found then raise serialization_failure; end if;
  if receive then
    for part in select * from qr_service.purchase_lines l where l.purchase_id = $2 order by ingredient_id
    loop
      if part.unit_bani is null then
        update qr_service.ingredients set unit_bani = null where id = part.ingredient_id;
      end if;
      perform qr_service.move_stock(part.ingredient_id, part.quantity, 'Recepție · ' || supplier_name, part.unit_bani);
    end loop;
  end if;
  perform qr_service.touch(v);
end;
$$;

create or replace function qr_service.receive_invoice(
  venue_slug text, supplier_name text, invoice_number text, invoice_date date,
  entries jsonb, retry_key uuid
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v uuid := qr_service.require_capability(venue_slug, 'receive');
  provider text := btrim(supplier_name);
  doc text := btrim(invoice_number);
  receipt qr_service.invoices;
  part record;
  previous_id uuid;
begin

  if retry_key is null or invoice_date is null or not isfinite(invoice_date)
    or invoice_date > (now() at time zone 'Europe/Bucharest')::date
    or provider is null or provider !~ '[^[:space:]]' or length(provider) > 100
    or doc is null or doc !~ '[^[:space:]]' or length(doc) > 60
    or jsonb_typeof(entries) is distinct from 'array' or jsonb_array_length(entries) not between 1 and 100
  then raise invalid_parameter_value; end if;

  if not qr_service.can_venue(v, 'costs') and exists (select from jsonb_array_elements(entries) e where e->>'unit_bani' is not null) then raise insufficient_privilege; end if;

  insert into qr_service.invoices(venue, supplier, number, issued_on, lines, request_id)
  values (v, provider, doc, invoice_date, entries, retry_key)
  on conflict do nothing returning * into receipt;
  if not found then
    select * into receipt from qr_service.invoices where venue = v and request_id = retry_key;
    if not found then raise unique_violation; end if;
    if (provider, doc, invoice_date, entries) is distinct from
       (receipt.supplier, receipt.number, receipt.issued_on, receipt.lines) then raise serialization_failure; end if;
    return receipt.id;
  end if;

  if exists (
    select from jsonb_array_elements(entries) e
    where e - array['ingredient_id','unit','quantity','unit_bani'] <> '{}'::jsonb
      or jsonb_typeof(e->'ingredient_id') is distinct from 'string'
      or jsonb_typeof(e->'unit') is distinct from 'string'
      or jsonb_typeof(e->'quantity') is distinct from 'number'
      or (jsonb_typeof(e->'unit_bani') is distinct from 'number' and jsonb_typeof(e->'unit_bani') is distinct from 'null')
      or (e->>'unit_bani') !~ '^[0-9]{1,8}$'
  ) then raise invalid_parameter_value; end if;

  -- Use the same ingredient lock order as kitchen consumption.
  for part in
    select * from jsonb_to_recordset(entries)
      as l(ingredient_id uuid, unit text, quantity numeric, unit_bani integer)
    order by l.ingredient_id
  loop
    if part.ingredient_id = previous_id or part.quantity not between 0.001 and 999999.999
      or part.quantity <> round(part.quantity, 3) then raise invalid_parameter_value; end if;
    perform from qr_service.ingredients
      where venue = v and id = part.ingredient_id and unit = part.unit for update;
    if not found then raise invalid_parameter_value; end if;
    if part.unit_bani is null then update qr_service.ingredients set unit_bani = null where id = part.ingredient_id; end if;
    perform qr_service.move_stock(part.ingredient_id, part.quantity, 'Factură ' || doc || ' · ' || provider, part.unit_bani);
    previous_id := part.ingredient_id;
  end loop;
  perform qr_service.touch(v);
  return receipt.id;
end;
$$;

create or replace function qr_service.stock_overview_raw(venue_slug text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v uuid := qr_service.require_venue(venue_slug);
begin
  return jsonb_build_object(
    'revision', (select m.revision from public.menus m where m.id = v),
    'invoices', coalesce((select jsonb_agg(d order by d.created_at desc) from (
      select id, supplier, number, issued_on, created_at, lines
      from qr_service.invoices where venue = v order by created_at desc limit 100
    ) d), '[]'),
    'ingredients', coalesce((select jsonb_agg(to_jsonb(i) - 'venue' order by i.stock <= i.minimum desc, i.name)
      from qr_service.ingredients i where i.venue = v), '[]'),
    'products', coalesce((select jsonb_agg(jsonb_build_object(
      'id', p.id, 'name', p.name, 'category', p.category, 'price_bani', p.price_bani,
      'available', p.available, 'auto_stock', p.auto_stock, 'effective_available', qr_service.can_serve(p, 1),
      'recipe', coalesce((select jsonb_agg(to_jsonb(r) - 'product_id' order by r.ingredient_id)
        from qr_service.recipes r where r.product_id = p.id), '[]')
      ) order by p.position) from public.products p where p.menu_id = v), '[]'),
    'purchases', coalesce((select jsonb_agg((to_jsonb(po) - 'venue') || jsonb_build_object(
      'lines', (select jsonb_agg(to_jsonb(l) - 'purchase_id' order by l.ingredient_id)
        from qr_service.purchase_lines l where l.purchase_id = po.id)
      ) order by po.status = 'open' desc, po.created_at desc) from (
        select * from qr_service.purchases where venue = v and status = 'open'
        union all
        (select * from qr_service.purchases where venue = v and status <> 'open'
          order by resolved_at desc limit 50)
      ) po), '[]'),
    'moves', coalesce((select jsonb_agg(m order by m.recorded_at desc) from (
      select s.* from qr_service.stock_moves s join qr_service.ingredients i on i.id = s.ingredient_id
      where i.venue = v order by s.recorded_at desc limit 100
    ) m), '[]')
  );
end;
$$;

-- Keep nullable costs in the same response shape for operational clients.
create function qr_service.hide_costs(doc jsonb) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare result jsonb; k text; val jsonb;
begin
  if jsonb_typeof(doc) = 'array' then
    select coalesce(jsonb_agg(qr_service.hide_costs(e.value) order by e.n), '[]'::jsonb)
      into result from jsonb_array_elements(doc) with ordinality e(value,n);
    return result;
  elsif jsonb_typeof(doc) = 'object' then
    result := '{}'::jsonb;
    for k, val in select key, value from jsonb_each(doc) loop
      result := result || jsonb_build_object(k, case when k in ('unit_bani','cost_bani') then 'null'::jsonb
        else qr_service.hide_costs(val) end);
    end loop;
    return result;
  end if;
  return doc;
end;
$$;
create or replace function qr_service.stock_overview(venue_slug text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v uuid; result jsonb; item jsonb; products jsonb := '[]';
begin
  select id into v from public.menus where slug = $1;
  if not (qr_service.can_venue(v,'stock') or qr_service.can_venue(v,'receive') or
          qr_service.can_venue(v,'supply') or qr_service.can_venue(v,'transfer')) then
    raise insufficient_privilege;
  end if;
  result := qr_service.stock_overview_raw($1);
  if not qr_service.can_venue(v, 'receive') and not qr_service.can_venue(v, 'supply') then
    result := jsonb_set(jsonb_set(result, '{invoices}', '[]'), '{purchases}', '[]');
  end if;
  if not qr_service.can_venue(v, 'costs') then result := qr_service.hide_costs(result); end if;
  if not qr_service.can_venue(v, 'finance') then
    for item in select value from jsonb_array_elements(result->'products') loop
      products := products || jsonb_build_array(item || jsonb_build_object('price_bani', null));
    end loop;
    result := jsonb_set(result, '{products}', products);
  end if;
  return result;
end;
$$;

create or replace function qr_service.open_visit(point_id uuid, guests_count integer) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  p qr_service.points;
  member uuid;
  visit_id uuid;
  code text;
begin
  select venue into p.venue from qr_service.points where id = point_id;
  if not found then raise no_data_found; end if;
  if not qr_service.can_venue(p.venue, 'service') then raise insufficient_privilege; end if;
  member := qr_service.floor_operator(p.venue);
  select * into strict p from qr_service.points where id = point_id for update;
  if guests_count is null or guests_count not between 1 and p.seats then raise invalid_parameter_value; end if;
  code := lpad(((('x' || left(gen_random_uuid()::text, 8))::bit(32)::bigint % 1000000))::text, 6, '0');
  insert into qr_service.visits(venue, point, point_label, point_kind, party_size, assignee, assignee_name, pin)
  values (p.venue, p.id, p.label, p.kind, guests_count, member,
          (select name from qr_service.staff where id = member), code)
  returning id into visit_id;
  return visit_id;
end;
$$;

create or replace function qr_service.assign_visit(visit_id uuid, member_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v uuid;
  member_name text;
begin
  select venue into strict v from qr_service.visits where id = visit_id;
  if not qr_service.can_venue(v, 'service') then raise insufficient_privilege; end if;
  perform qr_service.floor_operator(v);
  if member_id is not null then
    select name into member_name from qr_service.staff
    where id = member_id and venue = v and shift_since is not null for share;
    if not found then raise exception 'Alege un coleg aflat în tură.' using errcode = 'PT409'; end if;
  end if;
  update qr_service.visits set assignee = member_id, assignee_name = member_name
  where id = visit_id and closed_at is null;
  if not found then raise exception 'Vizita s-a încheiat.' using errcode = 'PT409'; end if;
end;
$$;

create or replace function qr_service.close_visit(visit_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v uuid;
  point_id uuid;
begin
  select venue, point into strict v, point_id from qr_service.visits where id = visit_id;
  if not qr_service.can_venue(v, 'service') then raise insufficient_privilege; end if;
  perform qr_service.floor_operator(v);
  perform from qr_service.points where id = point_id for update;
  -- Acquire the visit before reading outstanding work so the close guard
  -- sees any orders or payments committed by a competing transaction.
  perform from qr_service.visits where id = visit_id and closed_at is null for update;
  if not found then raise exception 'Vizita s-a încheiat.' using errcode = 'PT409'; end if;
  if exists (select from qr_service.requests where point = point_id and status <> 'done') then
    raise foreign_key_violation;
  end if;
  update qr_service.visits set closed_at = clock_timestamp(), pin = null
  where id = visit_id;
end;
$$;

create or replace function qr_service.set_visit_size(visit_id uuid, guests_count integer, expected_count integer)
returns void language plpgsql security definer set search_path = '' as $$
declare
  venue_id uuid;
  point_id uuid;
  capacity integer;
begin
  select venue, point into strict venue_id, point_id from qr_service.visits where id = visit_id;
  if not qr_service.can_venue(venue_id, 'service') then raise insufficient_privilege; end if;
  perform qr_service.floor_operator(venue_id);
  -- Use the same lock order as close_visit. Capacity cannot change mid-edit.
  select seats into capacity from qr_service.points where id = point_id and venue = venue_id for share;
  if not found then raise serialization_failure; end if;
  if guests_count is null or guests_count not between 1 and capacity then raise invalid_parameter_value; end if;
  update qr_service.visits set party_size = guests_count
  where id = visit_id and closed_at is null and party_size = expected_count;
  if not found then raise serialization_failure; end if;
  perform qr_service.touch(venue_id);
end;
$$;

create or replace function qr_service.save_reservation(
  venue_slug text, chosen_point uuid, guest_name text, guest_contact text, party_size integer,
  local_start text, local_end text, guest_notes text, booking_id uuid, expected_revision integer
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  venue_id uuid := qr_service.require_venue(venue_slug);
  target qr_service.points;
  booking qr_service.reservations;
  area_id uuid;
  area_name text;
  first_at timestamptz;
  last_at timestamptz;
begin
  if not qr_service.can_venue(venue_id, 'reservations') then raise insufficient_privilege; end if;
  perform qr_service.floor_operator(venue_id);
  select * into target from qr_service.points where id = chosen_point and venue = venue_id for update;
  if not found then raise serialization_failure; end if;
  if party_size is null or party_size not between 1 and target.seats then raise invalid_parameter_value; end if;
  perform from qr_service.layouts where venue = venue_id for share;
  select p.space_id, p.space_name into strict area_id, area_name
  from qr_service.booking_points(venue_id) p where p.point_id = chosen_point;
  first_at := qr_service.reservation_time(local_start);
  last_at := qr_service.reservation_time(local_end);

  if booking_id is null then
    if expected_revision is not null then raise invalid_parameter_value; end if;
    insert into qr_service.reservations (
      venue, status, point, point_label, space_id, space_name, kind,
      customer_name, contact, guests_count, starts_at, ends_at, notes
    ) values (
      venue_id, 'confirmed', target.id, target.label, area_id, area_name, target.kind,
      guest_name, guest_contact, party_size, first_at, last_at, guest_notes
    ) returning id into booking_id;
  else
    select * into booking from qr_service.reservations where venue = venue_id and id = booking_id for update;
    if not found or booking.revision is distinct from expected_revision or booking.status not in ('pending','confirmed')
      then raise serialization_failure; end if;
    -- A pending request may move only if the requested space can no longer
    -- accommodate this party. A scheduling conflict alone does not qualify.
    if booking.status = 'pending' then
      if booking.kind <> target.kind then raise serialization_failure; end if;
      if booking.space_id is distinct from area_id and exists (
        select from qr_service.booking_points(venue_id) p
        where p.space_id is not distinct from booking.space_id
          and p.kind = booking.kind and p.capacity >= party_size
      ) then raise serialization_failure; end if;
    end if;
    update qr_service.reservations
    set status = 'confirmed', revision = revision + 1, point = target.id, point_label = target.label,
      space_id = area_id, space_name = area_name, kind = target.kind, customer_name = guest_name,
      contact = guest_contact, guests_count = party_size, starts_at = first_at, ends_at = last_at, notes = guest_notes
    where id = booking_id;
  end if;
  return booking_id;
end;
$$;

create or replace function qr_service.reservation_action(booking_id uuid, expected_revision integer, action_name text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  booking qr_service.reservations;
  next_status text;
  session_id uuid;
begin
  select * into booking from qr_service.reservations where id = booking_id;
  if not found then raise insufficient_privilege; end if;
  if not qr_service.can_venue(booking.venue, 'reservations') then raise insufficient_privilege; end if;
  perform qr_service.floor_operator(booking.venue);
  if booking.revision is distinct from expected_revision then raise serialization_failure; end if;
  -- Match the staff → point → booking lock order used by save and visit closure.
  perform from qr_service.points where id = booking.point for update;
  select * into booking from qr_service.reservations where id = booking_id for update;
  if not found or booking.revision is distinct from expected_revision
    or booking.status not in ('pending','confirmed') then raise serialization_failure; end if;

  if action_name = 'cancel' then
    next_status := 'cancelled';
  elsif booking.status = 'confirmed' and action_name = 'no_show' and now() >= booking.starts_at then
    next_status := 'no_show';
  elsif booking.status = 'confirmed' and action_name = 'arrive' and now() >= booking.starts_at and now() < booking.ends_at then
    -- The active-visit unique index also guards against a simultaneous walk-in.
    session_id := qr_service.open_visit(booking.point, booking.guests_count);
    next_status := 'arrived';
  else
    raise invalid_parameter_value;
  end if;
  update qr_service.reservations set status = next_status, revision = revision + 1, visit = session_id
  where id = booking_id;
end;
$$;

create or replace function qr_service.propose_reservation(booking_id uuid, chosen_point uuid, expected_revision integer)
returns void language plpgsql security definer set search_path = '' as $$
declare
  booking qr_service.reservations;
  place record;
  venue_id uuid;
begin
  select venue into venue_id from qr_service.reservations where id = booking_id;
  if not found then raise insufficient_privilege; end if;
  if not qr_service.can_venue(venue_id, 'reservations') then raise insufficient_privilege; end if;
  perform qr_service.floor_operator(venue_id);
  perform from qr_service.points where venue = venue_id and id = chosen_point for update;
  if not found then raise serialization_failure; end if;
  perform from qr_service.layouts where venue = venue_id for share;
  select * into booking from qr_service.reservations where id = booking_id and venue = venue_id for update;
  if not found or booking.revision is distinct from expected_revision or booking.status <> 'pending'
    or booking.key_hash is null or booking.ends_at <= now() then raise serialization_failure; end if;
  select p.* into place from qr_service.reservation_places(venue_id) p
  where p.point_id = chosen_point and p.kind = booking.kind and p.capacity >= booking.guests_count;
  if not found then raise serialization_failure; end if;
  if not qr_service.available_for_booking(chosen_point, booking.starts_at, booking.ends_at)
    then raise exclusion_violation; end if;
  insert into qr_service.reservation_offers (
    reservation, revision, point, label, space_id, space_name, level_id, level_name
  ) values (
    booking.id, booking.revision + 1, chosen_point, place.label, place.space_id, place.space_name,
    place.level_id, place.level_name
  );
  update qr_service.reservations set revision = revision + 1 where id = booking.id;
end;
$$;

create or replace function qr_service.walk_in(point_id uuid, guests_count integer) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  venue_id uuid;
  checked_at timestamptz;
begin
  select venue into venue_id from qr_service.points where id = point_id;
  if not found then raise insufficient_privilege; end if;
  if not qr_service.can_venue(venue_id, 'service') then raise insufficient_privilege; end if;
  perform qr_service.floor_operator(venue_id);
  perform from qr_service.points where id = point_id and venue = venue_id for update;
  if not found then raise no_data_found; end if;
  checked_at := clock_timestamp();
  if exists (
    select from qr_service.reservations where venue = venue_id and point = point_id
      and status = 'confirmed' and starts_at <= checked_at and ends_at > checked_at
  ) then
    raise exception 'Înregistrează sosirea din Rezervări.' using errcode = 'PT409';
  end if;
  return qr_service.open_visit(point_id, guests_count);
end;
$$;

create or replace function qr_service.kitchen_orders(venue_slug text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v uuid := qr_service.require_venue($1); result jsonb;
begin
  if not (qr_service.can_venue(v,'service') or qr_service.can_venue(v,'kitchen') or qr_service.can_venue(v,'bar'))
    then raise insufficient_privilege; end if;
  select coalesce(jsonb_agg(t), '[]') into result from jsonb_array_elements(qr_service.tickets(v,null,null)) t
    where qr_service.can_venue(v,'service') or qr_service.can_venue(v,case when t->>'station' = 'bar' then 'bar' else 'kitchen' end);
  return result;
end;
$$;

create or replace function qr_service.advance_item(line_id uuid, target text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  venue_id uuid;
  vid uuid;
begin
  select qr_service.require_venue(m.slug), o.visit into venue_id, vid
  from qr_service.order_items i join qr_service.orders o on o.id = i.order_id
  join public.menus m on m.id = o.venue where i.id = line_id;
  if not found then raise serialization_failure; end if;
  if not exists (select from qr_service.order_items i where i.id = line_id and
    case when target = 'served' then qr_service.can_venue(venue_id,'service')
    else qr_service.can_venue(venue_id,case when i.station = 'bar' then 'bar' else 'kitchen' end) end)
    then raise insufficient_privilege; end if;
  perform qr_service.floor_operator(venue_id);
  perform from qr_service.visits v
  where v.id = vid and v.venue = venue_id and v.closed_at is null for update;
  if not found then raise serialization_failure; end if;

  update qr_service.order_items set status = target,
    preparing_at = case when target = 'preparing' then clock_timestamp() else preparing_at end,
    ready_at = case when target = 'ready' then clock_timestamp() else ready_at end,
    served_at = case when target = 'served' then clock_timestamp() else served_at end
  where id = line_id and (
    (status = 'queued' and target = 'preparing') or
    (status = 'preparing' and target = 'ready') or
    (status = 'ready' and target = 'served')
  );
  if not found then raise serialization_failure; end if;
  perform qr_service.touch(venue_id);
end;
$$;

create or replace function qr_service.decide_order(submission uuid, approved boolean, explanation text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  vid uuid;
  v qr_service.visits;
  s qr_service.submissions;
  response text := case when approved then 'accepted' else 'rejected' end;
  refusal text := nullif(btrim(explanation), '');
begin
  if approved is null or (approved and refusal is not null)
    or (not approved and (refusal is null or refusal !~ '[^[:space:]]' or length(refusal) > 200))
  then raise invalid_parameter_value; end if;

  select visit into vid from qr_service.submissions where id = submission;
  if not found then raise insufficient_privilege; end if;
  -- Same shift and visit locks as collection and close, then the pending row.
  if not exists (select from qr_service.visits x where x.id = vid and qr_service.can_venue(x.venue,'service'))
    then raise insufficient_privilege; end if;
  v := qr_service.lock_cashier_visit(vid);
  select * into s from qr_service.submissions
    where id = submission and visit = v.id and venue = v.venue for update;
  if not found then raise serialization_failure; end if;
  if s.status <> 'pending' then
    if s.decided_by = auth.uid() and s.status = response and s.reason is not distinct from refusal
      then return; end if;
    raise serialization_failure;
  end if;

  if approved then
    -- Keep confirmed prices, modifiers and routing. A removed or unavailable
    -- product must be refused explicitly instead of silently substituting it.
    perform p.id from jsonb_array_elements(s.lines) l
    join public.products p on p.id = (l->>'product_id')::uuid and p.menu_id = v.venue
    order by p.id for share of p;
    if exists (
      select from jsonb_array_elements(s.lines) l
      left join public.products p on p.id = (l->>'product_id')::uuid and p.menu_id = v.venue
      where p.available is not true
    ) then raise exception 'Produs indisponibil.' using errcode = 'PT409'; end if;

    insert into qr_service.orders (venue, visit, guest, submitted_by, request_id, shared, submission_id)
    select distinct v.venue, v.id, (l->>'guest')::uuid, s.submitted_by, s.request_id, s.shared, s.id
    from jsonb_array_elements(s.lines) l;

    -- One insert for the whole party. The stock trigger sees every line
    -- together and any shortage rolls back all tickets and the decision.
    insert into qr_service.order_items (order_id, product_id, name, quantity, unit_bani, modifiers, note, station)
    select o.id, l.product_id, l.name, l.quantity, l.unit_bani, l.modifiers, l.note, l.station
    from jsonb_to_recordset(s.lines) l(guest uuid, product_id uuid, name text, quantity int,
                                      unit_bani int, modifiers jsonb, note text, station text)
    join qr_service.orders o on o.submission_id = s.id and o.guest = l.guest;
  end if;

  update qr_service.submissions set status = response, reason = refusal,
    decided_at = clock_timestamp(), decided_by = auth.uid() where id = s.id;
  perform qr_service.touch(v.venue);
end;
$$;

create or replace function qr_service.record_payment(
  vid uuid, amount int, tip int, payment_method text, retry_key uuid
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v qr_service.visits := qr_service.lock_cashier_visit(vid);
  receipt qr_service.payments;
begin
  if not qr_service.can_venue(v.venue, 'billing') then raise insufficient_privilege; end if;
  if retry_key is null or amount is null or amount <= 0 or tip is null or tip < 0
    or payment_method is null or payment_method not in ('cash', 'card', 'room')
    or (payment_method = 'room' and v.point_kind <> 'room') then
    raise invalid_parameter_value;
  end if;

  select * into receipt from qr_service.payments where visit = v.id and request_id = retry_key;
  if found then
    if receipt.recorded_by is distinct from auth.uid() or receipt.amount_bani <> amount
      or receipt.tip_bani <> tip or receipt.method <> payment_method then
      raise serialization_failure;
    end if;
    return;
  end if;
  if amount > (select due_bani from qr_service.balance(v.id)) then
    raise serialization_failure;
  end if;
  insert into qr_service.payments (visit, amount_bani, tip_bani, method, request_id)
  values (v.id, amount, tip, payment_method, retry_key);
  perform qr_service.touch(v.venue);
end;
$$;

create or replace function qr_service.clear_visit_cart(vid uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v qr_service.visits := qr_service.lock_cashier_visit(vid);
begin
  if not qr_service.can_venue(v.venue, 'billing') then raise insufficient_privilege; end if;
  delete from qr_service.cart_items where visit = v.id;
  perform qr_service.touch(v.venue);
end;
$$;

create or replace function qr_service.visit_bill(vid uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  venue_id uuid;
begin
  select qr_service.require_capability(m.slug, 'billing') into venue_id
  from qr_service.visits v join public.menus m on m.id = v.venue
  where v.id = vid and v.closed_at is null;
  if not found then raise serialization_failure; end if;
  return jsonb_build_object(
    'items', qr_service.tickets(venue_id, vid, null),
    'bill', qr_service.bill(vid, true),
    'pending_count', (select count(*) from qr_service.submissions s where s.visit = vid and s.status = 'pending'),
    'cart_count', (select count(*) from qr_service.cart_items c where c.visit = vid)
  );
end;
$$;

create or replace function qr_service.pending_orders(venue_slug text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select qr_service.submission_list(qr_service.require_capability($1, 'service'), null, null)
$$;

create or replace function qr_service.pending_count(venue_slug text) returns bigint
language plpgsql stable security definer set search_path = '' as $$
declare
  v uuid := qr_service.require_venue(venue_slug);
begin
  if not qr_service.can_venue(v, 'service') then return 0; end if;
  return (select count(*) from qr_service.submissions where venue = v and status = 'pending');
end;
$$;

create or replace function qr_service.booking_board(venue_slug text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  venue_id uuid := qr_service.require_venue(venue_slug);
begin
  if not qr_service.can_venue(venue_id, 'reservations') then
    return jsonb_build_object('layout_revision', 0, 'pending_reservations', 0, 'bookings', '[]'::jsonb);
  end if;
  return jsonb_build_object(
    'layout_revision', coalesce((select revision from qr_service.layouts where venue = venue_id), 0),
    'pending_reservations', (select count(*) from qr_service.reservations where venue = venue_id and status = 'pending'),
    'bookings', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', id, 'point_id', point, 'starts_at', starts_at, 'ends_at', ends_at
      ) order by starts_at, id) from qr_service.reservations
      where venue = venue_id and status = 'confirmed' and ends_at > now() and starts_at < now() + interval '24 hours'
    ), '[]'::jsonb)
  );
end;
$$;

create or replace function qr_service.board_tickets(venue_slug text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', i.id, 'label', p.label, 'status', i.status
  ) order by i.created_at desc, i.id), '[]'::jsonb)
  from qr_service.visits v
  join qr_service.points p on p.id = v.point
  join qr_service.orders o on o.visit = v.id
  join qr_service.order_items i on i.order_id = o.id
  where v.venue = (select qr_service.require_venue($1)) and qr_service.can_venue(v.venue,'service')
    and v.closed_at is null and i.status in ('queued', 'ready')
$$;

create or replace function qr_service.board(venue_slug text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v uuid := qr_service.require_venue(venue_slug);
begin
  return jsonb_build_object(
    'menu_id', v,
    'staff_role', qr_service.staff_role_at(v),
    'permissions', qr_service.venue_permissions(v),
    'role', case when qr_menu_internal.owns_venue(v) then 'admin' else 'waiter' end,
    'points', coalesce((select jsonb_agg(jsonb_build_object(
      'id', p.id, 'label', p.label, 'zone', p.zone, 'kind', p.kind, 'seats', p.seats,
      'position', p.position, 'visit', case when a.id is not null and (qr_service.can_venue(v, 'service') or qr_service.can_venue(v, 'billing')) then jsonb_build_object(
        'id', a.id, 'party_size', a.party_size, 'opened_at', a.opened_at, 'assignee', a.assignee, 'pin', case when qr_service.can_venue(v, 'service') then a.pin end
      ) end
    ) order by p.position, p.label)
    from qr_service.points p
    left join qr_service.visits a on a.point = p.id and a.closed_at is null
    where p.venue = v and (qr_service.can_venue(v, 'service') or qr_service.can_venue(v, 'layout') or qr_service.can_venue(v, 'reservations') or qr_service.can_venue(v, 'billing'))), '[]'),
    'staff', coalesce((select jsonb_agg(jsonb_build_object(
      'id', s.id, 'name', s.name, 'role', s.staff_role, 'shift_since', s.shift_since, 'mine', s.account = auth.uid()
    ) order by s.name) from qr_service.staff s where s.venue = v and (qr_service.can_venue(v,'team') or s.account = auth.uid())), '[]'),
    'requests', coalesce((select jsonb_agg(jsonb_build_object(
      'id', r.id, 'point_id', p.id, 'label', p.label, 'status', r.status,
      'created_at', r.created_at, 'mine', coalesce(r.assignee = auth.uid(), false)
    ) order by r.created_at)
    from qr_service.requests r join qr_service.points p on p.id = r.point
    where p.venue = v and qr_service.can_venue(v,'service') and r.status <> 'done'), '[]')
  );
end;
$$;

create or replace function qr_service.venues() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'slug', m.slug, 'name', m.name, 'address', m.address, 'home', m.staff_home,
    'organization', o.name, 'revision', m.revision,
    'organization_revision', case when m.owner_id = auth.uid() then o.revision end,
    'role', case when m.owner_id = auth.uid() then 'admin' else 'waiter' end,
    'staff_role', qr_service.staff_role_at(m.id), 'permissions', qr_service.venue_permissions(m.id)
  ) order by m.creation_key is not null, m.name, m.slug), '[]')
  from public.menus m join qr_service.organizations o using (owner_id)
  where m.owner_id = auth.uid() or exists (
    select from qr_service.staff s where s.venue = m.id and s.account = auth.uid()
  );
$$;

create or replace function qr_service.advance(request_id uuid, next_status text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v uuid;
  admin boolean;
begin
  select m.id, m.owner_id = auth.uid() into v, admin from qr_service.requests r
  join qr_service.points p on p.id = r.point join public.menus m on m.id = p.venue
  where r.id = request_id;
  if not qr_service.can_venue(v, 'service') then raise insufficient_privilege; end if;
  perform qr_service.floor_operator(v);
  if not coalesce(admin, false) then
    -- Hold the membership until the transition commits. Revocation then releases any claim.
    perform from qr_service.staff where account = auth.uid() and venue = v for share;
    if not found then raise insufficient_privilege; end if;
  end if;
  update qr_service.requests
  set status = next_status, assignee = case when next_status = 'accepted' then auth.uid() end
  where id = request_id and (
    (status = 'pending' and next_status = 'accepted') or
    (status = 'accepted' and next_status = 'done' and (admin or assignee = auth.uid()))
  );
  if not found then raise serialization_failure; end if;
end;
$$;

create or replace function qr_service.set_shift(member_id uuid, working boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare s qr_service.staff;
begin
  if $2 is null then raise invalid_parameter_value; end if;
  select * into s from qr_service.staff where id = $1 for update;
  if not found then raise insufficient_privilege; end if;
  if s.account <> auth.uid() then
    perform qr_service.check_staff_change(s.venue, s.staff_role, s.staff_role, s.custom_permissions);
  end if;
  update qr_service.staff set shift_since = case when $2 then coalesce(shift_since, now()) end where id = $1;
end;
$$;

alter table qr_service.purchase_lines alter column unit_bani drop not null;
revoke execute on function qr_service.stock_overview_raw, qr_service.hide_costs
  from public, anon, authenticated, service_role;
notify pgrst, 'reload schema';

-- Reports may contain operational counts without financial or cost information.
create or replace function qr_service.insights(venue_slug text, span_days integer) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v uuid := qr_service.require_capability($1, 'reports');
  result jsonb := qr_service.insights_raw($1, $2);
  row_data jsonb;
  rows_data jsonb;
  financial boolean := qr_service.can_venue(v, 'finance');
  costs boolean := qr_service.can_venue(v, 'costs');
begin
  if not financial then
    result := result || jsonb_build_object('paid', null, 'tips', null);
    rows_data := '[]';
    for row_data in select value from jsonb_array_elements(result->'staff') loop
      rows_data := rows_data || jsonb_build_array(row_data || jsonb_build_object('paid', null, 'tips', null));
    end loop;
    result := jsonb_set(result, '{staff}', rows_data);
  end if;
  rows_data := '[]';
  for row_data in select value from jsonb_array_elements(result->'products') loop
    if not financial then row_data := row_data || jsonb_build_object('revenue', null); end if;
    if not costs then row_data := row_data || jsonb_build_object('cost', null); end if;
    if not financial or not costs then row_data := row_data || jsonb_build_object('margin', null); end if;
    rows_data := rows_data || jsonb_build_array(row_data);
  end loop;
  return jsonb_set(result, '{products}', rows_data);
end;
$$;
revoke execute on function qr_service.insights_raw from public, anon, authenticated, service_role;

-- Point and catalog media follow the same venue permissions as their editors.
create or replace function qr_service.media_for_edit(target_kind text, target_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if $1 = 'product' and exists (select from public.products p
    where p.id = $2 and qr_service.can_venue(p.menu_id, 'catalog'))
    then return qr_service.gallery_items($2, null); end if;
  if $1 = 'point' and exists (select from qr_service.points p
    where p.id = $2 and qr_service.can_venue(p.venue, 'layout'))
    then return qr_service.gallery_items(null, $2); end if;
  raise insufficient_privilege;
end;
$$;
create or replace function qr_service.remove_point(point_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform from qr_service.points where id = $1 and qr_service.can_venue(venue, 'layout') for update;
  if not found then raise insufficient_privilege; end if;
  if exists (select from qr_service.requests where point = $1 and status <> 'done')
    or exists (select from qr_service.visits where point = $1 and closed_at is null)
    then raise foreign_key_violation; end if;
  delete from qr_service.points where id = $1;
end;
$$;
create or replace function qr_service.add_point(venue_slug text, point_label text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v uuid := qr_service.require_capability($1, 'layout'); result uuid;
begin
  if $2 is null or $2 !~ '[^[:space:]]' or length(btrim($2)) > 60 then raise invalid_parameter_value; end if;
  insert into qr_service.points(venue, label) values (v, btrim($2)) returning id into result;
  return result;
end;
$$;

create or replace function qr_service.save_product_with_photo(
  expected_revision uuid, category_id uuid, product_name text, description text, portion text,
  price_bani int, available boolean, product_id uuid, image_url text, remove_sample boolean, media_change jsonb
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  pid uuid;
begin
  pid := qr_menu_internal.edit_product(expected_revision, product_id, category_id, product_name, description,
    portion, price_bani, available, image_url, remove_sample);
  if not exists (select from public.products p join public.menus m on m.id = p.menu_id
                 where p.id = pid and qr_service.can_venue(m.id, 'catalog')) then raise insufficient_privilege; end if;
  perform qr_service.apply_gallery(pid, null, media_change);
  return pid;
end;
$$;
notify pgrst, 'reload schema';
