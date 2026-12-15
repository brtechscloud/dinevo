create table public.categories (
  id uuid primary key default gen_random_uuid(),
  menu_id uuid not null references public.menus(id) on delete cascade,
  position integer not null check (position > 0),
  name text not null check (char_length(name) between 1 and 50 and name ~ '[^[:space:]]'),
  unique (menu_id, position) deferrable initially immediate,
  unique (menu_id, id, name)
);
create unique index category_names on public.categories (menu_id, lower(name));
alter table public.categories enable row level security;
revoke all on public.categories from public, anon, authenticated;
grant select (id, menu_id, position, name) on public.categories to anon, authenticated;
create policy "Public categories" on public.categories
  for select to anon, authenticated using (true);

-- Preserve every existing menu and product ID, including any price edits.
insert into public.categories (menu_id, name, position)
select menu_id, category, row_number() over (partition by menu_id order by min(position))
from public.products group by menu_id, category;

alter table public.products
  add column category_id uuid,
  add column sample_image integer check (sample_image between 1 and 8),
  add column image_url text check (
    char_length(image_url) <= 2048 and
    image_url ~ '^https://[a-zA-Z0-9][a-zA-Z0-9.-]*(:[0-9]{1,5})?([/?#][^[:space:]]*)?$'
  );
update public.products p set category_id = c.id, sample_image = p.position
from public.categories c where c.menu_id = p.menu_id and c.name = p.category;

-- Keep the original text field for existing readers. The composite FK also
-- prevents moving a product to another venue and cascades category renames.
alter table public.products
  alter column category_id set not null,
  add foreign key (menu_id, category_id, category)
    references public.categories (menu_id, id, name) on update cascade,
  add check (char_length(name) between 1 and 100 and name ~ '[^[:space:]]'),
  add check (char_length(description) <= 500 and char_length(portion) <= 40),
  drop constraint products_menu_id_position_key,
  add unique (menu_id, position) deferrable initially immediate;
create unique index product_names on public.products (category_id, lower(name));
grant select (category_id, sample_image, image_url) on public.products to anon, authenticated;

create or replace function qr_menu_internal.create_menu(venue_name text) returns text
language plpgsql security definer set search_path = ''
as $$
declare
  caller uuid := auth.uid();
  new_id uuid;
  menu_slug text;
  demo_id uuid;
begin
  if caller is null then
    raise exception 'Autentifică-te pentru a crea meniul.' using errcode = '42501';
  end if;
  if venue_name is null or venue_name !~ '[^[:space:]]' or char_length(btrim(venue_name)) > 80 then
    raise exception 'Numele localului trebuie să aibă între 1 și 80 de caractere.' using errcode = '22023';
  end if;

  insert into public.menus (owner_id, slug, name)
  values (caller, replace(gen_random_uuid()::text, '-', ''), btrim(venue_name))
  on conflict (owner_id) do nothing returning id, slug into new_id, menu_slug;
  if not found then
    select slug into strict menu_slug from public.menus where owner_id = caller;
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

-- Serialize catalog edits per owner so concurrent appends and swaps cannot
-- allocate the same position. The caller never supplies a menu ID.
create function qr_menu_internal.lock_my_menu() returns uuid
language plpgsql set search_path = ''
as $$
declare
  venue uuid;
begin
  select id into venue from public.menus where owner_id = auth.uid() for update;
  if not found then
    raise exception 'Nu ai un meniu propriu.' using errcode = '42501';
  end if;
  return venue;
end;
$$;

create function qr_menu_internal.rename_menu(venue_name text) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  venue uuid := qr_menu_internal.lock_my_menu();
begin
  if venue_name is null or venue_name !~ '[^[:space:]]' or char_length(btrim(venue_name)) > 80 then
    raise exception 'Numele localului trebuie să aibă între 1 și 80 de caractere.' using errcode = '22023';
  end if;
  update public.menus set name = btrim(venue_name) where id = venue;
end;
$$;

create function qr_menu_internal.save_category(target uuid, label text) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  venue uuid := qr_menu_internal.lock_my_menu();
begin
  if target is null then
    insert into public.categories (menu_id, name, position)
    select venue, btrim(label), coalesce(max(position), 0) + 1
    from public.categories where menu_id = venue returning id into target;
  else
    update public.categories set name = btrim(label) where menu_id = venue and id = target;
    if not found then raise no_data_found; end if;
  end if;
  return target;
end;
$$;

