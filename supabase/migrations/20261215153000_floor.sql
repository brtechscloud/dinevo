-- A point is permanent. A visit belongs to one party and keeps its labels
-- even when the point or the staff membership is retired.
alter table qr_service.points
  add column zone text not null default 'Sală',
  add column kind text not null default 'table' check (kind in ('table', 'bar', 'room')),
  add column seats integer not null default 4 check (seats between 1 and 200),
  add column position integer not null default 0 check (position between 0 and 999999);
alter table qr_service.staff add column shift_since timestamptz;

create table qr_service.visits (
  id uuid primary key default gen_random_uuid(),
  venue uuid not null references public.menus on delete cascade,
  point uuid references qr_service.points on delete set null,
  point_label text not null,
  point_kind text not null,
  party_size integer not null check (party_size between 1 and 200),
  opened_at timestamptz not null default now(),
  closed_at timestamptz,
  assignee uuid references qr_service.staff on delete set null,
  assignee_name text,
  pin text,
  failed_attempts integer not null default 0,
  first_failure timestamptz,
  check ((closed_at is null and point is not null and pin is not null and pin ~ '^[0-9]{6}$')
      or (closed_at is not null and pin is null))
);
create unique index occupied_point on qr_service.visits(point) where closed_at is null;
create index venue_visit_history on qr_service.visits(venue, opened_at);

create table qr_service.guests (
  id uuid primary key default gen_random_uuid(),
  visit uuid not null references qr_service.visits on delete cascade,
  account uuid references auth.users on delete set null,
  joined_at timestamptz not null default now(),
  key_hash bytea unique not null
);
create index visit_guests on qr_service.guests(visit);
alter table qr_service.visits enable row level security;
alter table qr_service.guests enable row level security;
revoke all on qr_service.visits, qr_service.guests from public, anon, authenticated, service_role;

-- Internal helpers run in the calling RPC's transaction. No client-supplied role.
create function qr_service.require_venue(venue_slug text, admin_only boolean default false) returns uuid
language plpgsql stable set search_path = '' as $$
declare
  venue_id uuid;
begin
  select m.id into venue_id from public.menus m
  where m.slug = venue_slug and (m.owner_id = auth.uid() or (not admin_only and exists (
    select from qr_service.staff s where s.venue = m.id and s.account = auth.uid()
  )));
  if not found then raise insufficient_privilege; end if;
  return venue_id;
end;
$$;

-- Realtime only conveys invalidation. The board RPC checks access again.
create table public.venue_pulses (
  menu_id uuid primary key references public.menus on delete cascade,
  revision uuid not null default gen_random_uuid()
);
alter table public.venue_pulses enable row level security;
revoke all on public.venue_pulses from public, anon, authenticated, service_role;
grant select on public.venue_pulses to authenticated;

create function qr_service.can_read_pulse(venue_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select from public.menus where id = venue_id and owner_id = auth.uid())
      or exists (select from qr_service.staff where venue = venue_id and account = auth.uid());
$$;
create policy "Only this venue's team" on public.venue_pulses
  for select to authenticated using (qr_service.can_read_pulse(menu_id));

insert into public.venue_pulses(menu_id) select id from public.menus where owner_id is not null;
do $$
begin
  if not exists (select from pg_publication where pubname = 'supabase_realtime') then
    create publication supabase_realtime;
  end if;
  if not exists (select from pg_publication_tables where pubname = 'supabase_realtime'
                 and schemaname = 'public' and tablename = 'venue_pulses') then
    alter publication supabase_realtime add table public.venue_pulses;
  end if;
end;
$$;

create function qr_service.touch(venue_id uuid) returns void
language sql set search_path = '' as $$
  insert into public.venue_pulses(menu_id) select id from public.menus where id = venue_id
  on conflict (menu_id) do update set revision = excluded.revision;
$$;

create function qr_service.notify_board() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'requests' then
    perform qr_service.touch(p.venue) from qr_service.points p where p.id = new.point;
  elsif tg_table_name = 'menus' then
    perform qr_service.touch(new.id);
  elsif tg_op = 'DELETE' then
    perform qr_service.touch(old.venue);
  else
    perform qr_service.touch(new.venue);
  end if;
  return null;
end;
$$;
create trigger init_pulse after insert on public.menus
  for each row execute function qr_service.notify_board();
create trigger points_changed after insert or update or delete on qr_service.points
  for each row execute function qr_service.notify_board();
create trigger team_changed after insert or update or delete on qr_service.staff
  for each row execute function qr_service.notify_board();
create trigger request_changed after insert or update on qr_service.requests
  for each row execute function qr_service.notify_board();
