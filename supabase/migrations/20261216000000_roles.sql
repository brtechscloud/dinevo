-- Venue permissions are resolved from the authenticated account on every call.
alter table qr_service.staff add column staff_role text not null default 'ospatar'
  check (staff_role in ('administrator','manager','gestionar','bucatar','barman','ospatar','receptioner')),
  add column custom_permissions text[];
alter table qr_service.invites add column staff_role text not null default 'ospatar'
  check (staff_role in ('administrator','manager','gestionar','bucatar','barman','ospatar','receptioner'));

create function qr_service.permission_keys() returns text[]
language sql immutable set search_path = '' as $$
  select array['service','reservations','kitchen','bar','billing','catalog','layout','team',
    'stock','receive','transfer','supply','costs','finance','reports','integrations','customers']::text[]
$$;

create function qr_service.default_permissions(staff_role text) returns text[]
language sql immutable set search_path = '' as $$
  select case $1
    when 'administrator' then qr_service.permission_keys()
    when 'manager' then array['service','reservations','kitchen','bar','billing','catalog','layout','team',
      'stock','receive','transfer','supply','costs','finance','reports','integrations','customers']
    when 'gestionar' then array['stock','receive','transfer','supply','costs']
    when 'bucatar' then array['kitchen']
    when 'barman' then array['bar']
    when 'ospatar' then array['service','reservations','billing','kitchen','bar']
    when 'receptioner' then array['service','reservations','billing','customers']
    else array[]::text[] end
$$;

create table qr_service.role_permissions (
  venue uuid not null references public.menus on delete cascade,
  staff_role text not null check (staff_role in
    ('administrator','manager','gestionar','bucatar','barman','ospatar','receptioner')),
  permissions text[] not null,
  primary key (venue, staff_role)
);
alter table qr_service.role_permissions enable row level security;
revoke all on qr_service.role_permissions from public, anon, authenticated, service_role;

create function qr_service.role_permissions(venue_id uuid, staff_role text) returns text[]
language sql stable set search_path = '' as $$
  select coalesce((select p.permissions from qr_service.role_permissions p
    where p.venue = $1 and p.staff_role = $2), qr_service.default_permissions($2))
$$;
create function qr_service.venue_permissions(venue_id uuid) returns text[]
language sql stable security definer set search_path = '' as $$
  select case when qr_menu_internal.owns_venue($1) then qr_service.permission_keys()
    else coalesce((select coalesce(s.custom_permissions, qr_service.role_permissions(s.venue, s.staff_role))
      from qr_service.staff s where s.venue = $1 and s.account = auth.uid()), array[]::text[]) end
