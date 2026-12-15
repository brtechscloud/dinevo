-- Quantities are in kg, l or individual pieces. Purchase prices are in bani per unit.
create table qr_service.ingredients (
  id uuid primary key default gen_random_uuid(),
  venue uuid not null references public.menus on delete cascade,
  name text not null check (length(name) between 1 and 80 and name ~ '[^[:space:]]'),
  unit text not null check (unit in ('kg', 'l', 'buc')),
  stock numeric(16,3) not null default 0,
  minimum numeric(12,3) not null check (minimum between 0 and 999999.999),
  unit_bani integer check (unit_bani between 0 and 99999999)
);
create unique index ingredient_names on qr_service.ingredients (venue, lower(name));

create table qr_service.recipes (
  product_id uuid not null references public.products on delete cascade,
  ingredient_id uuid not null references qr_service.ingredients on delete cascade,
  quantity numeric(12,3) not null check (quantity between 0.001 and 999999.999),
  primary key (product_id, ingredient_id)
);

create table qr_service.purchases (
  id uuid primary key default gen_random_uuid(),
  venue uuid not null references public.menus on delete cascade,
  supplier text not null check (length(supplier) between 1 and 100 and supplier ~ '[^[:space:]]'),
  created_at timestamptz not null default now(),
  status text not null default 'open' check (status in ('open', 'received', 'cancelled')),
  resolved_at timestamptz
);
create index purchases_by_venue on qr_service.purchases (venue, status, created_at desc);
create table qr_service.purchase_lines (
  purchase_id uuid not null references qr_service.purchases on delete cascade,
  ingredient_id uuid not null references qr_service.ingredients on delete cascade,
  quantity numeric(12,3) not null check (quantity between 0.001 and 999999.999),
  unit_bani integer not null check (unit_bani between 0 and 99999999),
  primary key (purchase_id, ingredient_id)
);

create table qr_service.stock_moves (
  id uuid primary key default gen_random_uuid(),
  ingredient_id uuid not null references qr_service.ingredients on delete cascade,
  recorded_at timestamptz not null default clock_timestamp(),
  reason text not null,
  delta numeric(16,3) not null,
  balance numeric(16,3) not null,
  unit_bani integer
);
create index moves_per_ingredient on qr_service.stock_moves (ingredient_id, recorded_at desc);
alter table qr_service.ingredients enable row level security;
alter table qr_service.recipes enable row level security;
alter table qr_service.purchases enable row level security;
alter table qr_service.purchase_lines enable row level security;
alter table qr_service.stock_moves enable row level security;
revoke all on qr_service.ingredients, qr_service.recipes, qr_service.purchases,
  qr_service.purchase_lines, qr_service.stock_moves from public, anon, authenticated, service_role;

-- This private primitive serializes changes on the ingredient, including receipts
-- racing an order. The ledger records the resulting balance and price at that time.
create function qr_service.move_stock(ingredient uuid, change_qty numeric, source_label text,
    new_price integer default null) returns integer
language plpgsql set search_path = '' as $$
declare
  balance_after numeric;
  price integer;
begin
  update qr_service.ingredients set stock = stock + change_qty,
    unit_bani = coalesce(new_price, unit_bani)
    where id = ingredient returning stock, unit_bani into strict balance_after, price;
  insert into qr_service.stock_moves (ingredient_id, reason, delta, balance, unit_bani)
    values (ingredient, source_label, change_qty, balance_after, price);
  return price;
end;
$$;

-- NULL means no recipe or an unknown cost. Never recalculate historical margins.
alter table qr_service.order_items add column cost_bani bigint check (cost_bani >= 0);
create function qr_service.consume_recipe() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  item record;
  part record;
  total numeric;
  amount numeric;
  price integer;
begin
  -- Lock ingredients in the same order across the whole ticket and all receipts.
  -- Two tables can order the same dishes in opposite order.
  perform i.id from placed_items t join qr_service.orders o on o.id = t.order_id
    join qr_service.recipes r on r.product_id = t.product_id
    join qr_service.ingredients i on i.id = r.ingredient_id and i.venue = o.venue
    order by i.id for update of i;
  if not found then return null; end if;
  for item in
    select t.*, o.venue from placed_items t join qr_service.orders o on o.id = t.order_id
  loop
    total := 0;
    for part in
      select r.ingredient_id, r.quantity from qr_service.recipes r
      join qr_service.ingredients i on i.id = r.ingredient_id
      where r.product_id = item.product_id and i.venue = item.venue
    loop
      -- A missing receipt should leave a visible deficit, not block service.
      amount := part.quantity * item.quantity;
      price := qr_service.move_stock(part.ingredient_id, -amount, item.quantity || ' × ' || item.name);
      total := total + amount * price;
    end loop;
    if found and total is not null then
      update qr_service.order_items set cost_bani = round(total) where id = item.id;
    end if;
  end loop;
  return null;
