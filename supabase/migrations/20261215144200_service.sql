-- Keep this schema outside PostgREST. Only the RPCs below grant access.
create schema qr_service;
revoke all on schema qr_service from public, anon, authenticated, service_role;
grant usage on schema qr_service to anon, authenticated;

create table qr_service.points (
  id uuid primary key default gen_random_uuid(),
  venue uuid not null references public.menus on delete cascade,
  label text not null
);
create unique index point_labels on qr_service.points (venue, lower(label));

create table qr_service.staff (
  id uuid primary key default gen_random_uuid(),
  venue uuid not null references public.menus on delete cascade,
  account uuid not null references auth.users on delete cascade,
  name text not null,
  unique (account, venue)
);

create table qr_service.invites (
  digest bytea primary key,
  venue uuid not null references public.menus on delete cascade,
  expires timestamptz not null default now() + interval '15 minutes'
);

create table qr_service.requests (
  id uuid primary key default gen_random_uuid(),
  point uuid not null references qr_service.points on delete cascade,
  created_at timestamptz not null default now(),
  customer uuid references auth.users on delete set null,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'done')),
  assignee uuid,
  check ((status = 'accepted') = (assignee is not null))
);
create unique index active_request on qr_service.requests (point) where status <> 'done';

alter table qr_service.points enable row level security;
alter table qr_service.staff enable row level security;
alter table qr_service.invites enable row level security;
alter table qr_service.requests enable row level security;
revoke all on all tables in schema qr_service from public, anon, authenticated, service_role;

-- Membership deletion, including account removal, puts open work back in the queue.
create function qr_service.release_work() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update qr_service.requests r set status = 'pending', assignee = null
  from qr_service.points p
  where p.id = r.point and p.venue = old.venue and r.assignee = old.account;
  return old;
end;
$$;
create trigger release_work after delete on qr_service.staff
for each row execute function qr_service.release_work();

create function qr_service.venues() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'slug', m.slug, 'name', m.name, 'role', case when m.owner_id = auth.uid() then 'admin' else 'waiter' end
  ) order by m.name, m.slug), '[]')
  from public.menus m
  where m.owner_id = auth.uid() or exists (
    select from qr_service.staff s where s.venue = m.id and s.account = auth.uid()
  );
$$;

create function qr_service.board(venue_slug text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v uuid;
  admin boolean;
begin
  select m.id, m.owner_id = auth.uid() into v, admin from public.menus m
  where m.slug = venue_slug and (m.owner_id = auth.uid() or exists (
    select from qr_service.staff s where s.venue = m.id and s.account = auth.uid()
  ));
  if not found then raise insufficient_privilege; end if;
  return jsonb_build_object(
    'role', case when admin then 'admin' else 'waiter' end,
    'points', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'label', label) order by label)
                        from qr_service.points where admin and venue = v), '[]'),
    'staff', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'name', name) order by name)
                       from qr_service.staff where admin and venue = v), '[]'),
    'requests', coalesce((select jsonb_agg(jsonb_build_object(
      'id', r.id, 'label', p.label, 'status', r.status, 'created_at', r.created_at,
      'mine', coalesce(r.assignee = auth.uid(), false)
    ) order by r.created_at)
    from qr_service.requests r join qr_service.points p on p.id = r.point
    where p.venue = v and r.status <> 'done'), '[]')
  );
end;
$$;

