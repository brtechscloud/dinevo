-- Layout revisions are independent of catalog edits and live visit changes.
create table qr_service.layouts (
  venue uuid primary key references public.menus on delete cascade,
  revision integer not null check (revision > 0),
  plan jsonb not null
);
alter table qr_service.layouts enable row level security;
revoke all on qr_service.layouts from public, anon, authenticated, service_role;

create function qr_service.venue_layout(venue_slug text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  venue_id uuid := qr_service.require_venue(venue_slug);
begin
  return coalesce((
    select jsonb_build_object('revision', revision, 'plan', plan)
    from qr_service.layouts where venue = venue_id
  ), '{"revision":0,"plan":{"spaces":[],"levels":[]}}'::jsonb);
end;
$$;

create function qr_service.layout_integer(n jsonb, lo integer, hi integer) returns boolean
language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(n) = 'number'
    then n::numeric between lo and hi and n::numeric = trunc(n::numeric)
    else false end;
$$;

create function qr_service.layout_xy(p jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select qr_service.layout_integer(p->'x', -100000, 100000)
     and qr_service.layout_integer(p->'y', -100000, 100000)
     and p - 'x' - 'y' = '{}'::jsonb;
$$;

-- Check the document shape before touching any shared rows. The editor
-- handles geometric constraints such as intersections and door clearance.
create function qr_service.layout_points(doc jsonb) returns uuid[]
language plpgsql immutable set search_path = '' as $$
declare
  uuid_pattern constant text := '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';
  area jsonb;
  space_ids uuid[] := '{}';
  used_spaces uuid[] := '{}';
  layer jsonb;
  level_ids uuid[] := '{}';
  edge_count integer;
begin
  if doc - array['spaces','levels'] <> '{}'::jsonb
    or jsonb_typeof(doc->'spaces') is distinct from 'array'
    or jsonb_array_length(doc->'spaces') not between 1 and 30
    or jsonb_typeof(doc->'levels') is distinct from 'array'
    or jsonb_array_length(doc->'levels') not between 1 and 30 then
    raise invalid_parameter_value;
  end if;

  for area in select value from jsonb_array_elements(doc->'spaces') loop
    if area - array['id','name','kind'] <> '{}'::jsonb
      or jsonb_typeof(area->'id') is distinct from 'string' or (area->>'id') !~* uuid_pattern
      or jsonb_typeof(area->'name') is distinct from 'string'
      or (area->>'name') !~ '[^[:space:]]' or length(area->>'name') > 48
      or jsonb_typeof(area->'kind') is distinct from 'string'
      or (area->>'kind') not in ('restaurant','lodging','bar','terrace','events','other') then
      raise invalid_parameter_value;
    end if;
    if (area->>'id')::uuid = any(space_ids) then raise invalid_parameter_value; end if;
    space_ids := array_append(space_ids, (area->>'id')::uuid);
  end loop;

  for layer in select value from jsonb_array_elements(doc->'levels') loop
    if layer - array['id','name','spaceId','outline','walls','doors','items'] <> '{}'::jsonb
      or jsonb_typeof(layer->'id') is distinct from 'string' or (layer->>'id') !~* uuid_pattern
      or jsonb_typeof(layer->'spaceId') is distinct from 'string' or (layer->>'spaceId') !~* uuid_pattern
      or jsonb_typeof(layer->'name') is distinct from 'string'
      or (layer->>'name') !~ '[^[:space:]]' or length(layer->>'name') > 48
      or jsonb_typeof(layer->'outline') is distinct from 'array'
      or jsonb_array_length(layer->'outline') not between 3 and 64
      or jsonb_typeof(layer->'walls') is distinct from 'array' or jsonb_array_length(layer->'walls') > 64
      or jsonb_typeof(layer->'doors') is distinct from 'array' or jsonb_array_length(layer->'doors') > 128
      or jsonb_typeof(layer->'items') is distinct from 'array' or jsonb_array_length(layer->'items') > 500 then
      raise invalid_parameter_value;
    end if;
    if (layer->>'id')::uuid = any(level_ids) then raise invalid_parameter_value; end if;
    level_ids := array_append(level_ids, (layer->>'id')::uuid);
    used_spaces := array_append(used_spaces, (layer->>'spaceId')::uuid);
    edge_count := jsonb_array_length(layer->'outline') + jsonb_array_length(layer->'walls');

    if exists (select from jsonb_array_elements(layer->'outline') p where not qr_service.layout_xy(p))
      or exists (select from jsonb_array_elements(layer->'walls') w
        where w - 'a' - 'b' <> '{}'::jsonb
           or not qr_service.layout_xy(w->'a') or not qr_service.layout_xy(w->'b'))
      or exists (select from jsonb_array_elements(layer->'doors') d
        where d - array['edge','offset','width','flip'] <> '{}'::jsonb
           or not qr_service.layout_integer(d->'edge', 0, edge_count - 1)
           -- Longest possible edge is the diagonal of the coordinate bounds.
           or not qr_service.layout_integer(d->'offset', 0, 282842)
           or not qr_service.layout_integer(d->'width', 50, 800)
           or jsonb_typeof(d->'flip') is distinct from 'boolean')
      or exists (select from jsonb_array_elements(layer->'items') i
        where jsonb_typeof(i->'pointId') is distinct from 'string' or (i->>'pointId') !~* uuid_pattern
           or not qr_service.layout_xy(i - array['pointId','width','height','round'])
           or not qr_service.layout_integer(i->'width', 40, 5000)
           or not qr_service.layout_integer(i->'height', 40, 5000)
           or jsonb_typeof(i->'round') is distinct from 'boolean') then
      raise invalid_parameter_value;
    end if;
  end loop;

  -- The sets must agree: no orphan level or empty space. Two separate
  -- spaces can both have a ground floor with the same display name.
  if not (space_ids @> used_spaces and used_spaces @> space_ids) or exists (
    select from jsonb_array_elements(doc->'levels') l
    group by (l->>'spaceId')::uuid, lower(btrim(l->>'name')) having count(*) > 1
  ) then raise invalid_parameter_value; end if;

  return array(
    select (i->>'pointId')::uuid from jsonb_array_elements(doc->'levels') l
    cross join lateral jsonb_array_elements(l->'items') i
  );
end;
$$;

create function qr_service.save_venue_layout(venue_slug text, expected_revision integer, floor_plan jsonb)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  venue_id uuid := qr_service.require_venue(venue_slug, true);
  placements uuid[] := qr_service.layout_points(floor_plan);
  matched integer;
  next_revision integer;
begin
  -- Match the delete path's lock order (points, layout, pulse). ANY returns
  -- each local point once, so duplicate and cross-venue IDs both fail.
  perform p.id from qr_service.points p
  where p.venue = venue_id and p.id = any(placements) order by p.id for key share;
  get diagnostics matched = row_count;

  if expected_revision = 0 then
    insert into qr_service.layouts (venue, revision, plan) values (venue_id, 1, floor_plan)
    on conflict (venue) do nothing returning revision into next_revision;
  else
    update qr_service.layouts set plan = floor_plan, revision = revision + 1
    where venue = venue_id and revision = expected_revision returning revision into next_revision;
  end if;
  if not found then raise serialization_failure; end if;
  -- A missing point caused by a concurrent deletion should report the
  -- revision conflict first. Any other invalid reference rolls back the save.
  if matched <> cardinality(placements) then raise invalid_parameter_value; end if;
  perform qr_service.touch(venue_id);
  return next_revision;
end;
$$;

-- Deleting a point removes only its placement. The existing points_changed
-- trigger sends the board pulse after this transaction has updated the plan.
create function qr_service.unplace_point() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  doc jsonb;
  item_path text[];
begin
  select plan into doc from qr_service.layouts where venue = old.venue for update;
  if not found then return old; end if;
  select array['levels', (l.n - 1)::text, 'items', (i.n - 1)::text] into item_path
  from jsonb_array_elements(doc->'levels') with ordinality as l(level_doc, n)
  cross join lateral jsonb_array_elements(l.level_doc->'items') with ordinality as i(item_doc, n)
  where (i.item_doc->>'pointId')::uuid = old.id;
  if found then
    update qr_service.layouts set plan = plan #- item_path, revision = revision + 1
    where venue = old.venue;
  end if;
  return old;
end;
$$;
create trigger unplace_point before delete on qr_service.points
  for each row execute function qr_service.unplace_point();

create function qr_service.set_visit_size(visit_id uuid, guests_count integer, expected_count integer)
returns void language plpgsql security definer set search_path = '' as $$
declare
  venue_id uuid;
  point_id uuid;
  capacity integer;
begin
  select venue, point into strict venue_id, point_id from qr_service.visits where id = visit_id;
  perform qr_service.floor_operator(venue_id);
  -- Use the same lock order as close_visit. Capacity cannot change mid-edit.
  select seats into capacity from qr_service.points where id = point_id and venue = venue_id for share;
  if not found then raise serialization_failure; end if;
  if guests_count is null or guests_count not between 1 and capacity then raise invalid_parameter_value; end if;
  update qr_service.visits set party_size = guests_count
  where id = visit_id and closed_at is null and party_size = expected_count;
  if not found then raise serialization_failure; end if;
  perform qr_service.touch(venue_id);
end;
$$;

create function public.venue_layout(venue_slug text) returns jsonb
language sql stable security invoker set search_path = '' as $$ select qr_service.venue_layout($1) $$;
create function public.save_venue_layout(venue_slug text, expected_revision integer, floor_plan jsonb)
returns integer language sql security invoker set search_path = ''
as $$ select qr_service.save_venue_layout($1, $2, $3) $$;
create function public.set_visit_size(visit_id uuid, guests_count integer, expected_count integer)
returns void language sql security invoker set search_path = ''
as $$ select qr_service.set_visit_size($1, $2, $3) $$;

revoke execute on function qr_service.layout_integer, qr_service.layout_xy, qr_service.layout_points,
  qr_service.unplace_point, qr_service.venue_layout, qr_service.save_venue_layout, qr_service.set_visit_size,
  public.venue_layout, public.save_venue_layout, public.set_visit_size
  from public, anon, authenticated, service_role;
grant execute on function qr_service.venue_layout, qr_service.save_venue_layout, qr_service.set_visit_size,
  public.venue_layout, public.save_venue_layout, public.set_visit_size to authenticated;

notify pgrst, 'reload schema';
