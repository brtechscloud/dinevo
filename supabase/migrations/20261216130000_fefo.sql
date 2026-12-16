-- A dated lot remains usable through its expiry date in the venue's time zone.
-- All recipes now consume traceable stock. The manual availability switch still
-- applies; auto_stock cannot authorize an expired or missing lot.
create or replace function qr_service.can_serve(p public.products, portions integer) returns boolean
language sql stable set search_path = '' as $$
  select (p).available and portions > 0 and not exists (
    select from qr_service.recipes r
    join qr_service.ingredients i on i.id = r.ingredient_id and i.venue = (p).menu_id
    where r.product_id = (p).id and qr_service.usable_stock(i.id) < r.quantity * portions
  )
$$;

-- Manual mode keeps low-stock products listed. Suppress a listing when
-- physical stock would cover it only by counting unusable expired lots.
-- Cart validation and acceptance always use the stricter can_serve.
create function qr_service.menu_can_serve(p public.products, portions integer) returns boolean
language sql stable set search_path = '' as $$
  select case when (p).auto_stock then qr_service.can_serve(p, portions)
    else (p).available and portions > 0 and not exists (
      select from qr_service.recipes r
      join qr_service.ingredients i on i.id = r.ingredient_id and i.venue = (p).menu_id
      where r.product_id = (p).id and i.stock >= r.quantity * portions
        and qr_service.usable_stock(i.id) < r.quantity * portions
    ) end
$$;

create or replace function qr_service.menu_availability(venue_slug text)
returns table(product_id uuid, available boolean)
language sql stable security definer set search_path = '' as $$
  select p.id, qr_service.menu_can_serve(p, 1)
  from public.menus m join public.products p on p.menu_id = m.id where m.slug = $1
$$;
-- Order acceptance locks the same ingredients as receipts and transfers.
-- Aggregate demand before allocating lots so a shared ingredient cannot be
-- promised twice. The lot ledger records the actual store and order item.
create or replace function qr_service.consume_recipe() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  item record;
  part record;
  lot record;
  needed numeric;
  taken numeric;
  total numeric;
  has_recipe boolean;
  known_cost boolean;
begin
  perform p.id from placed_items t join public.products p on p.id = t.product_id
    order by p.id for share of p;
  if exists (
    select from placed_items t join qr_service.orders o on o.id = t.order_id
    left join public.products p on p.id = t.product_id and p.menu_id = o.venue
    where p.available is not true
  ) then raise exception 'Produs indisponibil.' using errcode = 'PT409'; end if;

  perform i.id from placed_items t join qr_service.orders o on o.id = t.order_id
    join qr_service.recipes r on r.product_id = t.product_id
    join qr_service.ingredients i on i.id = r.ingredient_id and i.venue = o.venue
    order by i.id for update of i;
  if not found then return null; end if;
  if exists (
    select from placed_items t join public.products p on p.id = t.product_id
    join qr_service.recipes r on r.product_id = p.id
    join qr_service.ingredients i on i.id = r.ingredient_id and i.venue = p.menu_id
    group by i.id
    having sum(r.quantity * t.quantity) > qr_service.usable_stock(i.id)
  ) then raise exception 'Stoc utilizabil insuficient.' using errcode = 'PT409'; end if;

  for item in
    select t.*, o.venue from placed_items t join qr_service.orders o on o.id = t.order_id
    order by t.id
  loop
    total := 0;
    has_recipe := false;
    known_cost := true;
    for part in
      select r.ingredient_id, r.quantity from qr_service.recipes r
      join qr_service.ingredients i on i.id = r.ingredient_id and i.venue = item.venue
      where r.product_id = item.product_id order by r.ingredient_id
    loop
      has_recipe := true;
      needed := part.quantity * item.quantity;
      insert into qr_service.ingredient_usage(order_item, ingredient_id, quantity)
        values (item.id, part.ingredient_id, needed);

      -- First expiry first, then receipt date and identifiers for stable ties.
      -- Undated lots follow dated lots. Central, expired and empty lots stay out.
      for lot in
        select b.store_id, b.lot_id, b.quantity, l.unit_bani
        from qr_service.lot_balances b
        join qr_service.stock_lots l on l.id = b.lot_id
        join qr_service.stock_stores s on s.id = b.store_id and s.venue = item.venue
        where b.ingredient_id = part.ingredient_id and b.quantity > 0
          and s.kind in ('kitchen','bar')
          and (l.expires_on is null or l.expires_on >= qr_service.lot_today())
        order by l.expires_on nulls last, l.received_on nulls last, l.id,
          case s.kind when 'kitchen' then 0 else 1 end, s.id
        for update of b
      loop
        exit when needed = 0;
        taken := least(needed, lot.quantity);
        perform qr_service.post_lot(lot.store_id, part.ingredient_id, lot.lot_id, -taken,
          'consumption', item.id, item.quantity || ' × ' || item.name);
        if lot.unit_bani is null then
          known_cost := false;
        else
          total := total + taken * lot.unit_bani;
        end if;
        needed := needed - taken;
      end loop;
      if needed <> 0 then raise exception 'Stoc utilizabil insuficient.' using errcode = 'PT409'; end if;
    end loop;
    if has_recipe and known_cost then
      update qr_service.order_items set cost_bani = round(total) where id = item.id;
    end if;
  end loop;
  return null;
end;
$$;

-- Keep the existing checkout implementation and replace only its aggregate
-- preflight. Acceptance repeats the check under locks.

