-- One menu per owner. The editor reads the revision and the entire catalog
-- in the same statement. A stale form must never overwrite that snapshot.
alter table public.menus add column revision uuid not null default gen_random_uuid();
grant select (revision) on public.menus to anon, authenticated;

-- Retire both the direct price/availability path and the unversioned RPCs.
revoke update (price_bani, available) on public.products from authenticated;
drop policy "Owners update their own products" on public.products;
drop function public.rename_menu, public.save_category, public.save_product,
  public.delete_category, public.delete_product, public.move_category, public.move_product;
revoke execute on function qr_menu_internal.rename_menu, qr_menu_internal.save_category,
  qr_menu_internal.save_product, qr_menu_internal.delete_item, qr_menu_internal.move_item
  from authenticated;

-- The guarded operation and the revision change commit or roll back together.
-- Reuse the owner lock and the catalog constraints from the previous migration.
create function qr_menu_internal.claim_revision(expected uuid) returns void
language plpgsql set search_path = ''
as $$
declare
  venue uuid := qr_menu_internal.lock_my_menu();
begin
  update public.menus set revision = gen_random_uuid()
  where id = venue and revision = expected;
  if not found then
    raise exception 'Meniul a fost modificat între timp.' using errcode = 'PT409';
  end if;
end;
$$;
revoke execute on function qr_menu_internal.claim_revision from public, anon, authenticated, service_role;

create function qr_menu_internal.edit_venue(expected uuid, label text) returns void
language sql security definer set search_path = '' as $$
  select qr_menu_internal.claim_revision(expected);
  select qr_menu_internal.rename_menu(label);
$$;
create function qr_menu_internal.edit_category(expected uuid, target uuid, label text) returns uuid
language sql security definer set search_path = '' as $$
  select qr_menu_internal.claim_revision(expected);
  select qr_menu_internal.save_category(target, label);
$$;
create function qr_menu_internal.edit_product(
  expected uuid, target uuid, destination uuid, label text, details text, amount text,
  price integer, in_stock boolean, photo text, remove_sample boolean
) returns uuid language sql security definer set search_path = '' as $$
  select qr_menu_internal.claim_revision(expected);
  select qr_menu_internal.save_product(target, destination, label, details, amount,
                                      price, in_stock, photo, remove_sample);
$$;
create function qr_menu_internal.remove_item(expected uuid, target uuid, is_product boolean) returns void
language sql security definer set search_path = '' as $$
  select qr_menu_internal.claim_revision(expected);
  select qr_menu_internal.delete_item(target, is_product);
$$;
create function qr_menu_internal.reorder_item(
  expected uuid, target uuid, is_product boolean, direction integer
) returns void language sql security definer set search_path = '' as $$
  select qr_menu_internal.claim_revision(expected);
  select qr_menu_internal.move_item(target, is_product, direction);
$$;

-- The public schema contains invokers only. Omitted IDs mean create.
create function public.rename_menu(expected_revision uuid, venue_name text) returns void
language sql set search_path = '' as $$ select qr_menu_internal.edit_venue($1, $2) $$;
create function public.save_category(expected_revision uuid, category_name text, category_id uuid default null)
returns uuid language sql set search_path = ''
as $$ select qr_menu_internal.edit_category(expected_revision, category_id, category_name) $$;
create function public.save_product(
  expected_revision uuid, category_id uuid, product_name text, description text, portion text,
  price_bani integer, available boolean, product_id uuid default null,
  image_url text default null, remove_sample boolean default false
) returns uuid language sql set search_path = '' as $$
  select qr_menu_internal.edit_product(expected_revision, product_id, category_id, product_name,
                                      description, portion, price_bani, available, image_url, remove_sample);
$$;
create function public.delete_category(expected_revision uuid, category_id uuid) returns void
language sql set search_path = '' as $$ select qr_menu_internal.remove_item($1, $2, false) $$;
create function public.delete_product(expected_revision uuid, product_id uuid) returns void
language sql set search_path = '' as $$ select qr_menu_internal.remove_item($1, $2, true) $$;
create function public.move_category(expected_revision uuid, category_id uuid, direction integer) returns void
language sql set search_path = '' as $$ select qr_menu_internal.reorder_item($1, $2, false, $3) $$;
create function public.move_product(expected_revision uuid, product_id uuid, direction integer) returns void
language sql set search_path = '' as $$ select qr_menu_internal.reorder_item($1, $2, true, $3) $$;

revoke execute on function qr_menu_internal.edit_venue, qr_menu_internal.edit_category,
  qr_menu_internal.edit_product, qr_menu_internal.remove_item, qr_menu_internal.reorder_item,
  public.rename_menu, public.save_category, public.save_product, public.delete_category,
  public.delete_product, public.move_category, public.move_product from public, anon, authenticated, service_role;
grant execute on function qr_menu_internal.edit_venue, qr_menu_internal.edit_category,
  qr_menu_internal.edit_product, qr_menu_internal.remove_item, qr_menu_internal.reorder_item,
  public.rename_menu, public.save_category, public.save_product, public.delete_category,
  public.delete_product, public.move_category, public.move_product to authenticated;

notify pgrst, 'reload schema';
