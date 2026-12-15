-- A missing ID and an ID from another menu are both absent from this catalog.
-- Do not turn either into an internal server error or reveal ownership.
create or replace function qr_menu_internal.edit_category(expected uuid, target uuid, label text)
returns uuid language plpgsql security definer set search_path = '' as $$
begin
  perform qr_menu_internal.claim_revision(expected);
  return qr_menu_internal.save_category(target, label);
exception when no_data_found then
  raise exception 'Categoria nu există în meniu.' using errcode = 'PT404';
end;
$$;

create or replace function qr_menu_internal.edit_product(
  expected uuid, target uuid, destination uuid, label text, details text, amount text,
  price integer, in_stock boolean, photo text, remove_sample boolean
) returns uuid language plpgsql security definer set search_path = '' as $$
begin
  perform qr_menu_internal.claim_revision(expected);
  return qr_menu_internal.save_product(target, destination, label, details, amount,
                                       price, in_stock, photo, remove_sample);
exception when no_data_found then
  raise exception 'Produsul sau categoria nu există în meniu.' using errcode = 'PT404';
end;
$$;

create or replace function qr_menu_internal.remove_item(expected uuid, target uuid, is_product boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform qr_menu_internal.claim_revision(expected);
  perform qr_menu_internal.delete_item(target, is_product);
exception when no_data_found then
  raise exception 'Elementul nu există în meniu.' using errcode = 'PT404';
end;
$$;

create or replace function qr_menu_internal.reorder_item(
  expected uuid, target uuid, is_product boolean, direction integer
) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform qr_menu_internal.claim_revision(expected);
  perform qr_menu_internal.move_item(target, is_product, direction);
exception when no_data_found then
  raise exception 'Elementul nu există în meniu.' using errcode = 'PT404';
end;
$$;
