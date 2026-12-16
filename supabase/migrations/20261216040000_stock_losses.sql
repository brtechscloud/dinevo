-- Classify new movements at the point of recording. Earlier free-text entries
-- remain unclassified, preserving the original ledger without guessing.
alter table qr_service.stock_moves add column movement_kind text not null default 'other'
  check (movement_kind in ('other', 'consumption', 'loss'));
-- Existing usage has no recorded unit cost. Preserve it as unknown.
alter table qr_service.ingredient_usage add column unit_bani integer;

create or replace function qr_service.move_stock(ingredient uuid, change_qty numeric, source_label text,
    new_price integer default null) returns integer
language plpgsql set search_path = '' as $$
declare
  balance_after numeric;
  price integer;
begin
  update qr_service.ingredients set stock = stock + change_qty,
    unit_bani = coalesce(new_price, unit_bani)
    where id = ingredient returning stock, unit_bani into strict balance_after, price;
  insert into qr_service.stock_moves (ingredient_id, reason, delta, balance, unit_bani, movement_kind)
    values (ingredient, source_label, change_qty, balance_after, price,
      coalesce(nullif(current_setting('qr_service.movement_kind', true), ''), 'other'));
  return price;
end;
$$;

create or replace function qr_service.consume_recipe() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  item record;
  part record;
  total numeric;
  amount numeric;
  price integer;
  previous_kind text := current_setting('qr_service.movement_kind', true);
begin
  -- Preserve the procurement checks and usage snapshots when classifying moves.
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
    group by i.id, i.stock
    having bool_or(p.auto_stock) and sum(r.quantity * t.quantity) > i.stock
  ) then raise exception 'Stoc insuficient.' using errcode = 'PT409'; end if;
  perform set_config('qr_service.movement_kind', 'consumption', true);
  for item in
    select t.*, o.venue from placed_items t join qr_service.orders o on o.id = t.order_id
  loop
    total := 0;
    for part in
      select r.ingredient_id, r.quantity from qr_service.recipes r
      join qr_service.ingredients i on i.id = r.ingredient_id
      where r.product_id = item.product_id and i.venue = item.venue
    loop
      amount := part.quantity * item.quantity;
      price := qr_service.move_stock(part.ingredient_id, -amount, item.quantity || ' × ' || item.name);
      insert into qr_service.ingredient_usage(order_item, ingredient_id, quantity, unit_bani)
        values(item.id, part.ingredient_id, amount, price);
      total := total + amount * price;
    end loop;
    if found and total is not null then
      update qr_service.order_items set cost_bani = round(total) where id = item.id;
    end if;
  end loop;
  perform set_config('qr_service.movement_kind', coalesce(previous_kind, ''), true);
  return null;
end;
$$;

create table qr_service.stock_losses (
  request_id uuid primary key,
  venue uuid not null references public.menus on delete cascade,
  ingredient_id uuid not null references qr_service.ingredients on delete cascade,
  quantity numeric(12,3) not null check (quantity between 0.001 and 999999.999),
  unit_bani integer,
  reason text not null check (length(reason) between 1 and 100 and reason ~ '[^[:space:]]'),
  recorded_by uuid not null,
  recorded_at timestamptz not null default clock_timestamp()
);
create index losses_by_venue on qr_service.stock_losses(venue, recorded_at desc);
alter table qr_service.stock_losses enable row level security;
revoke all on qr_service.stock_losses from public, anon, authenticated, service_role;

create function qr_service.record_stock_loss(venue_slug text, ingredient_id uuid,
  quantity numeric, reason text, request_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v uuid := qr_service.require_capability(venue_slug, 'stock');
  old qr_service.stock_losses;
  available numeric;
  price integer;
  previous_kind text := current_setting('qr_service.movement_kind', true);
begin
  if $2 is null or $3 is null or $3 not between 0.001 and 999999.999 or round($3, 3) <> $3
    or $4 is null or length(btrim($4)) not between 1 and 100 or $4 !~ '[^[:space:]]'
    or $5 is null then raise invalid_parameter_value; end if;
  -- The request lock also serializes retries targeting different ingredients.
  perform pg_advisory_xact_lock(hashtextextended($5::text, 0));
  select * into old from qr_service.stock_losses l where l.request_id = $5;
  if found then
    if old.venue <> v or old.ingredient_id <> $2 or old.quantity <> $3
       or old.reason <> btrim($4) or old.recorded_by <> auth.uid()
    then raise serialization_failure; end if;
    return;
  end if;
  select i.stock into available from qr_service.ingredients i
    where i.id = $2 and i.venue = v for update;
  if not found then raise no_data_found; end if;
  if available < $3 then raise sqlstate 'PT409' using message = 'Stoc insuficient.'; end if;
  perform set_config('qr_service.movement_kind', 'loss', true);
  price := qr_service.move_stock($2, -$3, 'Pierdere · ' || btrim($4));
  perform set_config('qr_service.movement_kind', coalesce(previous_kind, ''), true);
  insert into qr_service.stock_losses(request_id, venue, ingredient_id, quantity, unit_bani, reason, recorded_by)
    values ($5, v, $2, $3, price, btrim($4), auth.uid());
  perform qr_service.touch(v);
end;
$$;

create function public.record_stock_loss(venue_slug text, ingredient_id uuid,
  quantity numeric, reason text, request_id uuid) returns void
language sql security invoker set search_path = '' as $$
  select qr_service.record_stock_loss($1,$2,$3,$4,$5)
$$;
revoke execute on function qr_service.record_stock_loss, public.record_stock_loss
  from public, anon, authenticated, service_role;
grant execute on function qr_service.record_stock_loss, public.record_stock_loss to authenticated;
notify pgrst, 'reload schema';