create or replace function qr_service.place_order(
  token text, whole_cart boolean, retry_key uuid, expected_cart jsonb
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v qr_service.visits := qr_service.lock_guest_visit(token);
  member uuid := qr_service.guest_id(token);
  previous_scope boolean;
  previous_lines jsonb;
  actual_cart jsonb;
begin
  if retry_key is null or whole_cart is null then raise invalid_parameter_value; end if;
  select s.shared, s.lines into previous_scope, previous_lines from qr_service.submissions s
  where s.visit = v.id and s.submitted_by = member and s.request_id = retry_key;
  if found then
    select jsonb_agg(jsonb_build_object('id', l->'id', 'quantity', l->'quantity')) into actual_cart
    from jsonb_array_elements(previous_lines) l;
    if previous_scope <> whole_cart or expected_cart is null
      or not (expected_cart @> actual_cart and actual_cart @> expected_cart)
    then raise invalid_parameter_value; end if;
    return;
  end if;
  -- Honor a replay of a checkout made before the approval workflow.
  select o.shared into previous_scope from qr_service.orders o
  where o.visit = v.id and o.submitted_by = member and o.request_id = retry_key limit 1;
  if found then
    if whole_cart <> previous_scope then raise invalid_parameter_value; end if;
    return;
  end if;

  -- The action covers the lines and quantities the guest just confirmed.
  -- Another diner may have edited the shared cart since the last read.
  if jsonb_typeof(expected_cart) is distinct from 'array' then raise invalid_parameter_value; end if;
  select jsonb_agg(jsonb_build_object('id', c.id, 'quantity', c.quantity)) into actual_cart
  from qr_service.cart_items c where c.visit = v.id and (whole_cart or c.guest = member);
  if actual_cart is null or jsonb_array_length(actual_cart) <> jsonb_array_length(expected_cart)
    or not (expected_cart @> actual_cart) then
    raise serialization_failure;
  end if;

  -- Acquire all catalog locks before checking the current selection. Changes
  -- to the catalog can invalidate a draft but never silently change its price.
  perform p.id from qr_service.cart_items c join public.products p on p.id = c.product_id
  where c.visit = v.id and (whole_cart or c.guest = member)
  order by p.id for share of p;
  if not found or exists (select from qr_service.cart_lines c
    where c.visit = v.id and (whole_cart or c.guest = member) and not c.valid) then
    raise serialization_failure;
  end if;

  -- The cart is advisory. Acceptance repeats the aggregate check under
  -- ingredient locks, so several pending requests can never oversell stock.
  if exists (
    select from qr_service.cart_items c join public.products p on p.id = c.product_id
    join qr_service.recipes r on r.product_id = p.id
    join qr_service.ingredients i on i.id = r.ingredient_id and i.venue = v.venue
    where c.visit = v.id and (whole_cart or c.guest = member)
    group by i.id, i.stock
    having sum(r.quantity * c.quantity) > qr_service.usable_stock(i.id)
  ) then raise serialization_failure; end if;

  insert into qr_service.submissions (venue, visit, submitted_by, request_id, shared, lines)
  select v.venue, v.id, member, retry_key, whole_cart, jsonb_agg(jsonb_build_object(
    'id', c.id, 'guest', c.guest, 'product_id', c.product_id, 'name', c.name,
    'quantity', c.quantity, 'unit_bani', c.unit_bani, 'modifiers', c.modifiers,
    'note', c.note, 'station', c.station
  ) order by c.created_at, c.id)
  from qr_service.cart_lines c where c.visit = v.id and (whole_cart or c.guest = member);

  delete from qr_service.cart_items c where c.visit = v.id and (whole_cart or c.guest = member);
  perform qr_service.touch(v.venue);
end;
$$;

create or replace function qr_service.stock_overview(venue_slug text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v uuid; result jsonb; item jsonb; products jsonb := '[]';
begin
  select id into v from public.menus where slug = $1;
  if not (qr_service.can_venue(v,'stock') or qr_service.can_venue(v,'receive') or
          qr_service.can_venue(v,'supply') or qr_service.can_venue(v,'transfer')) then
    raise insufficient_privilege;
  end if;
  result := qr_service.stock_overview_raw($1);
  -- Physical stock includes expired lots; expose the usable quantity separately.
  result := jsonb_set(result, '{ingredients}', (
    select coalesce(jsonb_agg(e.value || jsonb_build_object(
      'usable_stock', qr_service.usable_stock((e.value->>'id')::uuid)) order by e.n), '[]'::jsonb)
    from jsonb_array_elements(result->'ingredients') with ordinality e(value, n)
  ));
  if not qr_service.can_venue(v, 'receive') and not qr_service.can_venue(v, 'supply') then
    result := jsonb_set(jsonb_set(result, '{invoices}', '[]'), '{purchases}', '[]');
  end if;
  if not qr_service.can_venue(v, 'costs') then result := qr_service.hide_costs(result); end if;
  for item in select value from jsonb_array_elements(result->'products') loop
    item := item || jsonb_build_object('effective_available', (
      select qr_service.menu_can_serve(p, 1) from public.products p
      where p.id = (item->>'id')::uuid and p.menu_id = v
    ));
    if not qr_service.can_venue(v, 'finance') then
      item := item || jsonb_build_object('price_bani', null);
    end if;
    products := products || jsonb_build_array(item);
  end loop;
  result := jsonb_set(result, '{products}', products);
  return result;
end;
$$;

revoke execute on function qr_service.menu_can_serve(public.products, integer), qr_service.consume_recipe() from public, anon, authenticated, service_role;
notify pgrst, 'reload schema';
