-- A legal buyer is distinct from the organization and from each stock location.
create table qr_service.fiscal_companies (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references qr_service.organizations(owner_id) on delete cascade,
  cif text not null check (cif ~ '^[1-9][0-9]{1,9}$'),
  name text not null check (length(name) between 1 and 100),
  revision uuid not null default gen_random_uuid(),
  unique (owner_id, cif)
);
create table qr_service.company_venues (
  venue uuid primary key references public.menus on delete cascade,
  company uuid not null references qr_service.fiscal_companies on delete cascade
);
create index company_venues_by_company on qr_service.company_venues(company);

alter table qr_service.fiscal_companies enable row level security;
alter table qr_service.company_venues enable row level security;
revoke all on qr_service.fiscal_companies, qr_service.company_venues from public, anon, authenticated, service_role;

create function qr_service.fiscal_companies()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'cif', f.cif, 'name', f.name, 'revision', f.revision,
    'locations', coalesce((
      select jsonb_agg(m.slug order by m.name, m.slug)
      from qr_service.company_venues cv join public.menus m on m.id = cv.venue
      where cv.company = f.id and m.owner_id = f.owner_id
    ), '[]'::jsonb)
  ) order by f.name, f.cif), '[]'::jsonb)
  from qr_service.fiscal_companies f where f.owner_id = auth.uid()
$$;

create function qr_service.save_fiscal_company(
  company_name text, buyer_cif text, venue_slugs text[], expected_revision uuid
) returns void language plpgsql security definer set search_path = '' as $$
declare
  caller uuid := auth.uid();
  firm qr_service.fiscal_companies;
  targets uuid[];
  affected uuid[];
  location_id uuid;
begin
  if caller is null then raise insufficient_privilege; end if;
  if coalesce(length(btrim(company_name)), 0) not between 1 and 100
    or coalesce(buyer_cif, '') !~ '^[1-9][0-9]{1,9}$'
    or coalesce(array_ndims(venue_slugs), 0) <> 1
  then raise invalid_parameter_value; end if;

  if expected_revision is null then
    if not exists (select from qr_service.organizations where owner_id = caller) then raise insufficient_privilege; end if;
    insert into qr_service.fiscal_companies(owner_id, cif, name)
    values (caller, buyer_cif, btrim(company_name)) returning * into firm;
  else
    select * into firm from qr_service.fiscal_companies
    where owner_id = caller and cif = buyer_cif for update;
    if not found or firm.revision <> expected_revision then raise serialization_failure; end if;
    update qr_service.fiscal_companies set name = btrim(company_name), revision = gen_random_uuid()
    where id = firm.id;
  end if;

  -- Lock both new and old locations, including locations with no current link.
  -- Direct receipt of an unassigned venue's invoice uses the same lock.
  select array_agg(v.id) filter (where v.selected), array_agg(v.id) into targets, affected
  from (
    select m.id, m.slug = any(venue_slugs) as selected from public.menus m
    where m.owner_id = caller and (m.slug = any(venue_slugs) or exists (
      select from qr_service.company_venues cv where cv.company = firm.id and cv.venue = m.id
    )) order by m.id for update
  ) v;
  if cardinality(targets) is distinct from cardinality(venue_slugs) then raise insufficient_privilege; end if;
  if exists (select from qr_service.company_venues where venue = any(targets) and company <> firm.id)
  then raise sqlstate 'PT409' using message = 'Locația aparține deja altei firme.'; end if;

  delete from qr_service.company_venues where company = firm.id and not (venue = any(targets));
  insert into qr_service.company_venues(venue, company)
  select t, firm.id from unnest(targets) t on conflict (venue) do nothing;
  foreach location_id in array affected loop perform qr_service.touch(location_id); end loop;
end;
$$;

create function public.fiscal_companies()
returns jsonb language sql stable security invoker set search_path = '' as $$
  select qr_service.fiscal_companies()
$$;
create function public.save_fiscal_company(
  company_name text, buyer_cif text, venue_slugs text[], expected_revision uuid default null
) returns void language sql security invoker set search_path = '' as $$
  select qr_service.save_fiscal_company($1,$2,$3,$4)
$$;

-- Retire the direct-to-stock SPV path. Keep historical links for duplicate detection.
drop function public.receive_spv_invoice;
drop function qr_service.receive_spv_invoice;

-- The local connector uses the current session, even during the access token's
-- residual lifetime after sign-out. It may read only the assigned company's inbox.
create function qr_service.spv_context(venue_slug text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v uuid := qr_service.require_venue(venue_slug, true);
begin
  if not exists (
    select from auth.sessions s where s.id = (auth.jwt()->>'session_id')::uuid and s.user_id = auth.uid()
    and (s.not_after is null or s.not_after > now())
  ) then raise insufficient_privilege; end if;
  return (
    select jsonb_build_object('name', m.name, 'company', f.name, 'cif', f.cif)
    from public.menus m left join qr_service.company_venues cv on cv.venue = m.id
    left join qr_service.fiscal_companies f on f.id = cv.company and f.owner_id = m.owner_id
    where m.id = v
  );
end;
$$;
create function public.spv_context(venue_slug text)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select qr_service.spv_context($1)
$$;

-- Authenticate production download metadata only. The administrator reviews
-- the stock lines separately. Neither the XML nor any ANAF token goes here.
create extension if not exists pgcrypto with schema extensions;
create table qr_service.spv_local_key (
  singleton boolean primary key default true check (singleton),
  secret text not null default encode(extensions.gen_random_bytes(32), 'hex')
);
alter table qr_service.spv_local_key enable row level security;
revoke all on qr_service.spv_local_key from public, anon, authenticated, service_role;
insert into qr_service.spv_local_key default values;

create function qr_service.verify_spv_download(venue_slug text, buyer_cif text, message_id text, proof text)
returns void language plpgsql stable set search_path = '' as $$
declare
  context_cif text := qr_service.spv_context(venue_slug)->>'cif';
  digest text;
begin
  if context_cif is null or context_cif is distinct from buyer_cif or coalesce(proof, '') !~ '^[0-9a-f]{64}$'
  then raise insufficient_privilege; end if;
  select encode(extensions.hmac((auth.jwt()->>'session_id') || ':' || buyer_cif || ':' || message_id,
    k.secret, 'sha256'), 'hex') into digest from qr_service.spv_local_key k;
  if digest is distinct from proof then raise insufficient_privilege; end if;
  if exists (select from qr_service.spv_receipts r where r.owner_id = auth.uid()
    and r.buyer_cif = $2 and r.message_id = $3 and r.environment = 'prod')
  then raise unique_violation; end if;
end;
$$;

revoke execute on function qr_service.verify_spv_download, qr_service.fiscal_companies(),
  qr_service.save_fiscal_company, public.fiscal_companies, public.save_fiscal_company,
  qr_service.spv_context, public.spv_context from public, anon, authenticated, service_role;
grant execute on function qr_service.fiscal_companies(), qr_service.save_fiscal_company,
  public.fiscal_companies, public.save_fiscal_company, qr_service.spv_context, public.spv_context to authenticated;

notify pgrst, 'reload schema';
