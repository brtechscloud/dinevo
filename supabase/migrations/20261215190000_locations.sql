-- Each owner has an organization. Existing menu IDs remain the location IDs.
create table qr_service.organizations (
  owner_id uuid primary key references auth.users on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 80),
  revision uuid not null default gen_random_uuid()
);
alter table qr_service.organizations enable row level security;
revoke all on qr_service.organizations from public, anon, authenticated, service_role;
insert into qr_service.organizations (owner_id, name)
  select owner_id, name from public.menus where owner_id is not null;

alter table public.menus
  drop constraint menus_owner_id_key,
  add constraint menus_organization_fk foreign key (owner_id)
    references qr_service.organizations on delete cascade,
  add column address text not null default '' check (length(address) <= 180),
  add column staff_home text not null default 'sala'
    check (staff_home in ('sala','rezervari','cereri','comenzi','bucatarie','note','echipa')),
  add column creation_key uuid,
  add unique (owner_id, creation_key),
  add unique (revision);
create unique index primary_venue on public.menus (owner_id) where creation_key is null;

-- Legacy onboarding returns only the initial location. Never use it to authorize writes.
create or replace function qr_menu_internal.my_menu_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select id from public.menus where owner_id = auth.uid() and creation_key is null;
$$;

create function qr_menu_internal.owns_venue(venue_id uuid) returns boolean
language sql stable set search_path = '' as $$
  select exists (select from public.menus where id = $1 and owner_id = auth.uid());
$$;

create or replace function qr_menu_internal.create_menu(venue_name text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  caller uuid := auth.uid();
  new_id uuid;
  menu_slug text;
  demo_id uuid;
begin
  if caller is null then raise insufficient_privilege; end if;
  if venue_name is null or length(btrim(venue_name)) not between 1 and 80 then
    raise invalid_parameter_value;
  end if;
  insert into qr_service.organizations (owner_id, name)
    values (caller, btrim(venue_name)) on conflict do nothing;
  insert into public.menus (owner_id, slug, name)
    values (caller, replace(gen_random_uuid()::text, '-', ''), btrim(venue_name))
    on conflict (owner_id) where creation_key is null do nothing
    returning id, slug into new_id, menu_slug;
  if not found then
    select slug into strict menu_slug from public.menus where owner_id = caller and creation_key is null;
    return menu_slug;
  end if;

  select id into strict demo_id from public.menus where slug = 'miez';
  insert into public.categories (menu_id, name, position)
  select new_id, name, position from public.categories where menu_id = demo_id;
  insert into public.products (menu_id, position, category_id, category, name, description,
                               portion, price_bani, available, sample_image, image_url)
  select new_id, p.position, c.id, c.name, p.name, p.description, p.portion,
         p.price_bani, p.available, p.sample_image, p.image_url
  from public.products p join public.categories c on c.menu_id = new_id and c.name = p.category
  where p.menu_id = demo_id;
  return menu_slug;
end;
$$;

-- An opaque, unique revision identifies the exact reviewed catalog across tabs.
-- The old helpers run in this transaction only, after claim_revision and a fresh owner check.
create or replace function qr_menu_internal.claim_revision(expected uuid) returns void
language plpgsql set search_path = '' as $$
declare
  claimed uuid;
begin
  update public.menus set revision = gen_random_uuid()
    where revision = expected and owner_id = auth.uid() returning id into claimed;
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
  if not qr_menu_internal.owns_venue(claimed) then raise insufficient_privilege; end if;
  return claimed;
end;
$$;

create or replace function qr_service.venues() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'slug', m.slug, 'name', m.name, 'address', m.address, 'home', m.staff_home,
    'organization', o.name, 'revision', m.revision,
    'organization_revision', case when m.owner_id = auth.uid() then o.revision end,
    'role', case when m.owner_id = auth.uid() then 'admin' else 'waiter' end
  ) order by m.creation_key is not null, m.name, m.slug), '[]')
  from public.menus m join qr_service.organizations o using (owner_id)
  where m.owner_id = auth.uid() or exists (
    select from qr_service.staff s where s.venue = m.id and s.account = auth.uid()
  );
