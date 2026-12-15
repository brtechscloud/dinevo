create table public.menus (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  owner_id uuid unique references auth.users(id) on delete cascade
);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  menu_id uuid not null references public.menus(id) on delete cascade,
  position integer not null,
  category text not null,
  name text not null,
  description text not null,
  portion text not null,
  price_bani integer not null check (price_bani between 1 and 999999),
  available boolean not null,
  unique (menu_id, position)
);

alter table public.menus enable row level security;
alter table public.products enable row level security;

revoke all on public.menus, public.products from public, anon, authenticated;
grant select (id, slug, name) on public.menus to anon, authenticated;
grant select (id, menu_id, position, category, name, description, portion, price_bani, available)
  on public.products to anon, authenticated;
grant update (price_bani, available) on public.products to authenticated;

create policy "Public menus" on public.menus
  for select to anon, authenticated using (true);
create policy "Public products" on public.products
  for select to anon, authenticated using (true);

-- The sample has no owner. No signed-in account can change its products.
insert into public.menus (slug, name) values ('miez', 'Miez');

insert into public.products (menu_id, position, category, name, description, portion, price_bani, available)
select m.id, p.*
from public.menus m cross join (values
  (1, 'Cafea', 'Cappuccino', 'Espresso, lapte și spumă fină de lapte', '180 ml', 1600, true),
  (2, 'Cafea', 'Flat White', 'Espresso dublu și lapte cu un strat subțire de spumă', '160 ml', 1800, true),
  (3, 'Cafea', 'Espresso', 'O porție de espresso din cafea proaspăt măcinată', '30 ml', 1100, true),
  (4, 'Cafea', 'Latte Macchiato', 'Lapte cald, spumă de lapte și espresso', '300 ml', 1900, true),
  (5, 'Patiserie', 'Croasant cu unt', 'Aluat dospit în straturi cu unt', '80 g', 1300, false),
  (6, 'Patiserie', 'Pain au chocolat', 'Foietaj cu unt și ciocolată neagră', '90 g', 1500, true),
  (7, 'Băuturi reci', 'Iced Latte', 'Espresso dublu, lapte rece și gheață', '350 ml', 2000, true),
  (8, 'Băuturi reci', 'Limonadă', 'Suc de lămâie, apă, miere și mentă proaspătă', '400 ml', 1800, true)
) as p where m.slug = 'miez';

-- Keep elevated operations outside the exposed PostgREST schema.
create schema qr_menu_internal;
revoke all on schema qr_menu_internal from public, anon, authenticated;
grant usage on schema qr_menu_internal to authenticated;

create function qr_menu_internal.my_menu_id() returns uuid
language sql stable security definer set search_path = ''
as $$
  select id from public.menus where owner_id = (select auth.uid());
$$;

create policy "Owners update their own products" on public.products
  for update to authenticated
  using (menu_id = (select qr_menu_internal.my_menu_id()))
  with check (menu_id = (select qr_menu_internal.my_menu_id()));

create function public.my_menu_slug() returns text
language sql stable security invoker set search_path = ''
as $$
  select slug from public.menus where id = (select qr_menu_internal.my_menu_id());
$$;

create function qr_menu_internal.create_menu(venue_name text) returns text
language plpgsql security definer set search_path = ''
as $$
declare
  caller uuid := auth.uid();
  new_id uuid;
  menu_slug text;
begin
  if caller is null then
    raise exception 'Autentifică-te pentru a crea meniul.' using errcode = '42501';
  end if;
  if venue_name is null or char_length(btrim(venue_name)) not between 1 and 80 then
    raise exception 'Numele localului trebuie să aibă între 1 și 80 de caractere.' using errcode = '22023';
  end if;

  -- The unique owner constraint also serializes simultaneous first submissions.
  insert into public.menus (owner_id, slug, name)
  values (caller, replace(gen_random_uuid()::text, '-', ''), btrim(venue_name))
  on conflict (owner_id) do nothing
  returning id, slug into new_id, menu_slug;

  if not found then
    select slug into strict menu_slug from public.menus where owner_id = caller;
    return menu_slug;
  end if;

  insert into public.products (menu_id, position, category, name, description, portion, price_bani, available)
  select new_id, p.position, p.category, p.name, p.description, p.portion, p.price_bani, p.available
  from public.products p join public.menus m on m.id = p.menu_id
  where m.slug = 'miez';
  return menu_slug;
end;
$$;

create function public.create_menu(venue_name text) returns text
language sql security invoker set search_path = ''
as $$
  select qr_menu_internal.create_menu(venue_name);
$$;

revoke execute on function qr_menu_internal.my_menu_id(), qr_menu_internal.create_menu(text),
  public.my_menu_slug(), public.create_menu(text) from public, anon, authenticated, service_role;
grant execute on function qr_menu_internal.my_menu_id(), qr_menu_internal.create_menu(text),
  public.my_menu_slug(), public.create_menu(text) to authenticated;
