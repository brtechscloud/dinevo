-- Half-open intervals permit back-to-back bookings. PostgreSQL arbitrates
-- concurrent confirmations, including two new requests for the same point.
create extension if not exists btree_gist with schema extensions;

create table qr_service.reservations (
  id uuid primary key default gen_random_uuid(),
  venue uuid not null references public.menus on delete cascade,
  revision integer not null default 1,
  status text not null check (status in ('pending','confirmed','arrived','completed','cancelled','no_show')),
  point uuid references qr_service.points on delete set null,
  point_label text,
  space_id uuid,
  space_name text not null,
  kind text not null check (kind in ('table','bar','room')),
  visit uuid unique references qr_service.visits on delete cascade,
  customer_name text not null,
  contact text not null,
  notes text not null,
  guests_count integer not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  key_hash bytea unique,
  created_at timestamptz not null default now(),
  check (starts_at < ends_at),
  check ((status in ('arrived','completed')) = (visit is not null)),
  exclude using gist (point with =, tstzrange(starts_at, ends_at, '[)') with &&)
    where (status in ('confirmed','arrived'))
);
create index reservations_by_venue on qr_service.reservations(venue, starts_at);
create index reservations_by_point on qr_service.reservations(point);
alter table qr_service.reservations enable row level security;
revoke all on qr_service.reservations from public, anon, authenticated, service_role;

create function qr_service.reservation_time(local_time text) returns timestamptz
language plpgsql stable set search_path = '' as $$
declare
  instant timestamptz;
begin
  if local_time is null or local_time !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T([01][0-9]|2[0-3]):[0-5][0-9]$'
    then raise invalid_parameter_value; end if;
  instant := local_time::timestamp at time zone 'Europe/Bucharest';
  -- Reject the missing hour at the spring clock change.
  if instant at time zone 'Europe/Bucharest' <> local_time::timestamp then raise invalid_parameter_value; end if;
  return instant;
exception when invalid_datetime_format or datetime_field_overflow then
  raise invalid_parameter_value;
end;
$$;

create function qr_service.reservation_key(guest_key text) returns bytea
language plpgsql immutable set search_path = '' as $$
begin
  if guest_key is null or guest_key !~* '^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
    then raise insufficient_privilege; end if;
  return sha256(convert_to(lower(guest_key), 'UTF8'));
end;
$$;

create function qr_service.validate_reservation() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.customer_name := btrim(new.customer_name);
  new.contact := btrim(coalesce(new.contact, ''));
  new.notes := btrim(coalesce(new.notes, ''));
  if new.customer_name is null or new.customer_name !~ '[^[:space:]]' or length(new.customer_name) > 80
    or (new.contact <> '' and (length(new.contact) not between 3 and 120 or new.contact !~ '[^[:space:]]'))
    or (new.status = 'pending' and new.contact = '')
    or length(new.notes) > 300 or new.guests_count is null or new.guests_count not between 1 and 200
    or new.starts_at >= new.ends_at or new.ends_at <= now()
    or (new.status = 'pending' and new.starts_at < date_trunc('minute', now()))
  then raise invalid_parameter_value; end if;
  return new;
end;
$$;
create trigger reservation_fields before insert or update of customer_name, contact, notes, guests_count, starts_at, ends_at
  on qr_service.reservations for each row execute function qr_service.validate_reservation();
create trigger reservation_changed after insert or update on qr_service.reservations
  for each row execute function qr_service.notify_board();

-- Only aggregate capacity by space and point type leaves this private mapping.
create function qr_service.booking_points(venue_id uuid)
returns table(point_id uuid, space_id uuid, space_name text, kind text, capacity integer)
language sql stable set search_path = '' as $$
  with placed as (
    select (i->>'pointId')::uuid as point_id, (s->>'id')::uuid as space_id, s->>'name' as name
    from qr_service.layouts d
    cross join lateral jsonb_array_elements(d.plan->'levels') l
    cross join lateral jsonb_array_elements(d.plan->'spaces') s
    cross join lateral jsonb_array_elements(l->'items') i
    where d.venue = $1 and (l->>'spaceId')::uuid = (s->>'id')::uuid
  )
  select p.id, a.space_id, coalesce(a.name, case when exists (select from placed) then 'Alte zone' else m.name end),
    p.kind, p.seats
  from qr_service.points p join public.menus m on m.id = p.venue
  left join placed a on a.point_id = p.id where p.venue = $1
$$;

