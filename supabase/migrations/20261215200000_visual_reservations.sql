-- Preferences are historical snapshots, never a hold on a table or room.
-- The original exclusion constraint still arbitrates every actual confirmation.
alter table qr_service.reservations
  add column preferred_point uuid,
  add column preferred_label text;

-- Each offer refers to exactly one revision. A new offer, cancellation or edit
-- supersedes the last one. Retaining replies makes a lost response safe to retry.
create table qr_service.reservation_offers (
  reservation uuid not null references qr_service.reservations on delete cascade,
  revision integer not null,
  point uuid not null,
  label text not null,
  space_id uuid,
  space_name text not null,
  level_id uuid,
  level_name text,
  accepted boolean,
  created_at timestamptz not null default now(),
  answered_at timestamptz,
  primary key (reservation, revision)
);
alter table qr_service.reservation_offers enable row level security;
revoke all on qr_service.reservation_offers from public, anon, authenticated, service_role;

-- Public references must not be usable as the point UUID from the physical QR.
create function qr_service.reservation_ref(point_id uuid) returns text
language sql immutable strict set search_path = '' as $$
  select encode(sha256(uuid_send($1)), 'hex')
$$;

create function qr_service.reservation_places(venue_id uuid)
returns table (
  point_id uuid, public_ref text, label text, kind text, capacity integer,
  space_id uuid, space_name text, level_id uuid, level_name text
) language sql stable set search_path = '' as $$
  with placed as (
    select (i->>'pointId')::uuid as point_id, (l->>'id')::uuid as level_id, l->>'name' as level_name
    from qr_service.layouts d
    cross join lateral jsonb_array_elements(d.plan->'levels') l
    cross join lateral jsonb_array_elements(l->'items') i
    where d.venue = $1
  )
  select b.point_id, qr_service.reservation_ref(p.id), p.label, b.kind, b.capacity,
         b.space_id, b.space_name, a.level_id, a.level_name
  from qr_service.booking_points($1) b
  join qr_service.points p on p.id = b.point_id and p.venue = $1
  left join placed a on a.point_id = b.point_id
$$;

create function qr_service.available_for_booking(point_id uuid, first_at timestamptz, last_at timestamptz)
returns boolean language sql stable set search_path = '' as $$
  select $3 > now() and not exists (
    select from qr_service.reservations r where r.point = $1 and r.status in ('confirmed', 'arrived')
      and r.starts_at < $3 and r.ends_at > $2
  ) and not exists (
    select from qr_service.visits v where v.point = $1 and v.closed_at is null and $2 <= now()
  )
$$;

-- Only the requested space and matching points leave the server. Outline,
-- walls and doors contain only geometric fields validated by layout_points.
create function qr_service.reservation_plan(
  venue_slug text, point_kind text, party_size integer, local_start text, local_end text, requested_space uuid
) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  venue_id uuid;
  first_at timestamptz := qr_service.reservation_time(local_start);
  last_at timestamptz := qr_service.reservation_time(local_end);
begin
  select id into venue_id from public.menus where slug = venue_slug;
  if not found or party_size is null or party_size not between 1 and 200
    or point_kind is null or point_kind not in ('table', 'bar', 'room')
    or first_at >= last_at or last_at <= now() then raise invalid_parameter_value; end if;
  return (
    with candidates as (
      select p.*, qr_service.available_for_booking(p.point_id, first_at, last_at) as available
      from qr_service.reservation_places(venue_id) p
      where p.space_id is not distinct from requested_space and p.kind = point_kind and p.capacity >= party_size
    ), levels as (
      select l, pos from qr_service.layouts d
      cross join lateral jsonb_array_elements(d.plan->'levels') with ordinality as plan(l, pos)
      where d.venue = venue_id and (l->>'spaceId')::uuid = requested_space
        and exists (select from candidates c where c.level_id = (l->>'id')::uuid)
    )
    select jsonb_build_object(
      'points', coalesce((select jsonb_agg(jsonb_build_object(
        'point_id', c.public_ref, 'label', c.label, 'capacity', c.capacity, 'available', c.available,
        'level_id', c.level_id, 'level_name', c.level_name
      ) order by c.available desc, c.capacity, c.label) from candidates c), '[]'::jsonb),
      'levels', coalesce((select jsonb_agg(jsonb_build_object(
        'id', l->>'id', 'spaceId', l->>'spaceId', 'name', l->>'name',
        'outline', l->'outline', 'walls', l->'walls', 'doors', l->'doors',
        'landmarks', coalesce((select jsonb_agg(jsonb_build_object(
          'x', a->'x', 'y', a->'y', 'width', a->'width', 'height', a->'height', 'kind', a->'kind'
        )) from jsonb_array_elements(l->'landmarks') a
        where a->>'kind' in ('beach','water','pool','terrace','street','garden')), '[]'::jsonb),
        'items', coalesce((select jsonb_agg(jsonb_build_object(
          'pointId', c.public_ref, 'x', i->'x', 'y', i->'y', 'width', i->'width',
          'height', i->'height', 'round', i->'round'
        )) from jsonb_array_elements(l->'items') i
        join candidates c on c.point_id = (i->>'pointId')::uuid), '[]'::jsonb)
      ) order by pos) from levels), '[]'::jsonb)
    )
  );