create function qr_service.add_point(venue_slug text, point_label text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  result uuid;
begin
  if point_label is null or point_label !~ '[^[:space:]]' or length(btrim(point_label)) > 60 then
    raise invalid_parameter_value;
  end if;
  insert into qr_service.points(venue, label)
  select id, btrim(point_label) from public.menus where slug = venue_slug and owner_id = auth.uid()
  returning id into result;
  if not found then raise insufficient_privilege; end if;
  return result;
end;
$$;

create function qr_service.remove_point(point_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform from qr_service.points p join public.menus m on m.id = p.venue
  where p.id = point_id and m.owner_id = auth.uid() for update of p;
  if not found then raise insufficient_privilege; end if;
  if exists (select from qr_service.requests where point = point_id and status <> 'done') then
    raise foreign_key_violation;
  end if;
  delete from qr_service.points where id = point_id;
end;
$$;

create function qr_service.invite(venue_slug text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  code text := replace(gen_random_uuid()::text, '-', '');
begin
  delete from qr_service.invites where expires <= now() and venue = qr_menu_internal.my_menu_id();
  insert into qr_service.invites (venue, digest)
  select id, sha256(convert_to(code, 'UTF8')) from public.menus
  where slug = venue_slug and owner_id = auth.uid();
  if not found then raise insufficient_privilege; end if;
  return code;
end;
$$;

create function qr_service.enroll(invite_code text, staff_name text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v uuid;
  result text;
begin
  if staff_name is null or staff_name !~ '[^[:space:]]' or length(btrim(staff_name)) > 60 then
    raise invalid_parameter_value;
  end if;
  delete from qr_service.invites
  where digest = sha256(convert_to(lower(btrim(invite_code)), 'UTF8')) and expires > clock_timestamp()
  returning venue into v;
  if not found then raise invalid_parameter_value; end if;
  select slug into result from public.menus where id = v and owner_id <> auth.uid();
  if not found then raise insufficient_privilege; end if;
  insert into qr_service.staff (venue, account, name) values (v, auth.uid(), btrim(staff_name))
    on conflict do nothing;
  if not found then raise unique_violation; end if;
  return result;
end;
$$;

create function qr_service.revoke_staff(member_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from qr_service.staff s using public.menus m
  where s.id = member_id and s.venue = m.id and m.owner_id = auth.uid();
  if not found then raise insufficient_privilege; end if;
end;
$$;

create function qr_service.point(venue_slug text, point_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  result jsonb;
begin
  select jsonb_build_object('label', p.label) into strict result
  from qr_service.points p join public.menus m on p.venue = m.id
  where p.id = point_id and m.slug = venue_slug;
  return result;
end;
$$;

create function qr_service.request(venue_slug text, point_id uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  result uuid;
begin
  -- The point row serializes simultaneous taps and removal of the QR.
  perform from qr_service.points p join public.menus m on p.venue = m.id
  where p.id = point_id and m.slug = venue_slug for update of p;
  if not found then raise no_data_found; end if;
  select id into result from qr_service.requests where point = point_id and status <> 'done';
  if not found then
    insert into qr_service.requests (point, customer) values (point_id, auth.uid()) returning id into result;
  end if;
  return result;
end;
$$;

create function qr_service.status(point_id uuid, request_id uuid) returns text
language plpgsql stable security definer set search_path = '' as $$
declare
  result text;
begin
  select status into strict result from qr_service.requests where point = point_id and id = request_id;
  return result;
end;
$$;

create function qr_service.advance(request_id uuid, next_status text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v uuid;
  admin boolean;
begin
  select m.id, m.owner_id = auth.uid() into v, admin from qr_service.requests r
  join qr_service.points p on p.id = r.point join public.menus m on m.id = p.venue
  where r.id = request_id;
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

create function public.service_venues() returns jsonb
language sql stable set search_path = '' as $$ select qr_service.venues() $$;
create function public.service_board(venue_slug text) returns jsonb
language sql stable set search_path = '' as $$ select qr_service.board($1) $$;
create function public.add_service_point(venue_slug text, point_label text) returns uuid
language sql set search_path = '' as $$ select qr_service.add_point($1, $2) $$;
create function public.remove_service_point(point_id uuid) returns void
language sql set search_path = '' as $$ select qr_service.remove_point($1) $$;
create function public.create_staff_invite(venue_slug text) returns text
language sql set search_path = '' as $$ select qr_service.invite($1) $$;
create function public.join_staff(invite_code text, staff_name text) returns text
language sql set search_path = '' as $$ select qr_service.enroll($1, $2) $$;
create function public.remove_staff(member_id uuid) returns void
language sql set search_path = '' as $$ select qr_service.revoke_staff($1) $$;
create function public.service_point(venue_slug text, point_id uuid) returns jsonb
language sql stable set search_path = '' as $$ select qr_service.point($1, $2) $$;
create function public.request_service(venue_slug text, point_id uuid) returns uuid
language sql set search_path = '' as $$ select qr_service.request($1, $2) $$;
create function public.service_status(point_id uuid, request_id uuid) returns text
language sql stable set search_path = '' as $$ select qr_service.status($1, $2) $$;
create function public.advance_service(request_id uuid, next_status text) returns void
language sql set search_path = '' as $$ select qr_service.advance($1, $2) $$;

revoke execute on all functions in schema qr_service from public, anon, authenticated, service_role;
revoke execute on function public.service_venues, public.service_board, public.add_service_point,
  public.remove_service_point, public.create_staff_invite, public.join_staff, public.remove_staff,
  public.advance_service, public.service_point, public.request_service, public.service_status
  from public, anon, authenticated, service_role;
grant execute on function qr_service.venues, qr_service.board, qr_service.add_point,
  qr_service.remove_point, qr_service.invite, qr_service.enroll, qr_service.revoke_staff,
  qr_service.advance, public.service_venues, public.service_board, public.add_service_point,
  public.remove_service_point, public.create_staff_invite, public.join_staff, public.remove_staff,
  public.advance_service to authenticated;
grant execute on function qr_service.point, qr_service.request, qr_service.status,
  public.service_point, public.request_service, public.service_status to anon, authenticated;
