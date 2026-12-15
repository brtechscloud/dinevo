-- Keep bytes out of catalog and board responses. The first gallery position is the cover.
create table qr_service.photos (
  id uuid primary key default gen_random_uuid(),
  product_id uuid references public.products(id) on delete cascade,
  point_id uuid references qr_service.points(id) on delete cascade,
  slot smallint not null,
  thumb bytea not null check (octet_length(thumb) between 32 and 18432),
  photo bytea not null check (octet_length(photo) between 32 and 327680),
  check (num_nonnulls(product_id, point_id) = 1),
  check (slot between 1 and 8 and (product_id is null or slot = 1)),
  unique (product_id) deferrable initially deferred,
  unique (point_id, slot) deferrable initially deferred
);
revoke all on qr_service.photos from public, anon, authenticated, service_role;

-- Only canvas-encoded JPEGs are accepted. Bound the encoded length before decoding,
-- then check the JPEG envelope and frame dimensions before storing either variant.
create function qr_service.photo_bytes(payload text, max_bytes int, max_edge int)
returns bytea language plpgsql immutable set search_path = '' as $$
declare
  body bytea;
  size int;
  cursor_at int := 2;
  marker int;
  segment int;
  width int;
  height int;
begin
  if payload is null or octet_length(payload) > 4 * ((max_bytes + 2) / 3) then
    raise invalid_parameter_value;
  end if;
  body := decode(payload, 'base64');
  size := octet_length(body);
  if size not between 32 and max_bytes or substr(body, 1, 3) <> decode('ffd8ff','hex')
     or substr(body, size - 1) <> decode('ffd9','hex') then
    raise invalid_parameter_value;
  end if;
  while cursor_at + 10 < size and get_byte(body, cursor_at) = 255 loop
    marker := get_byte(body, cursor_at + 1);
    segment := 256 * get_byte(body, cursor_at + 2) + get_byte(body, cursor_at + 3);
    if segment < 2 or cursor_at + segment + 2 > size then raise invalid_parameter_value; end if;
    if marker in (192, 193, 194) then
      height := 256 * get_byte(body, cursor_at + 5) + get_byte(body, cursor_at + 6);
      width := 256 * get_byte(body, cursor_at + 7) + get_byte(body, cursor_at + 8);
      if segment < 11 or width not between 1 and max_edge or height not between 1 and max_edge then
        raise invalid_parameter_value;
      end if;
      return body;
    end if;
    exit when marker = 218;
    cursor_at := cursor_at + segment + 2;
  end loop;
  raise invalid_parameter_value;
end;
$$;

-- Called only after locking and saving the parent in the very same transaction.
-- Reorder by ID. An unchanged photo never travels back to the server.
create function qr_service.apply_gallery(product uuid, point uuid, changes jsonb)
returns void language plpgsql set search_path = '' as $$
declare
  prior jsonb;
  entry jsonb;
  retained uuid[] := '{}';
  photo_id uuid;
  position_index int := 0;
begin
  if changes is null then return; end if;
  if num_nonnulls(product, point) <> 1 or jsonb_typeof(changes->'items') is distinct from 'array' then
    raise invalid_parameter_value;
  end if;
  if jsonb_array_length(changes->'items') > (case when product is null then 8 else 1 end) then
    raise invalid_parameter_value;
  end if;
  select coalesce(jsonb_agg(a.id order by a.slot), '[]') into prior
  from qr_service.photos a where a.product_id = product or a.point_id = point;
  if changes->'expected' is distinct from prior then
    raise exception 'gallery_changed' using errcode = 'PT409';
  end if;
  for entry in select value from jsonb_array_elements(changes->'items') loop
    position_index := position_index + 1;
    if entry ? 'id' then
      photo_id := (entry->>'id')::uuid;
      if photo_id is null or photo_id = any(retained) or not (prior ? photo_id::text) then
        raise invalid_parameter_value;
      end if;
      update qr_service.photos set slot = position_index
      where id = photo_id and (product_id = product or point_id = point);
    else
      insert into qr_service.photos(product_id, point_id, slot, thumb, photo)
      values (product, point, position_index,
        qr_service.photo_bytes(entry->>'thumb', 18432, 224),
        qr_service.photo_bytes(entry->>'photo', 327680, 1440))
      returning id into photo_id;
    end if;
    retained := array_append(retained, photo_id);
  end loop;
  delete from qr_service.photos where (product_id = product or point_id = point) and not (id = any(retained));
end;
$$;

