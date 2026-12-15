-- Public walk-ins and delivery pickups share the guard. Only the reservation
-- action may check in a confirmed party through the internal open_visit.
create function qr_service.walk_in(point_id uuid, guests_count integer) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  venue_id uuid;
  checked_at timestamptz;
begin
  select venue into venue_id from qr_service.points where id = point_id;
  if not found then raise insufficient_privilege; end if;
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

create or replace function public.open_visit(point_id uuid, guests_count integer) returns uuid
language sql security invoker set search_path = '' as $$ select qr_service.walk_in($1, $2) $$;

-- save_reservation already holds the same point lock. An open visit blocks
-- only immediate confirmations, since its eventual end time is unknown.
create function qr_service.guard_occupied_point() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if new.starts_at <= clock_timestamp() and exists (
    select from qr_service.visits where venue = new.venue and point = new.point and closed_at is null
  ) then raise unique_violation; end if;
  return new;
end;
$$;
create trigger reservation_occupancy before insert or update of status, point, starts_at, ends_at
  on qr_service.reservations for each row when (new.status = 'confirmed')
  execute function qr_service.guard_occupied_point();

create or replace function qr_service.reservation_conflicts(venue_slug text, local_start text, local_end text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  venue_id uuid := qr_service.require_venue(venue_slug);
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

revoke execute on function qr_service.open_visit, qr_service.walk_in, qr_service.guard_occupied_point,
  public.open_visit, qr_service.reservation_conflicts from public, anon, authenticated, service_role;
grant execute on function qr_service.walk_in, public.open_visit, qr_service.reservation_conflicts to authenticated;

notify pgrst, 'reload schema';
