-- Manual availability is the operator's decision. Stock may further restrict
-- an opted-in product; without a recipe the decision remains entirely manual.
alter table public.products add column auto_stock boolean not null default false;
grant select (auto_stock) on public.products to anon, authenticated;

create function qr_service.can_serve(p public.products, portions integer) returns boolean
language sql stable set search_path = '' as $$
  select (p).available and (not (p).auto_stock or not exists (
    select from qr_service.recipes r
    join qr_service.ingredients i on i.id = r.ingredient_id and i.venue = (p).menu_id
    where r.product_id = (p).id and i.stock < r.quantity * portions
  ));
$$;

create function qr_service.menu_availability(venue_slug text)
returns table(product_id uuid, available boolean)
language sql stable security definer set search_path = '' as $$
  select p.id, qr_service.can_serve(p, 1)
  from public.menus m join public.products p on p.menu_id = m.id where m.slug = $1;
$$;

create function qr_service.set_auto_stock(venue_slug text, product_id uuid, enabled boolean, expected_revision uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v uuid := qr_service.require_venue(venue_slug, true);
  next_revision uuid;
begin
  if enabled is null then raise invalid_parameter_value; end if;
  update public.menus set revision = gen_random_uuid()
    where id = v and revision = expected_revision returning revision into next_revision;
  if not found then raise exception 'Meniul s-a schimbat.' using errcode = 'PT409'; end if;
  update public.products set auto_stock = enabled where id = product_id and menu_id = v;
  if not found then raise no_data_found; end if;
  perform qr_service.touch(v);
  return next_revision;
end;
$$;

-- An invoice is immutable after posting. Its checked lines preserve the
-- original units and prices even if subsequent receipts have different costs.
create table qr_service.invoices (
  id uuid primary key default gen_random_uuid(),
  venue uuid not null references public.menus on delete cascade,
  supplier text not null,
  number text not null,
  issued_on date not null,
  lines jsonb not null,
  request_id uuid not null,
  created_at timestamptz not null default now(),
  unique (venue, request_id)
);
create unique index invoice_document on qr_service.invoices(venue, lower(supplier), lower(number));
create index invoice_history on qr_service.invoices(venue, created_at desc);

create table qr_service.stock_counts (
  venue uuid not null references public.menus on delete cascade,
  request_id uuid not null,
  details jsonb not null,
  created_at timestamptz not null default now(),
  primary key (venue, request_id)
);
alter table qr_service.invoices enable row level security;
alter table qr_service.stock_counts enable row level security;
revoke all on qr_service.invoices, qr_service.stock_counts from public, anon, authenticated, service_role;

create function qr_service.receive_invoice(
  venue_slug text, supplier_name text, invoice_number text, invoice_date date,
  entries jsonb, retry_key uuid
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v uuid := qr_service.require_venue(venue_slug, true);
  provider text := btrim(supplier_name);
  doc text := btrim(invoice_number);
  receipt qr_service.invoices;
  part record;
  previous_id uuid;
begin
  if retry_key is null or invoice_date is null or not isfinite(invoice_date)
    or invoice_date > (now() at time zone 'Europe/Bucharest')::date
    or provider is null or provider !~ '[^[:space:]]' or length(provider) > 100
    or doc is null or doc !~ '[^[:space:]]' or length(doc) > 60
    or jsonb_typeof(entries) is distinct from 'array' or jsonb_array_length(entries) not between 1 and 100
  then raise invalid_parameter_value; end if;

  insert into qr_service.invoices(venue, supplier, number, issued_on, lines, request_id)
  values (v, provider, doc, invoice_date, entries, retry_key)
  on conflict do nothing returning * into receipt;
  if not found then
    select * into receipt from qr_service.invoices where venue = v and request_id = retry_key;
    if not found then raise unique_violation; end if;
    if (provider, doc, invoice_date, entries) is distinct from
       (receipt.supplier, receipt.number, receipt.issued_on, receipt.lines) then raise serialization_failure; end if;
    return receipt.id;
  end if;

  if exists (
    select from jsonb_array_elements(entries) e
    where e - array['ingredient_id','unit','quantity','unit_bani'] <> '{}'::jsonb
      or jsonb_typeof(e->'ingredient_id') is distinct from 'string'
      or jsonb_typeof(e->'unit') is distinct from 'string'
      or jsonb_typeof(e->'quantity') is distinct from 'number'
      or jsonb_typeof(e->'unit_bani') is distinct from 'number'
      or (e->>'unit_bani') !~ '^[0-9]{1,8}$'
  ) then raise invalid_parameter_value; end if;

  -- Use the same ingredient lock order as kitchen consumption.
  for part in
    select * from jsonb_to_recordset(entries)
      as l(ingredient_id uuid, unit text, quantity numeric, unit_bani integer)
    order by l.ingredient_id
  loop
    if part.ingredient_id = previous_id or part.quantity not between 0.001 and 999999.999
      or part.quantity <> round(part.quantity, 3) then raise invalid_parameter_value; end if;
    perform from qr_service.ingredients
      where venue = v and id = part.ingredient_id and unit = part.unit for update;
    if not found then raise invalid_parameter_value; end if;
    perform qr_service.move_stock(part.ingredient_id, part.quantity, 'Factură ' || doc || ' · ' || provider, part.unit_bani);
    previous_id := part.ingredient_id;
  end loop;
  perform qr_service.touch(v);
  return receipt.id;
end;
$$;

-- Keep the existing compare-and-set stock count. The request ID also guards
-- against reapplying a previous count after stock has cycled back to its start.
create function qr_service.record_count(
  venue_slug text, ingredient_id uuid, expected_stock numeric, counted_qty numeric,
  min_qty numeric, reason text, retry_key uuid
) returns void language plpgsql security definer set search_path = '' as $$
declare
  v uuid := qr_service.require_venue(venue_slug, true);
  args jsonb := jsonb_build_array(ingredient_id, expected_stock, counted_qty, min_qty, reason);
begin
  if retry_key is null or min_qty is null then raise invalid_parameter_value; end if;
  insert into qr_service.stock_counts (venue, request_id, details)
  values (v, retry_key, args) on conflict do nothing;
  if not found then
    if exists (select from qr_service.stock_counts where venue = v and request_id = retry_key and details = args)
      then return; end if;
    raise serialization_failure;
  end if;
  perform qr_service.count_stock(venue_slug, ingredient_id, expected_stock, counted_qty, min_qty, reason);
end;
$$;

create or replace function qr_service.stock_overview(venue_slug text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v uuid := qr_service.require_venue(venue_slug, true);
begin
  return jsonb_build_object(
    'revision', (select m.revision from public.menus m where m.id = v),
    'invoices', coalesce((select jsonb_agg(d order by d.created_at desc) from (
      select id, supplier, number, issued_on, created_at, lines
      from qr_service.invoices where venue = v order by created_at desc limit 100
    ) d), '[]'),
    'ingredients', coalesce((select jsonb_agg(to_jsonb(i) - 'venue' order by i.stock <= i.minimum desc, i.name)
      from qr_service.ingredients i where i.venue = v), '[]'),
    'products', coalesce((select jsonb_agg(jsonb_build_object(
      'id', p.id, 'name', p.name, 'category', p.category, 'price_bani', p.price_bani,
      'available', p.available, 'auto_stock', p.auto_stock, 'effective_available', qr_service.can_serve(p, 1),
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

create or replace view qr_service.cart_lines with (security_invoker = true) as
select c.*, coalesce(r.station, 'kitchen') as station,
  coalesce(qr_service.can_serve(p, c.quantity) and p.name = c.name
    and coalesce(r.modifiers, '[]') @> c.modifiers
    and p.price_bani + (
      select coalesce(sum((m->>'price_bani')::int), 0)
      from jsonb_array_elements(c.modifiers) m
    ) = c.unit_bani, false) as valid
from qr_service.cart_items c
join qr_service.visits v on v.id = c.visit
left join public.products p on p.id = c.product_id and p.menu_id = v.venue
left join qr_service.product_routes r on r.product_id = p.id;

create function qr_service.guard_cart_quantity() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and new.quantity <= old.quantity then return new; end if;
  if not exists (
    select from public.products p join qr_service.visits v on v.venue = p.menu_id
    where v.id = new.visit and p.id = new.product_id and qr_service.can_serve(p, new.quantity)
  ) then raise serialization_failure; end if;
  return new;
end;
$$;
create trigger guard_cart_quantity before insert or update of quantity on qr_service.cart_items
  for each row execute function qr_service.guard_cart_quantity();

create or replace function qr_service.consume_recipe() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  item record;
  part record;
  total numeric;
  amount numeric;
  price integer;
begin
  -- Lock the recipe roots first. Imported deliveries use this same trigger.
  perform p.id from placed_items t join public.products p on p.id = t.product_id
    order by p.id for share of p;
  if exists (
    select from placed_items t join qr_service.orders o on o.id = t.order_id
    left join public.products p on p.id = t.product_id and p.menu_id = o.venue
    where p.available is not true
  ) then raise exception 'Produs indisponibil.' using errcode = 'PT409'; end if;

  -- Lock ingredients in the same order across the whole ticket and all receipts.
  -- Two tables can order the same dishes in opposite order.
  perform i.id from placed_items t join qr_service.orders o on o.id = t.order_id
    join qr_service.recipes r on r.product_id = t.product_id
    join qr_service.ingredients i on i.id = r.ingredient_id and i.venue = o.venue
    order by i.id for update of i;
  if not found then return null; end if;
  -- Read balances after taking the locks. A single order may use the same
  -- ingredient through multiple guests, products or customizations.
  if exists (
    select from placed_items t join public.products p on p.id = t.product_id
    join qr_service.recipes r on r.product_id = p.id
    join qr_service.ingredients i on i.id = r.ingredient_id and i.venue = p.menu_id
    group by i.id, i.stock
    having bool_or(p.auto_stock) and sum(r.quantity * t.quantity) > i.stock
  ) then raise exception 'Stoc insuficient.' using errcode = 'PT409'; end if;

  for item in
    select t.*, o.venue from placed_items t join qr_service.orders o on o.id = t.order_id
  loop
    total := 0;
    for part in
      select r.ingredient_id, r.quantity from qr_service.recipes r
      join qr_service.ingredients i on i.id = r.ingredient_id
      where r.product_id = item.product_id and i.venue = item.venue
    loop
      -- Manual-only products may still record a deficit.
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

create function public.menu_availability(venue_slug text)
returns table(product_id uuid, available boolean)
language sql stable security invoker set search_path = '' as $$
  select * from qr_service.menu_availability($1)
$$;
create function public.set_auto_stock(venue_slug text, product_id uuid, enabled boolean, expected_revision uuid)
returns uuid language sql security invoker set search_path = '' as $$
  select qr_service.set_auto_stock($1,$2,$3,$4)
$$;
create function public.receive_invoice(venue_slug text, supplier_name text, invoice_number text,
    issued_on date, lines jsonb, request_id uuid) returns uuid
language sql security invoker set search_path = '' as $$
  select qr_service.receive_invoice($1,$2,$3,$4,$5,$6)
$$;

drop function public.count_stock(text, uuid, numeric, numeric, numeric, text);
create function public.count_stock(venue_slug text, ingredient_id uuid, expected_stock numeric,
    counted_qty numeric, min_qty numeric, reason text, request_id uuid default gen_random_uuid())
returns void language sql security invoker set search_path = '' as $$
  select qr_service.record_count($1,$2,$3,$4,$5,$6,$7)
$$;

revoke execute on function qr_service.can_serve, qr_service.guard_cart_quantity,
  qr_service.menu_availability, qr_service.set_auto_stock, qr_service.receive_invoice,
  qr_service.record_count, qr_service.count_stock, public.menu_availability,
  public.set_auto_stock, public.receive_invoice, public.count_stock
  from public, anon, authenticated, service_role;
grant execute on function qr_service.menu_availability, public.menu_availability to anon, authenticated;
grant execute on function qr_service.set_auto_stock, qr_service.receive_invoice, qr_service.record_count,
  public.set_auto_stock, public.receive_invoice, public.count_stock to authenticated;

notify pgrst, 'reload schema';