create function qr_service.save_product_with_photo(
  expected_revision uuid, category_id uuid, product_name text, description text, portion text,
  price_bani int, available boolean, product_id uuid, image_url text, remove_sample boolean, media_change jsonb
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  pid uuid;
begin
  pid := qr_menu_internal.edit_product(expected_revision, product_id, category_id, product_name, description,
    portion, price_bani, available, image_url, remove_sample);
  if not exists (select from public.products p join public.menus m on m.id = p.menu_id
                 where p.id = pid and m.owner_id = auth.uid()) then raise insufficient_privilege; end if;
  perform qr_service.apply_gallery(pid, null, media_change);
  return pid;
end;
$$;

create function qr_service.configure_point_with_gallery(
  venue_slug text, point_label text, zone_name text, point_kind text,
  seat_count int, sort_index int, point_id uuid, gallery_change jsonb
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  pid uuid;
begin
  pid := qr_service.configure_point(venue_slug, point_label, zone_name, point_kind, seat_count, sort_index, point_id);
  perform qr_service.apply_gallery(null, pid, gallery_change);
  return pid;
end;
$$;

create function qr_service.media_thumbnails(venue_slug text, target_kind text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  venue_id uuid;
begin
  if target_kind = 'product' then
    return (select coalesce(jsonb_agg(jsonb_build_object('target', p.id, 'id', a.id,
      'thumb', replace(encode(a.thumb, 'base64'), E'\n', ''))), '[]')
      from public.menus m join public.products p on p.menu_id = m.id
      join qr_service.photos a on a.product_id = p.id where m.slug = venue_slug);
  elsif target_kind = 'point' then
    -- Private service-point IDs must never be returned by a guest endpoint.
    venue_id := qr_service.require_venue(venue_slug);
    return (select coalesce(jsonb_agg(jsonb_build_object('target', p.id, 'id', a.id,
      'thumb', replace(encode(a.thumb, 'base64'), E'\n', ''))), '[]')
      from qr_service.points p join qr_service.photos a on a.point_id = p.id
      where p.venue = venue_id and a.slot = 1);
  end if;
  raise invalid_parameter_value;
end;
$$;

create function qr_service.gallery_items(product uuid, point uuid)
returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', a.id, 'thumb', replace(encode(a.thumb, 'base64'), E'\n', '')) order by a.slot), '[]')
  from qr_service.photos a where a.product_id = product or a.point_id = point;
$$;

create function qr_service.media_for_edit(target_kind text, target_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if target_kind = 'product' and exists (
    select from public.products p join public.menus m on m.id = p.menu_id
    where p.id = target_id and m.owner_id = auth.uid()
  ) then return qr_service.gallery_items(target_id, null); end if;
  if target_kind = 'point' and exists (
    select from qr_service.points p join public.menus m on m.id = p.venue
    where p.id = target_id and m.owner_id = auth.uid()
  ) then return qr_service.gallery_items(null, target_id); end if;
  raise insufficient_privilege;
end;
$$;

create function qr_service.point_gallery(venue_slug text, point_ref text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  pid uuid;
begin
  -- Resolve the reservation reference, never a service QR or an internal point ID.
  select p.id into pid from qr_service.points p join public.menus m on m.id = p.venue
  where m.slug = venue_slug and qr_service.reservation_ref(p.id) = point_ref;
  return qr_service.gallery_items(null, pid);
end;
$$;

create function qr_service.media_image(media_id uuid)
returns text language sql stable security definer set search_path = '' as $$
  select replace(encode(a.photo, 'base64'), E'\n', '') from qr_service.photos a where a.id = media_id;
$$;

create function public.save_product_with_photo(
  expected_revision uuid, category_id uuid, product_name text, description text, portion text,
  price_bani int, available boolean, product_id uuid default null, image_url text default null,
  remove_sample boolean default false, media_change jsonb default null
) returns uuid language sql set search_path = '' as $$
  select qr_service.save_product_with_photo($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
$$;
create function public.configure_point_with_gallery(
  venue_slug text, point_label text, zone_name text, point_kind text, seat_count int,
  sort_index int, point_id uuid default null, gallery_change jsonb default null
) returns uuid language sql set search_path = '' as $$
  select qr_service.configure_point_with_gallery($1,$2,$3,$4,$5,$6,$7,$8)
$$;
create function public.media_for_edit(target_kind text, target_id uuid) returns jsonb
language sql stable set search_path = '' as $$ select qr_service.media_for_edit($1,$2) $$;
create function public.media_thumbnails(venue_slug text, target_kind text) returns jsonb
language sql stable set search_path = '' as $$ select qr_service.media_thumbnails($1,$2) $$;
create function public.point_gallery(venue_slug text, point_ref text) returns jsonb
language sql stable set search_path = '' as $$ select qr_service.point_gallery($1,$2) $$;
create function public.media_image(media_id uuid) returns text
language sql stable set search_path = '' as $$ select qr_service.media_image($1) $$;

revoke execute on function qr_service.photo_bytes, qr_service.apply_gallery, qr_service.gallery_items,
  qr_service.save_product_with_photo, public.save_product_with_photo,
  qr_service.configure_point_with_gallery, public.configure_point_with_gallery,
  qr_service.media_for_edit, public.media_for_edit, qr_service.media_thumbnails, public.media_thumbnails,
  qr_service.point_gallery, public.point_gallery, qr_service.media_image, public.media_image
  from public, anon, authenticated, service_role;
grant execute on function qr_service.save_product_with_photo, public.save_product_with_photo,
  qr_service.configure_point_with_gallery, public.configure_point_with_gallery,
  qr_service.media_for_edit, public.media_for_edit to authenticated;
grant execute on function qr_service.media_thumbnails, public.media_thumbnails,
  qr_service.point_gallery, public.point_gallery, qr_service.media_image, public.media_image to anon, authenticated;