end;
$$;

create function qr_service.request_visual_reservation(
  venue_slug text, point_kind text, guest_name text, guest_contact text, party_size integer,
  local_start text, local_end text, guest_notes text, guest_key text, requested_space uuid, preferred_ref text
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  venue_id uuid;
  digest bytea := qr_service.reservation_key(guest_key);
  booking_id uuid;
  wanted uuid;
  place record;
  first_at timestamptz;
  last_at timestamptz;
begin
  if preferred_ref is null then
    return qr_service.request_reservation($1,$2,$3,$4,$5,$6,$7,$8,$9,$10);
  end if;
  select id into venue_id from public.menus where slug = venue_slug;
  if not found then raise invalid_parameter_value; end if;
  select id into booking_id from qr_service.reservations where key_hash = digest and venue = venue_id;
  if found then return booking_id; end if;
  select p.id into wanted from qr_service.points p
  where p.venue = venue_id and qr_service.reservation_ref(p.id) = preferred_ref for update;
  if not found then raise serialization_failure; end if;
  perform from qr_service.layouts where venue = venue_id for share;
  select p.* into place from qr_service.reservation_places(venue_id) p
  where p.point_id = wanted and p.kind = point_kind and p.capacity >= party_size
    and p.space_id is not distinct from requested_space;
  if not found then raise serialization_failure; end if;
  first_at := qr_service.reservation_time(local_start);
  last_at := qr_service.reservation_time(local_end);
  if not qr_service.available_for_booking(wanted, first_at, last_at) then raise exclusion_violation; end if;
  insert into qr_service.reservations(
    venue, status, space_id, space_name, kind, customer_name, contact, guests_count, starts_at, ends_at,
    notes, key_hash, preferred_point, preferred_label
  ) values (
    venue_id, 'pending', requested_space, place.space_name, point_kind, guest_name, guest_contact,
    party_size, first_at, last_at, guest_notes, digest, wanted, place.label
  ) on conflict (key_hash) do nothing returning id into booking_id;
  if not found then
    select id into booking_id from qr_service.reservations where key_hash = digest and venue = venue_id;
    if not found then raise insufficient_privilege; end if;
  end if;
  return booking_id;
end;
$$;

-- A place may have been resized, moved, renamed, removed or booked since the offer.
create function qr_service.offer_available(
  booking qr_service.reservations, offer qr_service.reservation_offers
) returns boolean language sql stable set search_path = '' as $$
  select exists (
    select from qr_service.reservation_places((booking).venue) p
    where p.point_id = (offer).point and p.kind = (booking).kind and p.capacity >= (booking).guests_count
      and p.space_id is not distinct from (offer).space_id and p.level_id is not distinct from (offer).level_id
      and p.label = (offer).label and p.space_name = (offer).space_name
      and p.level_name is not distinct from (offer).level_name
      and qr_service.available_for_booking(p.point_id, (booking).starts_at, (booking).ends_at)
  )
$$;

create or replace function qr_service.reservation_status(guest_key text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  result jsonb;
begin
  select jsonb_build_object(
    'status', r.status, 'starts_at', r.starts_at, 'ends_at', r.ends_at, 'guests_count', r.guests_count,
    'space_name', r.space_name, 'kind', r.kind, 'revision', r.revision,
    'preferred_label', r.preferred_label, 'preferred_point_id', qr_service.reservation_ref(r.preferred_point),
    'point_id', qr_service.reservation_ref(r.point), 'point_label',
    case when r.status = 'confirmed' then coalesce(p.label, r.point_label) else r.point_label end,
    'alternative', case when r.status = 'pending' and a.point is not null then jsonb_build_object(
      'point_id', qr_service.reservation_ref(a.point), 'label', a.label, 'space_name', a.space_name,
      'level_name', a.level_name, 'available', qr_service.offer_available(r, a)
    ) end
  ) into result from qr_service.reservations r left join qr_service.points p on p.id = r.point
  left join qr_service.reservation_offers a on a.reservation = r.id and a.revision = r.revision
  where r.key_hash = qr_service.reservation_key(guest_key);
  if not found then raise insufficient_privilege; end if;
  return result;
end;
$$;

create or replace function qr_service.reservation_day(venue_slug text, business_day date) returns jsonb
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

-- Lock staff, point, layout and reservation in the same order as staff confirmation.
create function qr_service.propose_reservation(booking_id uuid, chosen_point uuid, expected_revision integer)
returns void language plpgsql security definer set search_path = '' as $$
declare
  booking qr_service.reservations;
  place record;
  venue_id uuid;
begin
  select venue into venue_id from qr_service.reservations where id = booking_id;
  if not found then raise insufficient_privilege; end if;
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

-- A staff save may confirm the chosen point. A different point requires a
-- positive guest reply to the current offer, even through the pre-existing API.
create function qr_service.respect_preference() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.preferred_point is not null and (
    new.point is distinct from old.preferred_point or new.space_id is distinct from old.space_id
    or new.point_label is distinct from old.preferred_label
  ) and not exists (
    select from qr_service.reservation_offers a where a.reservation = old.id
      and a.revision = old.revision and a.point = new.point and a.accepted
  ) then raise serialization_failure; end if;
  return new;
end;
$$;
create trigger reservation_preference before update of status on qr_service.reservations
for each row when (old.status = 'pending' and new.status = 'confirmed')
execute function qr_service.respect_preference();

create function qr_service.answer_reservation(guest_key text, expected_revision integer, accept boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare
  booking qr_service.reservations;
  offer qr_service.reservation_offers;
begin
  if accept is null or expected_revision is null then raise invalid_parameter_value; end if;
  select * into booking from qr_service.reservations where key_hash = qr_service.reservation_key(guest_key);
  if not found then raise insufficient_privilege; end if;
  select * into offer from qr_service.reservation_offers
  where reservation = booking.id and revision = expected_revision;
  if not found then raise serialization_failure; end if;
  if accept then
    perform from qr_service.points where venue = booking.venue and id = offer.point for update;
    perform from qr_service.layouts where venue = booking.venue for share;
  end if;
  select * into strict booking from qr_service.reservations where id = booking.id for update;
  select * into strict offer from qr_service.reservation_offers
  where reservation = booking.id and revision = expected_revision for update;
  if offer.accepted = accept then return; end if;
  if offer.accepted is not null or booking.status <> 'pending' or booking.revision <> expected_revision
    then raise serialization_failure; end if;
  update qr_service.reservation_offers set accepted = accept, answered_at = clock_timestamp()
  where reservation = booking.id and revision = expected_revision;
  if accept then
    if not qr_service.offer_available(booking, offer) then raise exclusion_violation; end if;
    update qr_service.reservations set status = 'confirmed', point = offer.point,
      point_label = offer.label, space_id = offer.space_id, space_name = offer.space_name, revision = revision + 1
    where id = booking.id;
  else
    update qr_service.reservations set revision = revision + 1 where id = booking.id;
  end if;
end;
$$;

create function public.reservation_plan(
  venue_slug text, point_kind text, guests_count integer, starts_at text, ends_at text, space_id uuid default null
) returns jsonb language sql stable security invoker set search_path = ''
as $$ select qr_service.reservation_plan($1,$2,$3,$4,$5,$6) $$;

-- Replace the old signature instead of overloading RPCs with optional arguments.
drop function public.request_reservation(text,text,text,text,integer,text,text,text,text,uuid);
create function public.request_reservation(
  venue_slug text, point_kind text, customer_name text, contact text, guests_count integer,
  starts_at text, ends_at text, notes text, guest_key text, space_id uuid default null,
  preferred_point_id text default null
) returns uuid language sql security invoker set search_path = ''
as $$ select qr_service.request_visual_reservation($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) $$;

create function public.propose_reservation(reservation_id uuid, point_id uuid, expected_revision integer)
returns void language sql security invoker set search_path = ''
as $$ select qr_service.propose_reservation($1,$2,$3) $$;

create function public.answer_reservation(guest_key text, expected_revision integer, accept boolean)
returns void language sql security invoker set search_path = ''
as $$ select qr_service.answer_reservation($1,$2,$3) $$;

revoke execute on function qr_service.reservation_ref, qr_service.reservation_places,
  qr_service.available_for_booking, qr_service.offer_available, qr_service.respect_preference,
  qr_service.request_reservation, qr_service.request_visual_reservation, qr_service.reservation_plan,
  qr_service.propose_reservation, qr_service.answer_reservation, public.propose_reservation,
  public.answer_reservation, public.request_reservation, public.reservation_plan
  from public, anon, authenticated, service_role;
grant execute on function qr_service.request_visual_reservation, qr_service.reservation_plan,
  qr_service.answer_reservation, public.answer_reservation, public.request_reservation,
  public.reservation_plan to anon, authenticated;
grant execute on function qr_service.propose_reservation, public.propose_reservation to authenticated;

notify pgrst, 'reload schema';
