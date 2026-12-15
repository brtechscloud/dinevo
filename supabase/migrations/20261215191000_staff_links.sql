-- Managers can revoke individual invitations without retrieving the token.
alter table qr_service.invites add column id uuid not null default gen_random_uuid() unique;
create index invites_by_venue on qr_service.invites (venue, expires);

create function qr_service.issue_staff_link(venue_slug text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  venue_id uuid := qr_service.require_venue(venue_slug, true);
  code text := replace(gen_random_uuid()::text, '-', '');
  link qr_service.invites;
begin
  delete from qr_service.invites where venue = venue_id and expires <= now();
  insert into qr_service.invites (venue, digest)
  values (venue_id, sha256(convert_to(code, 'UTF8'))) returning * into link;
  perform qr_service.touch(venue_id);
  return jsonb_build_object('id', link.id, 'code', code, 'expires', link.expires);
end;
$$;

-- Existing code-based clients and links both use the same atomic join_staff
-- exchange. A failed membership insert rolls the consumed invitation back.
create or replace function qr_service.invite(venue_slug text) returns text
language sql security invoker set search_path = '' as $$
  select qr_service.issue_staff_link($1)->>'code'
$$;

create function qr_service.staff_invites(venue_slug text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  venue_id uuid := qr_service.require_venue(venue_slug, true);
begin
  return jsonb_build_object(
    'name', (select name from public.menus where id = venue_id),
    'links', coalesce((
      select jsonb_agg(jsonb_build_object('id', id, 'expires', expires) order by expires desc)
      from qr_service.invites where venue = venue_id and expires > now()
    ), '[]'::jsonb)
  );
end;
$$;

create function qr_service.preview_staff_invite(invite_code text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('name', m.name, 'expires', i.expires)
  from qr_service.invites i join public.menus m on m.id = i.venue
  where i.digest = sha256(convert_to(lower(btrim($1)), 'UTF8')) and i.expires > now()
$$;

create function qr_service.revoke_staff_invite(venue_slug text, invite_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  venue_id uuid := qr_service.require_venue(venue_slug, true);
begin
  delete from qr_service.invites where id = invite_id and venue = venue_id;
  if not found then raise no_data_found; end if;
  perform qr_service.touch(venue_id);
end;
$$;

create function public.create_staff_link(venue_slug text) returns jsonb
language sql security invoker set search_path = '' as $$ select qr_service.issue_staff_link($1) $$;
create function public.staff_invites(venue_slug text) returns jsonb
language sql stable security invoker set search_path = '' as $$ select qr_service.staff_invites($1) $$;
create function public.preview_staff_invite(invite_code text) returns jsonb
language sql stable security invoker set search_path = '' as $$ select qr_service.preview_staff_invite($1) $$;
create function public.revoke_staff_invite(venue_slug text, invite_id uuid) returns void
language sql security invoker set search_path = '' as $$ select qr_service.revoke_staff_invite($1,$2) $$;

revoke execute on function qr_service.issue_staff_link, qr_service.invite, qr_service.staff_invites,
  qr_service.preview_staff_invite, qr_service.revoke_staff_invite, public.create_staff_link,
  public.staff_invites, public.preview_staff_invite, public.revoke_staff_invite
  from public, anon, authenticated, service_role;
grant execute on function qr_service.issue_staff_link, qr_service.invite, qr_service.staff_invites,
  qr_service.revoke_staff_invite, public.create_staff_link, public.staff_invites, public.revoke_staff_invite
  to authenticated;
grant execute on function qr_service.preview_staff_invite, public.preview_staff_invite to anon, authenticated;

notify pgrst, 'reload schema';