create function qr_menu_internal.save_product(
  target uuid, destination uuid, label text, details text, amount text,
  price integer, in_stock boolean, photo text, remove_sample boolean
) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  venue uuid := qr_menu_internal.lock_my_menu();
  category_name text;
begin
  select name into strict category_name from public.categories where menu_id = venue and id = destination;
  if target is null then
    insert into public.products (menu_id, category_id, category, position, name,
                                 description, portion, price_bani, available, image_url)
    select venue, destination, category_name, coalesce(max(position), 0) + 1, btrim(label),
           btrim(details), btrim(amount), price, in_stock, nullif(btrim(photo), '')
    from public.products where menu_id = venue returning id into target;
  else
    update public.products
    set category_id = destination, category = category_name, name = btrim(label),
        description = btrim(details), portion = btrim(amount), price_bani = price,
        available = in_stock, image_url = nullif(btrim(photo), ''),
        sample_image = case when remove_sample then null else sample_image end
    where menu_id = venue and id = target;
    if not found then raise no_data_found; end if;
  end if;
  return target;
end;
$$;

create function qr_menu_internal.delete_item(target uuid, is_product boolean) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  venue uuid := qr_menu_internal.lock_my_menu();
begin
  if is_product then
    delete from public.products where menu_id = venue and id = target;
  else
    -- The FK rejects deleting a category that still contains products.
    delete from public.categories where menu_id = venue and id = target;
  end if;
  if not found then raise no_data_found; end if;
end;
$$;

create function qr_menu_internal.move_item(target uuid, is_product boolean, direction integer) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  venue uuid := qr_menu_internal.lock_my_menu();
  pos integer;
  neighbor integer;
begin
  if direction is null or direction not in (-1, 1) then
    raise exception 'Direcție invalidă.' using errcode = '22023';
  end if;
  if is_product then
    select position, adjacent into strict pos, neighbor from (
      select id, position, lead(position, direction) over (partition by category_id order by position) as adjacent
      from public.products where menu_id = venue
    ) ranked where id = target;
    if neighbor is not null then
      update public.products set position = case when position = pos then neighbor else pos end
      where menu_id = venue and position in (pos, neighbor);
    end if;
  else
    select position, adjacent into strict pos, neighbor from (
      select id, position, lead(position, direction) over (order by position) as adjacent
      from public.categories where menu_id = venue
    ) ranked where id = target;
    if neighbor is not null then
      update public.categories set position = case when position = pos then neighbor else pos end
      where menu_id = venue and position in (pos, neighbor);
    end if;
  end if;
end;
$$;

-- Expose only typed invoker RPCs, never the elevated schema itself.
create function public.rename_menu(venue_name text) returns void
language sql set search_path = '' as $$ select qr_menu_internal.rename_menu($1) $$;
create function public.save_category(category_id uuid, category_name text) returns uuid
language sql set search_path = '' as $$ select qr_menu_internal.save_category($1, $2) $$;
create function public.save_product(
  product_id uuid, category_id uuid, product_name text, description text, portion text,
  price_bani integer, available boolean, image_url text, remove_sample boolean default false
) returns uuid language sql set search_path = ''
as $$ select qr_menu_internal.save_product($1, $2, $3, $4, $5, $6, $7, $8, $9) $$;
create function public.delete_category(category_id uuid) returns void
language sql set search_path = '' as $$ select qr_menu_internal.delete_item($1, false) $$;
create function public.delete_product(product_id uuid) returns void
language sql set search_path = '' as $$ select qr_menu_internal.delete_item($1, true) $$;
create function public.move_category(category_id uuid, direction integer) returns void
language sql set search_path = '' as $$ select qr_menu_internal.move_item($1, false, $2) $$;
create function public.move_product(product_id uuid, direction integer) returns void
language sql set search_path = '' as $$ select qr_menu_internal.move_item($1, true, $2) $$;

revoke execute on function qr_menu_internal.lock_my_menu() from public, anon, authenticated, service_role;
revoke execute on function qr_menu_internal.rename_menu, qr_menu_internal.save_category,
  qr_menu_internal.save_product, qr_menu_internal.delete_item, qr_menu_internal.move_item,
  public.rename_menu, public.save_category, public.save_product, public.delete_category,
  public.delete_product, public.move_category, public.move_product from public, anon, authenticated, service_role;
grant execute on function qr_menu_internal.rename_menu, qr_menu_internal.save_category,
  qr_menu_internal.save_product, qr_menu_internal.delete_item, qr_menu_internal.move_item,
  public.rename_menu, public.save_category, public.save_product, public.delete_category,
  public.delete_product, public.move_category, public.move_product to authenticated;
