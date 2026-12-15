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

-- A request has a preferred space, whereas a confirmed booking has a point.
-- Keep closed, cancelled, no-show and expired bookings exactly as recorded.
create function qr_service.sync_booking_spaces(venue_id uuid) returns void
language sql set search_path = '' as $$
  update qr_service.reservations r
  set space_id = p.space_id, space_name = p.space_name, revision = r.revision + 1
  from qr_service.booking_points($1) p
  where r.venue = $1 and r.point = p.point_id
    and (r.status = 'arrived' or (r.status = 'confirmed' and r.ends_at > now()))
    and (r.space_id, r.space_name) is distinct from (p.space_id, p.space_name);

  -- A removed space stays on the request until staff explicitly reassign it.
  update qr_service.reservations r
  set space_name = s->>'name', revision = r.revision + 1
  from qr_service.layouts d cross join lateral jsonb_array_elements(d.plan->'spaces') s
  where d.venue = $1 and r.venue = $1 and r.status = 'pending'
    and r.space_id = (s->>'id')::uuid and r.space_name is distinct from (s->>'name');
$$;

create function qr_service.keep_booked_spaces() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select from public.menus where id = new.venue) then return null; end if;
  -- The layout write already holds the row lock taken FOR SHARE by
  -- save_reservation. Compare actual placements, including pre-migration plans.
  if tg_op = 'UPDATE' then
    if exists (
      with previous as (
        select (i->>'pointId')::uuid as point_id, (l->>'spaceId')::uuid as space_id
        from jsonb_array_elements(old.plan->'levels') l
        cross join lateral jsonb_array_elements(l->'items') i
      )
      select from previous a
      join qr_service.reservations r on r.point = a.point_id and r.venue = new.venue
      left join qr_service.booking_points(new.venue) p on p.point_id = a.point_id
      where (r.status = 'arrived' or (r.status = 'confirmed' and r.ends_at > now()))
        and a.space_id is distinct from p.space_id
    ) then
      raise exception 'Păstrează punctele rezervate în spațiul lor sau realocă rezervările înainte de a salva planul.'
        using errcode = '23503';
    end if;
  end if;
  perform qr_service.sync_booking_spaces(new.venue);
  return null;
end;
$$;
revoke execute on function qr_service.sync_booking_spaces, qr_service.keep_booked_spaces
  from public, anon, authenticated, service_role;
create trigger keep_booked_spaces after insert or update of plan on qr_service.layouts
  for each row execute function qr_service.keep_booked_spaces();

-- Reconcile any live bookings that predate this guard without changing plans.
do $$
begin
  perform qr_service.sync_booking_spaces(d.venue) from qr_service.layouts d
  where exists (select from qr_service.reservations r where r.venue = d.venue
    and r.status in ('pending','confirmed','arrived'));
end;
$$;