create function qr_service.reservation_options(venue_slug text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(o) order by o.space_id is null, o.name, o.kind), '[]'::jsonb)
  from (
    select p.space_id, p.space_name as name, p.kind, max(p.capacity) as capacity
    from qr_service.booking_points((select id from public.menus where slug = $1)) p
    group by p.space_id, p.space_name, p.kind
  ) o
$$;

create function qr_service.request_reservation(
  venue_slug text, point_kind text, guest_name text, guest_contact text, party_size integer,
  local_start text, local_end text, guest_notes text, guest_key text, requested_space uuid
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  venue_id uuid;
  digest bytea := qr_service.reservation_key(guest_key);
  booking_id uuid;
  area text;
begin
  select id into venue_id from public.menus where slug = venue_slug;
  if not found then raise invalid_parameter_value; end if;
  select id into booking_id from qr_service.reservations where key_hash = digest and venue = venue_id;
  if found then return booking_id; end if;
  if party_size is null or party_size not between 1 and 200 or point_kind is null
    or point_kind not in ('table','room','bar') then raise invalid_parameter_value; end if;

  select p.space_name into area from qr_service.booking_points(venue_id) p
  where p.space_id is not distinct from requested_space and p.kind = point_kind and p.capacity >= party_size
  limit 1;
  if not found then raise serialization_failure; end if;
  insert into qr_service.reservations(
    venue, status, space_id, space_name, kind, customer_name, contact, guests_count, starts_at, ends_at, notes, key_hash
  ) values (
    venue_id, 'pending', requested_space, area, point_kind, guest_name, guest_contact, party_size,
    qr_service.reservation_time(local_start), qr_service.reservation_time(local_end), guest_notes, digest
  ) on conflict (key_hash) do nothing returning id into booking_id;
  if not found then
    select id into booking_id from qr_service.reservations where key_hash = digest and venue = venue_id;
    if not found then raise insufficient_privilege; end if;
  end if;
  return booking_id;
end;
$$;

create function qr_service.reservation_status(guest_key text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  result jsonb;
begin
  select jsonb_build_object('status', status, 'starts_at', starts_at, 'ends_at', ends_at,
    'guests_count', guests_count, 'space_name', space_name, 'kind', kind)
  into result from qr_service.reservations where key_hash = qr_service.reservation_key(guest_key);
  if not found then raise insufficient_privilege; end if;
  return result;
end;
$$;

create function qr_service.reservation_day(venue_slug text, business_day date) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  venue_id uuid := qr_service.require_venue(venue_slug);
  since timestamptz := business_day::timestamp at time zone 'Europe/Bucharest';
  until_next timestamptz := (business_day + 1)::timestamp at time zone 'Europe/Bucharest';
begin
  if business_day is null then raise invalid_parameter_value; end if;
  return (
    select coalesce(jsonb_agg(to_jsonb(b) order by b.starts_at, b.id), '[]'::jsonb)
    from (
      select r.id, r.revision, r.status, r.point as point_id,
        case when r.status = 'confirmed' then coalesce(p.label, r.point_label) else r.point_label end as point_label,
        r.space_id, r.space_name, r.kind, r.customer_name, r.contact, r.guests_count, r.starts_at, r.ends_at, r.notes
      from qr_service.reservations r left join qr_service.points p on p.id = r.point
      where r.venue = venue_id and (r.status in ('pending','arrived') or (r.starts_at < until_next and r.ends_at > since))
    ) b
  );
end;
$$;

create function qr_service.reservation_conflicts(venue_slug text, local_start text, local_end text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  venue_id uuid := qr_service.require_venue(venue_slug);
  first_at timestamptz := qr_service.reservation_time(local_start);
  last_at timestamptz := qr_service.reservation_time(local_end);
begin
  if first_at >= last_at then raise invalid_parameter_value; end if;
  return (
    select coalesce(jsonb_agg(jsonb_build_object('point_id', point, 'reservation_id', id)), '[]'::jsonb)
    from qr_service.reservations where venue = venue_id and point is not null and status in ('confirmed','arrived')
      and starts_at < last_at and ends_at > first_at
  );
end;
$$;

create function qr_service.save_reservation(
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
    if booking.status = 'pending' and (booking.kind <> target.kind or booking.space_id is distinct from area_id)
      then raise serialization_failure; end if;
    update qr_service.reservations
    set status = 'confirmed', revision = revision + 1, point = target.id, point_label = target.label,
      space_id = area_id, space_name = area_name, kind = target.kind, customer_name = guest_name,
      contact = guest_contact, guests_count = party_size, starts_at = first_at, ends_at = last_at, notes = guest_notes
    where id = booking_id;
  end if;
  return booking_id;
end;
$$;

create function qr_service.reservation_action(booking_id uuid, expected_revision integer, action_name text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  booking qr_service.reservations;
  next_status text;
  session_id uuid;
begin
  select * into booking from qr_service.reservations where id = booking_id;
  if not found then raise insufficient_privilege; end if;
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

create function qr_service.finish_reservation() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update qr_service.reservations set status = 'completed', revision = revision + 1
  where visit = new.id and status = 'arrived';
  return null;
end;
$$;
create trigger finish_reservation after update of closed_at on qr_service.visits
  for each row when (old.closed_at is null and new.closed_at is not null)
  execute function qr_service.finish_reservation();

-- A released point may be removed. Its label and space remain in the history.
create function qr_service.protect_reservations() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    if exists (select from public.menus where id = old.venue) and exists (
      select from qr_service.reservations where point = old.id and status = 'confirmed' and ends_at > now()
    ) then raise foreign_key_violation; end if;
    return old;
  end if;
  if exists (
    select from qr_service.reservations where point = old.id and status in ('confirmed','arrived') and ends_at > now()
      and (kind <> new.kind or guests_count > new.seats)
  ) then
    raise exception 'Păstrează tipul și capacitatea necesare rezervărilor existente.' using errcode = 'PT409';
  end if;
  return new;
end;
$$;
create trigger protect_reservations before delete or update of kind, seats on qr_service.points
  for each row execute function qr_service.protect_reservations();

create function qr_service.booking_board(venue_slug text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  venue_id uuid := qr_service.require_venue(venue_slug);
begin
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

create or replace function public.service_board(venue_slug text) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select qr_service.board($1) || jsonb_build_object('tickets', qr_service.board_tickets($1))
    || qr_service.booking_board($1)
$$;
create function public.reservation_options(venue_slug text) returns jsonb
language sql stable security invoker set search_path = '' as $$ select qr_service.reservation_options($1) $$;
create function public.request_reservation(
  venue_slug text, point_kind text, customer_name text, contact text, guests_count integer,
  starts_at text, ends_at text, notes text, guest_key text, space_id uuid default null
) returns uuid language sql security invoker set search_path = ''
as $$ select qr_service.request_reservation($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) $$;
create function public.reservation_status(guest_key text) returns jsonb
language sql stable security invoker set search_path = '' as $$ select qr_service.reservation_status($1) $$;

create function public.reservations(venue_slug text, business_day date) returns jsonb
language sql stable security invoker set search_path = '' as $$ select qr_service.reservation_day($1,$2) $$;
create function public.reservation_conflicts(venue_slug text, starts_at text, ends_at text) returns jsonb
language sql stable security invoker set search_path = '' as $$ select qr_service.reservation_conflicts($1,$2,$3) $$;
create function public.save_reservation(
  venue_slug text, point_id uuid, customer_name text, contact text, guests_count integer,
  starts_at text, ends_at text, notes text, reservation_id uuid default null, expected_revision integer default null
) returns uuid language sql security invoker set search_path = ''
as $$ select qr_service.save_reservation($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) $$;
create function public.reservation_action(reservation_id uuid, expected_revision integer, action_name text)
returns void language sql security invoker set search_path = '' as $$ select qr_service.reservation_action($1,$2,$3) $$;

revoke execute on function qr_service.reservation_time, qr_service.reservation_key, qr_service.validate_reservation,
  qr_service.booking_points, qr_service.finish_reservation, qr_service.protect_reservations, qr_service.booking_board,
  qr_service.reservation_options, qr_service.request_reservation, qr_service.reservation_status,
  qr_service.reservation_day, qr_service.reservation_conflicts, qr_service.save_reservation, qr_service.reservation_action,
  public.reservation_options, public.request_reservation, public.reservation_status,
  public.reservations, public.reservation_conflicts, public.save_reservation, public.reservation_action
  from public, anon, authenticated, service_role;
grant execute on function qr_service.reservation_options, qr_service.request_reservation, qr_service.reservation_status,
  public.reservation_options, public.request_reservation, public.reservation_status to anon, authenticated;
grant execute on function qr_service.reservation_day, qr_service.reservation_conflicts, qr_service.save_reservation,
  qr_service.reservation_action, qr_service.booking_board, public.reservations, public.reservation_conflicts,
  public.save_reservation, public.reservation_action to authenticated;

notify pgrst, 'reload schema';