end;
$$;
create trigger consume_recipe after insert on qr_service.order_items
  referencing new table as placed_items
  for each statement execute function qr_service.consume_recipe();

create function qr_service.stock_overview(venue_slug text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v uuid := qr_service.require_venue(venue_slug, true);
begin
  return jsonb_build_object(
    'ingredients', coalesce((select jsonb_agg(to_jsonb(i) - 'venue' order by i.stock <= i.minimum desc, i.name)
      from qr_service.ingredients i where i.venue = v), '[]'),
    'products', coalesce((select jsonb_agg(jsonb_build_object(
      'id', p.id, 'name', p.name, 'category', p.category, 'price_bani', p.price_bani,
      'recipe', coalesce((select jsonb_agg(to_jsonb(r) - 'product_id' order by r.ingredient_id)
        from qr_service.recipes r where r.product_id = p.id), '[]')
      ) order by p.position) from public.products p where p.menu_id = v), '[]'),
    'purchases', coalesce((select jsonb_agg((to_jsonb(po) - 'venue') || jsonb_build_object(
      'lines', (select jsonb_agg(to_jsonb(l) - 'purchase_id' order by l.ingredient_id)
        from qr_service.purchase_lines l where l.purchase_id = po.id)
      ) order by po.status = 'open' desc, po.created_at desc) from (
        select * from qr_service.purchases where venue = v and status = 'open'
        union all
        (select * from qr_service.purchases where venue = v and status <> 'open'
          order by resolved_at desc limit 50)
      ) po), '[]'),
    'moves', coalesce((select jsonb_agg(m order by m.recorded_at desc) from (
      select s.* from qr_service.stock_moves s join qr_service.ingredients i on i.id = s.ingredient_id
      where i.venue = v order by s.recorded_at desc limit 100
    ) m), '[]')
  );
end;
$$;

create function qr_service.add_ingredient(venue_slug text, item_name text, unit_code text,
    opening_qty numeric, min_qty numeric, initial_unit_bani integer default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v uuid := qr_service.require_venue(venue_slug, true);
  ingredient uuid;
begin
  if opening_qty is null or opening_qty not between 0 and 999999.999
      or round(opening_qty, 3) <> opening_qty or round(min_qty, 3) <> min_qty then
    raise invalid_parameter_value;
  end if;
  insert into qr_service.ingredients (venue, name, unit, minimum, unit_bani)
    values (v, btrim(item_name), unit_code, min_qty, initial_unit_bani) returning id into ingredient;
  if opening_qty > 0 then
    perform qr_service.move_stock(ingredient, opening_qty, 'Stoc inițial');
  end if;
  perform qr_service.touch(v);
end;
$$;

create function qr_service.count_stock(venue_slug text, ingredient_id uuid, expected_stock numeric,
    counted_qty numeric, min_qty numeric, reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v uuid := qr_service.require_venue(venue_slug, true);
begin
  if counted_qty is null or counted_qty not between 0 and 999999.999
      or round(counted_qty, 3) <> counted_qty or round(min_qty, 3) <> min_qty
      or reason is null or length(btrim(reason)) not between 1 and 100 or reason !~ '[^[:space:]]' then
    raise invalid_parameter_value;
  end if;
  -- Do not overwrite a sale or a delivery recorded after the count began.
  update qr_service.ingredients set minimum = min_qty
    where venue = v and id = ingredient_id and stock = expected_stock;
  if not found then raise serialization_failure; end if;
  if counted_qty <> expected_stock then
    perform qr_service.move_stock(ingredient_id, counted_qty - expected_stock, btrim(reason));
  end if;
  perform qr_service.touch(v);
end;
$$;

create function qr_service.set_recipe(venue_slug text, product_id uuid, lines jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v uuid := qr_service.require_venue(venue_slug, true);
  inserted int;
begin
  perform from public.products p where p.menu_id = v and p.id = $2 for update;
  if not found then raise no_data_found; end if;
  if lines is null or jsonb_typeof(lines) <> 'array' or jsonb_array_length(lines) > 100 then
    raise invalid_parameter_value;
  end if;
  delete from qr_service.recipes r where r.product_id = $2;
  insert into qr_service.recipes (product_id, ingredient_id, quantity)
    select $2, i.id, l.quantity
    from jsonb_to_recordset(lines) l(ingredient_id uuid, quantity numeric)
    join qr_service.ingredients i on i.id = l.ingredient_id and i.venue = v
    where round(l.quantity, 3) = l.quantity;
  get diagnostics inserted = row_count;
  if inserted <> jsonb_array_length(lines) then raise invalid_parameter_value; end if;
  perform qr_service.touch(v);
end;
$$;

create function qr_service.create_purchase(venue_slug text, supplier_name text, lines jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v uuid := qr_service.require_venue(venue_slug, true);
  purchase uuid;
  inserted int;
begin
  if lines is null or jsonb_typeof(lines) <> 'array' or jsonb_array_length(lines) not between 1 and 100 then
    raise invalid_parameter_value;
  end if;
  insert into qr_service.purchases (venue, supplier) values (v, btrim(supplier_name)) returning id into purchase;
  insert into qr_service.purchase_lines (purchase_id, ingredient_id, quantity, unit_bani)
    select purchase, i.id, l.quantity, l.unit_bani
    from jsonb_to_recordset(lines) l(ingredient_id uuid, quantity numeric, unit_bani integer)
    join qr_service.ingredients i on i.id = l.ingredient_id and i.venue = v
    where round(l.quantity, 3) = l.quantity;
  get diagnostics inserted = row_count;
  if inserted <> jsonb_array_length(lines) then raise invalid_parameter_value; end if;
  perform qr_service.touch(v);
end;
$$;

create function qr_service.resolve_purchase(venue_slug text, purchase_id uuid, receive boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v uuid := qr_service.require_venue(venue_slug, true);
  supplier_name text;
  part record;
begin
  if receive is null then raise invalid_parameter_value; end if;
  update qr_service.purchases set status = case when receive then 'received' else 'cancelled' end,
    resolved_at = clock_timestamp()
    where id = $2 and venue = v and status = 'open' returning supplier into supplier_name;
  if not found then raise serialization_failure; end if;
  if receive then
    for part in select * from qr_service.purchase_lines l where l.purchase_id = $2 order by ingredient_id
    loop
      perform qr_service.move_stock(part.ingredient_id, part.quantity, 'Recepție · ' || supplier_name, part.unit_bani);
    end loop;
  end if;
  perform qr_service.touch(v);
end;
$$;

create function public.stock_overview(venue_slug text) returns jsonb
language sql security invoker set search_path = '' as $$ select qr_service.stock_overview($1) $$;
create function public.add_ingredient(venue_slug text, item_name text, unit_code text,
    opening_qty numeric, min_qty numeric, initial_unit_bani integer default null) returns void
language sql security invoker set search_path = '' as $$ select qr_service.add_ingredient($1,$2,$3,$4,$5,$6) $$;
create function public.count_stock(venue_slug text, ingredient_id uuid, expected_stock numeric,
    counted_qty numeric, min_qty numeric, reason text) returns void
language sql security invoker set search_path = '' as $$ select qr_service.count_stock($1,$2,$3,$4,$5,$6) $$;
create function public.set_recipe(venue_slug text, product_id uuid, lines jsonb) returns void
language sql security invoker set search_path = '' as $$ select qr_service.set_recipe($1,$2,$3) $$;
create function public.create_purchase(venue_slug text, supplier_name text, lines jsonb) returns void
language sql security invoker set search_path = '' as $$ select qr_service.create_purchase($1,$2,$3) $$;
create function public.resolve_purchase(venue_slug text, purchase_id uuid, receive boolean) returns void
language sql security invoker set search_path = '' as $$ select qr_service.resolve_purchase($1,$2,$3) $$;

revoke execute on function qr_service.move_stock, qr_service.consume_recipe,
  qr_service.stock_overview, qr_service.add_ingredient, qr_service.count_stock, qr_service.set_recipe,
  qr_service.create_purchase, qr_service.resolve_purchase, public.stock_overview, public.add_ingredient,
  public.count_stock, public.set_recipe, public.create_purchase, public.resolve_purchase
  from public, anon, authenticated, service_role;
grant execute on function qr_service.stock_overview, qr_service.add_ingredient, qr_service.count_stock,
  qr_service.set_recipe, qr_service.create_purchase, qr_service.resolve_purchase, public.stock_overview,
  public.add_ingredient, public.count_stock, public.set_recipe, public.create_purchase,
  public.resolve_purchase to authenticated;