$$;

create function qr_service.save_location(
  label text, street text, home text, request_key uuid, target_slug text, expected uuid
) returns text language plpgsql security definer set search_path = '' as $$
declare
  caller uuid := auth.uid();
  result text;
begin
  if not exists (select from qr_service.organizations where owner_id = caller) then
    raise insufficient_privilege;
  end if;
  if label is null or length(btrim(label)) not between 1 and 80 or street is null or home is null
    or length(btrim(street)) > 180 then raise invalid_parameter_value; end if;
  if target_slug is null then
    if request_key is null or expected is not null then raise invalid_parameter_value; end if;
    insert into public.menus(owner_id, slug, name, address, staff_home, creation_key)
      values (caller, replace(gen_random_uuid()::text, '-', ''), btrim(label), btrim(street), home, request_key)
      on conflict (owner_id, creation_key) do nothing returning slug into result;
    if not found then
      select slug into strict result from public.menus where owner_id = caller and creation_key = request_key;
    end if;
  else
    update public.menus set name = btrim(label), address = btrim(street), staff_home = home, revision = gen_random_uuid()
      where owner_id = caller and slug = target_slug and revision = expected returning slug into result;
    if not found then raise serialization_failure; end if;
  end if;
  return result;
end;
$$;

create function qr_service.rename_organization(label text, expected uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if label is null or length(btrim(label)) not between 1 and 80 then raise invalid_parameter_value; end if;
  update qr_service.organizations set name = btrim(label), revision = gen_random_uuid()
    where owner_id = auth.uid() and revision = expected;
  if not found then raise serialization_failure; end if;
end;
$$;

create function public.save_location(
  venue_name text, address text, staff_home text, request_id uuid,
  venue_slug text default null, expected_revision uuid default null
) returns text language sql security invoker set search_path = '' as $$
  select qr_service.save_location($1,$2,$3,$4,$5,$6)
$$;
create function public.rename_organization(organization_name text, expected_revision uuid)
returns void language sql security invoker set search_path = '' as $$
  select qr_service.rename_organization($1,$2)
$$;
revoke execute on function qr_menu_internal.owns_venue, qr_service.save_location,
  qr_service.rename_organization, public.save_location, public.rename_organization
  from public, anon, authenticated, service_role;
grant execute on function qr_service.save_location, qr_service.rename_organization,
  public.save_location, public.rename_organization to authenticated;

-- Existing service procedures must check the actual resource owner.
create or replace function qr_service.board(venue_slug text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v uuid := qr_service.require_venue(venue_slug);
begin
  return jsonb_build_object(
    'menu_id', v,
    'role', case when qr_menu_internal.owns_venue(v) then 'admin' else 'waiter' end,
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

create or replace function qr_service.remove_point(point_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform from qr_service.points where id = point_id and qr_menu_internal.owns_venue(venue) for update;
  if not found then raise insufficient_privilege; end if;
  if exists (select from qr_service.requests where point = point_id and status <> 'done')
    or exists (select from qr_service.visits where point = point_id and closed_at is null) then
    raise foreign_key_violation;
  end if;
  delete from qr_service.points where id = point_id;
end;
$$;

create or replace function qr_service.floor_operator(venue_id uuid) returns uuid
language plpgsql set search_path = '' as $$
declare
  member uuid;
begin
  if qr_menu_internal.owns_venue(venue_id) then return null; end if;
  select id into member from qr_service.staff
  where venue = venue_id and account = auth.uid() and shift_since is not null for share;
  if not found then raise insufficient_privilege; end if;
  return member;
end;
$$;

create or replace function qr_service.set_shift(member_id uuid, working boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if working is null then raise invalid_parameter_value; end if;
  update qr_service.staff set shift_since = case when working then coalesce(shift_since, now()) end
  where id = member_id and (account = auth.uid() or qr_menu_internal.owns_venue(venue));
  if not found then raise insufficient_privilege; end if;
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
  where p.id = pid and qr_menu_internal.owns_venue(p.menu_id) for update;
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

notify pgrst, 'reload schema';