-- Acquire the revision lock only after any stock mutations in a delivery import.
create constraint trigger visit_opened after insert on qr_service.visits
  deferrable initially deferred for each row execute function qr_service.notify_board();
create trigger visit_changed after update of closed_at, assignee on qr_service.visits
  for each row execute function qr_service.notify_board();

create or replace function qr_service.board(venue_slug text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v uuid := qr_service.require_venue(venue_slug);
begin
  return jsonb_build_object(
    'menu_id', v,
    'role', case when v = qr_menu_internal.my_menu_id() then 'admin' else 'waiter' end,
    'points', coalesce((select jsonb_agg(jsonb_build_object(
      'id', p.id, 'label', p.label, 'zone', p.zone, 'kind', p.kind, 'seats', p.seats,
      'position', p.position, 'visit', case when a.id is not null then jsonb_build_object(
        'id', a.id, 'party_size', a.party_size, 'opened_at', a.opened_at, 'assignee', a.assignee, 'pin', a.pin
      ) end
    ) order by p.position, p.label)
    from qr_service.points p
    left join qr_service.visits a on a.point = p.id and a.closed_at is null
    where p.venue = v), '[]'),
    'staff', coalesce((select jsonb_agg(jsonb_build_object(
      'id', s.id, 'name', s.name, 'shift_since', s.shift_since, 'mine', s.account = auth.uid()
    ) order by s.name) from qr_service.staff s where s.venue = v), '[]'),
    'requests', coalesce((select jsonb_agg(jsonb_build_object(
      'id', r.id, 'point_id', p.id, 'label', p.label, 'status', r.status,
      'created_at', r.created_at, 'mine', coalesce(r.assignee = auth.uid(), false)
    ) order by r.created_at)
    from qr_service.requests r join qr_service.points p on p.id = r.point
    where p.venue = v and r.status <> 'done'), '[]')
  );
end;
$$;

create or replace function qr_service.point(venue_slug text, point_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  result jsonb;
begin
  select jsonb_build_object('label', p.label, 'occupied', exists (
    select from qr_service.visits v where v.point = p.id and v.closed_at is null
  )) into strict result from qr_service.points p join public.menus m on m.id = p.venue
  where p.id = point_id and m.slug = venue_slug;
  return result;
end;
$$;

create function qr_service.configure_point(
  venue_slug text, point_label text, zone_name text, point_kind text,
  seat_count integer, sort_index integer, point_id uuid
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v uuid := qr_service.require_venue(venue_slug, true);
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

create or replace function qr_service.remove_point(point_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform from qr_service.points where id = point_id and venue = qr_menu_internal.my_menu_id() for update;
  if not found then raise insufficient_privilege; end if;
  if exists (select from qr_service.requests where point = point_id and status <> 'done')
    or exists (select from qr_service.visits where point = point_id and closed_at is null) then
    raise foreign_key_violation;
  end if;
  delete from qr_service.points where id = point_id;
end;
$$;

-- Staff locks precede point and visit locks. An admin has no waiter membership.
create function qr_service.floor_operator(venue_id uuid) returns uuid
language plpgsql set search_path = '' as $$
declare
  member uuid;
begin
  if venue_id = qr_menu_internal.my_menu_id() then return null; end if;
  select id into member from qr_service.staff
  where venue = venue_id and account = auth.uid() and shift_since is not null for share;
  if not found then raise insufficient_privilege; end if;
  return member;
end;
$$;

create function qr_service.set_shift(member_id uuid, working boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if working is null then raise invalid_parameter_value; end if;
  update qr_service.staff set shift_since = case when working then coalesce(shift_since, now()) end
  where id = member_id and (account = auth.uid() or venue = qr_menu_internal.my_menu_id());
  if not found then raise insufficient_privilege; end if;
end;
$$;

-- Closed visits retain the last assignee's label when a membership is removed.
create function qr_service.end_shift() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    if new.shift_since is not null or old.shift_since is null then return new; end if;
    update qr_service.requests r set status = 'pending', assignee = null
    from qr_service.points p where p.id = r.point and p.venue = old.venue and r.assignee = old.account;
  end if;
  update qr_service.visits set assignee = null, assignee_name = null
  where assignee = old.id and closed_at is null;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;
create trigger end_shift before update of shift_since or delete on qr_service.staff
  for each row execute function qr_service.end_shift();

create function qr_service.open_visit(point_id uuid, guests_count integer) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  p qr_service.points;
  member uuid;
  visit_id uuid;
  code text;
begin
  select venue into p.venue from qr_service.points where id = point_id;
  if not found then raise no_data_found; end if;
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

create function qr_service.assign_visit(visit_id uuid, member_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v uuid;
  member_name text;
begin
  select venue into strict v from qr_service.visits where id = visit_id;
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

create function qr_service.close_visit(visit_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v uuid;
  point_id uuid;
begin
  select venue, point into strict v, point_id from qr_service.visits where id = visit_id;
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

-- The browser keeps the high-entropy key. No PIN, account ID, or key appears
-- in the QR, the public point response or the Realtime publication.
create function qr_service.join_visit(point_id uuid, access_pin text, guest_key text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  active qr_service.visits;
  digest bytea;
  attempted_at timestamptz;
begin
  if guest_key is null or guest_key !~* '^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$' then
    raise invalid_parameter_value;
  end if;
  select * into active from qr_service.visits where point = point_id and closed_at is null for update;
  if not found then raise insufficient_privilege; end if;
  attempted_at := clock_timestamp();
  if active.first_failure is null or active.first_failure <= attempted_at - interval '1 minute' then
    active.first_failure := attempted_at;
    active.failed_attempts := 0;
  end if;
  if active.failed_attempts >= 6 then return null; end if;
  if access_pin is distinct from active.pin then
    -- An exception would roll back the attempt counter. NULL grants no access.
    update qr_service.visits set first_failure = active.first_failure,
      failed_attempts = active.failed_attempts + 1 where id = active.id;
    return null;
  end if;

  digest := sha256(convert_to(guest_key, 'UTF8'));
  insert into qr_service.guests (visit, account, key_hash)
  values (active.id, auth.uid(), digest) on conflict (key_hash) do nothing;
  if not found and not exists (
    select from qr_service.guests g where g.key_hash = digest and g.visit = active.id
      and g.account is not distinct from auth.uid()
  ) then raise insufficient_privilege; end if;
  return active.id;
end;
$$;

create function qr_service.active_guest(guest_key text) returns qr_service.guests
language plpgsql stable set search_path = '' as $$
declare
  member qr_service.guests;
begin
  select g.* into member from qr_service.guests g join qr_service.visits v on v.id = g.visit
  where g.key_hash = sha256(convert_to(guest_key, 'UTF8')) and v.closed_at is null
    and (g.account is null or g.account = auth.uid());
  if not found then raise insufficient_privilege; end if;
  return member;
end;
$$;
create function qr_service.guest_visit(guest_key text) returns uuid
language sql stable set search_path = '' as $$ select (qr_service.active_guest($1)).visit $$;
create function qr_service.guest_id(guest_key text) returns uuid
language sql stable set search_path = '' as $$ select (qr_service.active_guest($1)).id $$;

create function public.configure_point(
  venue_slug text, point_label text, zone_name text, point_kind text,
  seat_count integer, sort_index integer, point_id uuid default null
) returns uuid language sql set search_path = ''
as $$ select qr_service.configure_point($1, $2, $3, $4, $5, $6, $7) $$;
create function public.set_shift(member_id uuid, working boolean) returns void
language sql set search_path = '' as $$ select qr_service.set_shift($1, $2) $$;
create function public.open_visit(point_id uuid, guests_count integer) returns uuid
language sql set search_path = '' as $$ select qr_service.open_visit($1, $2) $$;
create function public.close_visit(visit_id uuid) returns void
language sql set search_path = '' as $$ select qr_service.close_visit($1) $$;
create function public.assign_visit(visit_id uuid, member_id uuid default null) returns void
language sql set search_path = '' as $$ select qr_service.assign_visit($1, $2) $$;
create function public.join_visit(point_id uuid, access_pin text, guest_key text) returns uuid
language sql set search_path = '' as $$ select qr_service.join_visit($1, $2, $3) $$;

revoke execute on function qr_service.require_venue, qr_service.touch, qr_service.notify_board,
  qr_service.floor_operator, qr_service.end_shift, qr_service.active_guest,
  qr_service.guest_visit, qr_service.guest_id, qr_service.can_read_pulse,
  qr_service.configure_point, qr_service.set_shift, qr_service.open_visit,
  qr_service.assign_visit, qr_service.close_visit, qr_service.join_visit,
  public.configure_point, public.set_shift, public.open_visit, public.assign_visit,
  public.close_visit, public.join_visit from public, anon, authenticated, service_role;
grant execute on function qr_service.can_read_pulse, qr_service.configure_point, qr_service.set_shift,
  qr_service.open_visit, qr_service.assign_visit, qr_service.close_visit,
  public.configure_point, public.set_shift, public.open_visit, public.assign_visit,
  public.close_visit to authenticated;
grant execute on function qr_service.join_visit, public.join_visit to anon, authenticated;

notify pgrst, 'reload schema';