$$;
create function qr_service.can_venue(venue_id uuid, capability text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce($2 = any(qr_service.venue_permissions($1)), false)
$$;
create function qr_service.require_capability(venue_slug text, capability text) returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare v uuid;
begin
  select m.id into v from public.menus m where m.slug = $1;
  if not found or not qr_service.can_venue(v, $2) then raise insufficient_privilege; end if;
  return v;
end;
$$;
create function qr_service.staff_role_at(venue_id uuid) returns text
language sql stable security definer set search_path = '' as $$
  select case when qr_menu_internal.owns_venue($1) then 'owner' else
    (select s.staff_role from qr_service.staff s where s.venue = $1 and s.account = auth.uid()) end
$$;

-- An administrator may manage non-administrators within their own permissions.
-- Only the owner may create or change administrators or role templates.
create function qr_service.check_staff_change(venue_id uuid, old_role text, new_role text, new_permissions text[])
returns void language plpgsql stable security definer set search_path = '' as $$
declare
  allowed text[] := qr_service.venue_permissions($1);
  effective text[] := coalesce($4, qr_service.role_permissions($1, $3));
begin
  if $3 is null or $3 not in ('administrator','manager','gestionar','bucatar','barman','ospatar','receptioner')
    or array_position(effective, null) is not null or not effective <@ qr_service.permission_keys()
    or cardinality(effective) <> (select count(distinct k) from unnest(effective) k) then
    raise invalid_parameter_value;
  end if;
  if qr_menu_internal.owns_venue($1) then return; end if;
  if not qr_service.can_venue($1, 'team') or $2 = 'administrator' or $3 = 'administrator'
    or not effective <@ allowed
    or ($2 is not null and not qr_service.role_permissions($1, $2) <@ allowed) then
    raise insufficient_privilege;
  end if;
end;
$$;

create function qr_service.team_access(venue_slug text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v uuid := qr_service.require_capability($1, 'team');
begin
  return jsonb_build_object(
    'permissions', qr_service.permission_keys(),
    'members', coalesce((select jsonb_agg(jsonb_build_object(
      'id', s.id, 'name', s.name, 'role', s.staff_role, 'shift_since', s.shift_since,
      'custom_permissions', s.custom_permissions,
      'permissions', coalesce(s.custom_permissions, qr_service.role_permissions(v, s.staff_role))
    ) order by s.name) from qr_service.staff s where s.venue = v), '[]'::jsonb),
    'roles', (select jsonb_agg(jsonb_build_object('role', r.role,
      'permissions', qr_service.role_permissions(v, r.role)) order by r.ordinality)
      from unnest(array['administrator','manager','gestionar','bucatar','barman','ospatar','receptioner'])
        with ordinality r(role, ordinality))
  );
end;
$$;

create function qr_service.set_staff_access(venue_slug text, member_id uuid, staff_role text, permissions text[])
returns void language plpgsql security definer set search_path = '' as $$
declare v uuid := qr_service.require_capability($1, 'team'); old qr_service.staff;
begin
  select * into old from qr_service.staff s where s.id = $2 and s.venue = v for update;
  if not found then raise insufficient_privilege; end if;
  perform qr_service.check_staff_change(v, old.staff_role, $3, $4);
  if not qr_menu_internal.owns_venue(v) and not
    coalesce(old.custom_permissions, qr_service.role_permissions(v, old.staff_role)) <@ qr_service.venue_permissions(v)
    then raise insufficient_privilege; end if;
  update qr_service.staff s set staff_role = $3, custom_permissions = $4 where s.id = $2;
end;
$$;

create function qr_service.set_role_permissions(venue_slug text, staff_role text, permissions text[])
returns void language plpgsql security definer set search_path = '' as $$
declare v uuid := qr_service.require_venue($1, true);
begin
  if $3 is null then raise invalid_parameter_value; end if;
  perform qr_service.check_staff_change(v, null, $2, $3);
  insert into qr_service.role_permissions(venue, staff_role, permissions) values (v, $2, $3)
    on conflict on constraint role_permissions_pkey do update set permissions = excluded.permissions;
  perform qr_service.touch(v);
end;
$$;

create function qr_service.create_role_staff_link(venue_slug text, staff_role text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v uuid := qr_service.require_capability($1, 'team');
  code text := replace(gen_random_uuid()::text, '-', '');
  link qr_service.invites;
begin
  perform qr_service.check_staff_change(v, null, $2, null);
  delete from qr_service.invites where venue = v and expires <= now();
  insert into qr_service.invites(venue, digest, staff_role)
    values (v, sha256(convert_to(code, 'UTF8')), $2) returning * into link;
  perform qr_service.touch(v);
  return jsonb_build_object('id', link.id, 'code', code, 'expires', link.expires);
end;
$$;

create or replace function qr_service.issue_staff_link(venue_slug text) returns jsonb
language sql security definer set search_path = '' as $$
  select qr_service.create_role_staff_link($1, 'ospatar')
$$;
create or replace function qr_service.enroll(invite_code text, staff_name text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  link qr_service.invites;
  result text;
begin
  if auth.uid() is null then raise insufficient_privilege; end if;
  if staff_name is null or staff_name !~ '[^[:space:]]' or length(btrim(staff_name)) > 60 then
    raise invalid_parameter_value;
  end if;
  delete from qr_service.invites
    where digest = sha256(convert_to(lower(btrim(invite_code)), 'UTF8')) and expires > clock_timestamp()
    returning * into link;
  if not found then raise invalid_parameter_value; end if;
  select slug into result from public.menus where id = link.venue and owner_id <> auth.uid();
  if not found then raise insufficient_privilege; end if;
  insert into qr_service.staff(venue, account, name, staff_role)
    values (link.venue, auth.uid(), btrim(staff_name), link.staff_role) on conflict do nothing;
  if not found then raise unique_violation; end if;
  perform qr_service.touch(link.venue);
  return result;
end;
$$;
create or replace function qr_service.preview_staff_invite(invite_code text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('name', m.name, 'expires', i.expires, 'staff_role', i.staff_role)
  from qr_service.invites i join public.menus m on m.id = i.venue
  where i.digest = sha256(convert_to(lower(btrim($1)), 'UTF8')) and i.expires > now()
$$;
create or replace function qr_service.revoke_staff(member_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare s qr_service.staff;
begin
  select * into s from qr_service.staff where id = $1 for update;
  if not found then raise insufficient_privilege; end if;
  if not qr_menu_internal.owns_venue(s.venue) and
    (not qr_service.can_venue(s.venue, 'team') or s.staff_role = 'administrator'
     or not coalesce(s.custom_permissions, qr_service.role_permissions(s.venue, s.staff_role))
       <@ qr_service.venue_permissions(s.venue)) then raise insufficient_privilege; end if;
  delete from qr_service.staff where id = $1;
end;
$$;
create or replace function qr_service.staff_invites(venue_slug text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v uuid := qr_service.require_capability($1, 'team');
begin
  return jsonb_build_object('name', (select name from public.menus where id = v),
    'links', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'expires', expires,
      'staff_role', staff_role) order by expires desc) from qr_service.invites
      where venue = v and expires > now()), '[]'::jsonb));
end;
$$;
create or replace function qr_service.revoke_staff_invite(venue_slug text, invite_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v uuid := qr_service.require_capability($1, 'team'); r text;
begin
  select staff_role into r from qr_service.invites where id = $2 and venue = v for update;
  if not found then raise no_data_found; end if;
  perform qr_service.check_staff_change(v, null, r, null);
  delete from qr_service.invites where id = $2 and venue = v;
  perform qr_service.touch(v);
end;
$$;

create function public.team_access(venue_slug text) returns jsonb
language sql stable security invoker set search_path = '' as $$ select qr_service.team_access($1) $$;
create function public.set_staff_access(venue_slug text, member_id uuid, staff_role text, permissions text[] default null)
returns void language sql security invoker set search_path = '' as $$
  select qr_service.set_staff_access($1,$2,$3,$4)
$$;
create function public.set_role_permissions(venue_slug text, staff_role text, permissions text[])
returns void language sql security invoker set search_path = '' as $$ select qr_service.set_role_permissions($1,$2,$3) $$;
create function public.create_role_staff_link(venue_slug text, staff_role text)
returns jsonb language sql security invoker set search_path = '' as $$ select qr_service.create_role_staff_link($1,$2) $$;

revoke execute on function qr_service.permission_keys, qr_service.default_permissions,
  qr_service.role_permissions, qr_service.venue_permissions, qr_service.can_venue,
  qr_service.require_capability, qr_service.staff_role_at, qr_service.check_staff_change,
  qr_service.team_access, qr_service.set_staff_access, qr_service.set_role_permissions,
  qr_service.create_role_staff_link, public.team_access, public.set_staff_access,
  public.set_role_permissions, public.create_role_staff_link from public, anon, authenticated, service_role;
grant execute on function qr_service.team_access, qr_service.set_staff_access, qr_service.set_role_permissions,
  qr_service.create_role_staff_link, public.team_access, public.set_staff_access,
  public.set_role_permissions, public.create_role_staff_link to authenticated;
notify pgrst, 'reload schema';
