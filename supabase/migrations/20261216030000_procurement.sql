-- Consumption snapshots are recorded with the stock movement in the same transaction.
create table qr_service.ingredient_usage (
  order_item uuid not null references qr_service.order_items on delete cascade,
  ingredient_id uuid not null references qr_service.ingredients on delete cascade,
  quantity numeric(16,3) not null check (quantity > 0),
  recorded_at timestamptz not null default clock_timestamp(),
  primary key (order_item, ingredient_id)
);
create index ingredient_usage_period on qr_service.ingredient_usage(ingredient_id, recorded_at);
alter table qr_service.ingredient_usage enable row level security;
revoke all on qr_service.ingredient_usage from public, anon, authenticated, service_role;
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
      insert into qr_service.ingredient_usage(order_item, ingredient_id, quantity) values(item.id, part.ingredient_id, amount);
      total := total + amount * price;
    end loop;
    if found and total is not null then
      update qr_service.order_items set cost_bani = round(total) where id = item.id;
    end if;
  end loop;
  return null;
end;
$$;


create table qr_service.suppliers (
  id uuid primary key default gen_random_uuid(),
  venue uuid not null references public.menus on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 100),
  active boolean not null default true,
  contact text not null default '' check (length(contact) <= 100),
  email text not null default '' check (length(email) <= 254),
  terms text not null default '' check (length(terms) <= 500)
);
create unique index supplier_names on qr_service.suppliers(venue, lower(name));
create table qr_service.supplier_ingredients (
  supplier uuid not null references qr_service.suppliers on delete cascade,
  ingredient uuid not null references qr_service.ingredients on delete cascade,
  primary key (supplier, ingredient)
);
create table qr_service.purchase_details (
  purchase uuid primary key references qr_service.purchases on delete cascade,
  supplier uuid not null references qr_service.suppliers,
  delivery_date date not null check (isfinite(delivery_date)),
  request_id uuid not null unique,
  payload jsonb not null,
  delivery uuid unique references qr_service.bill_deliveries
);
alter table qr_service.suppliers enable row level security;
alter table qr_service.supplier_ingredients enable row level security;
alter table qr_service.purchase_details enable row level security;
revoke all on qr_service.suppliers, qr_service.supplier_ingredients, qr_service.purchase_details
  from public, anon, authenticated, service_role;

create function qr_service.save_supplier(venue_slug text, supplier_id uuid, supplier_name text,
  contact_name text, contact_email text, payment_terms text, ingredient_ids uuid[], enabled boolean) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v uuid := qr_service.require_capability(venue_slug, 'supply'); s uuid; n integer;
begin
  if enabled is null or supplier_name is null or length(btrim(supplier_name)) not between 1 and 100
    or contact_name is null or length(contact_name)>100 or contact_email is null
    or length(contact_email)>254 or (contact_email <> '' and contact_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$')
    or payment_terms is null or length(payment_terms)>500 or ingredient_ids is null
    or cardinality(ingredient_ids)>100 then raise invalid_parameter_value; end if;
  if supplier_id is null then
    insert into qr_service.suppliers(venue,name,contact,email,terms,active)
      values(v,btrim(supplier_name),btrim(contact_name),btrim(contact_email),btrim(payment_terms),enabled) returning id into s;
  else
    update qr_service.suppliers set name=btrim(supplier_name), contact=btrim(contact_name),
      email=btrim(contact_email), terms=btrim(payment_terms), active=enabled where id=supplier_id and venue=v returning id into s;
    if not found then raise insufficient_privilege; end if;
  end if;
  delete from qr_service.supplier_ingredients where supplier=s;
  insert into qr_service.supplier_ingredients(supplier,ingredient)
    select s,i.id from qr_service.ingredients i where i.venue=v and i.id=any(ingredient_ids);
  get diagnostics n = row_count;
  if n <> cardinality(ingredient_ids) then raise invalid_parameter_value; end if;
  perform qr_service.touch(v);
  return s;
end $$;

create function qr_service.place_supply_order(venue_slug text, supplier_id uuid, delivery_date date,
  lines jsonb, request_id uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v uuid := qr_service.require_capability(venue_slug,'supply'); s text; p uuid; n integer;
  prior qr_service.purchase_details; payload_value jsonb := jsonb_build_array(supplier_id, delivery_date, lines);
begin
  if request_id is null or delivery_date is null or not isfinite(delivery_date)
    or delivery_date < (now() at time zone 'Europe/Bucharest')::date
    or jsonb_typeof(lines) is distinct from 'array' or jsonb_array_length(lines) not between 1 and 100
    then raise invalid_parameter_value; end if;
  select name into s from qr_service.suppliers where id=supplier_id and venue=v and active for share;
  if not found then raise insufficient_privilege; end if;
  perform pg_advisory_xact_lock(hashtextextended(request_id::text,0));
  select * into prior from qr_service.purchase_details d where d.request_id=place_supply_order.request_id;
  if found then
    if prior.supplier <> supplier_id or prior.payload <> payload_value
      or not exists(select from qr_service.purchases where id=prior.purchase and venue=v)
      then raise serialization_failure; end if;
    return prior.purchase;
  end if;
  if exists(select from jsonb_array_elements(lines) e where jsonb_typeof(e) <> 'object'
      or e - array['ingredient_id','quantity','unit_bani'] <> '{}'::jsonb
      or jsonb_typeof(e->'ingredient_id') is distinct from 'string'
      or jsonb_typeof(e->'quantity') is distinct from 'number'
      or (e->'unit_bani' is not null and jsonb_typeof(e->'unit_bani') not in ('number','null'))
    ) then raise invalid_parameter_value; end if;
  if not qr_service.can_venue(v,'costs') and exists(
    select from jsonb_array_elements(lines) e where e->>'unit_bani' is not null
  ) then raise insufficient_privilege; end if;
  insert into qr_service.purchases(venue,supplier) values(v,s) returning id into p;
  insert into qr_service.purchase_lines(purchase_id,ingredient_id,quantity,unit_bani)
    select p,i.id,l.quantity,l.unit_bani
    from jsonb_to_recordset(lines) l(ingredient_id uuid,quantity numeric,unit_bani integer)
    join qr_service.ingredients i on i.id=l.ingredient_id and i.venue=v
    where l.quantity=round(l.quantity,3);
  get diagnostics n = row_count;
  if n <> jsonb_array_length(lines) then raise invalid_parameter_value; end if;
  insert into qr_service.purchase_details(purchase,supplier,delivery_date,request_id,payload)
    values(p,supplier_id,delivery_date,request_id,payload_value);
  perform qr_service.touch(v);
  return p;
end $$;

-- A linked invoice delivery posts stock through the receipt flow. Never post
-- the same order again through the manual purchase action.
create function qr_service.link_supply_delivery(venue_slug text, purchase_id uuid, delivery_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v uuid := qr_service.require_capability(venue_slug,'supply'); supplier_name text;
begin
  select supplier into supplier_name from qr_service.purchases
    where id=purchase_id and venue=v and status='open' for update;
  if not found then raise serialization_failure; end if;
  perform from qr_service.bill_deliveries d join qr_service.company_bills b on b.id=d.bill_id
    where d.id=delivery_id and d.venue=v and lower(btrim(b.supplier))=lower(btrim(supplier_name))
    for update of d;
  if not found then raise invalid_parameter_value; end if;
  -- A new association must refer to an untouched delivery.
  if not exists(select from qr_service.bill_progress(delivery_id) where remaining>0)
    or exists(select from qr_service.bill_progress(delivery_id)
      where received>0 or closed>0 or quantity<>original_quantity)
  then raise serialization_failure; end if;
  update qr_service.purchase_details set delivery=delivery_id where purchase=purchase_id and delivery is null;
  if not found then raise serialization_failure; end if;
  perform qr_service.touch(v);
end $$;

create function qr_service.linked_received(delivery_id uuid, ingredient_id uuid) returns numeric
language sql stable set search_path = '' as $$
  select coalesce(sum(p.quantity),0) from qr_service.bill_receipts r
    cross join lateral jsonb_to_recordset(r.lines) p(ingredient_id uuid, quantity numeric)
    where r.delivery=delivery_id and p.ingredient_id=linked_received.ingredient_id
$$;
create function qr_service.guard_linked_purchase() returns trigger
language plpgsql security definer set search_path = '' as $$
declare d uuid;
begin
  if new.status='received' and old.status='open' then
    select delivery into d from qr_service.purchase_details where purchase=new.id;
    if d is not null and (pg_trigger_depth()<2 or exists(select from qr_service.purchase_lines l where l.purchase_id=new.id
      and qr_service.linked_received(d,l.ingredient_id)<l.quantity)) then
      raise exception 'Recepționează factura asociată.' using errcode='PT409';
    end if;
  end if;
  return new;
end $$;
create trigger guard_linked_purchase before update of status on qr_service.purchases
  for each row execute function qr_service.guard_linked_purchase();
create function qr_service.complete_linked_purchase() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update qr_service.purchases p set status='received', resolved_at=clock_timestamp()
  from qr_service.purchase_details d where d.purchase=p.id and d.delivery=new.delivery and p.status='open'
    and not exists(select from qr_service.purchase_lines l where l.purchase_id=p.id
      and qr_service.linked_received(new.delivery,l.ingredient_id)<l.quantity);
  return new;
end $$;
-- Receipt rows are inserted before stock posting, in the same transaction.
create trigger complete_linked_purchase after insert on qr_service.bill_receipts
  for each row execute function qr_service.complete_linked_purchase();

create function qr_service.procurement_overview(venue_slug text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v uuid := qr_service.require_capability(venue_slug,'supply'); costs boolean := qr_service.can_venue(v,'costs');
begin
  return jsonb_build_object(
    'costs',costs,
    'location',(select concat_ws(' · ',m.name,nullif(btrim(m.address),'')) from public.menus m where m.id=v),
    'suppliers',coalesce((select jsonb_agg(to_jsonb(s)-'venue' || jsonb_build_object(
      'ingredients',coalesce((select jsonb_agg(ingredient) from qr_service.supplier_ingredients where supplier=s.id),'[]'))
      order by s.name) from qr_service.suppliers s where s.venue=v),'[]'),
    'ingredients',coalesce((select jsonb_agg(jsonb_build_object('id',i.id,'name',i.name,'unit',i.unit,
      'stock',i.stock,'minimum',i.minimum) order by i.name) from qr_service.ingredients i where i.venue=v),'[]'),
    'usage',coalesce((select jsonb_agg(to_jsonb(x)) from (
      select u.ingredient_id, sum(u.quantity) as quantity from qr_service.ingredient_usage u
      join qr_service.ingredients i on i.id=u.ingredient_id where i.venue=v
        and u.recorded_at >= now()-interval '30 days'
      group by u.ingredient_id) x),'[]'),
    'prices',case when costs then coalesce((
      select jsonb_agg(to_jsonb(x) order by x.recorded_at desc) from (
        select l.ingredient_id, l.unit_bani, i.created_at as recorded_at, i.supplier,
          'Factură ' || i.number || ' · ' || i.supplier as reason
        from qr_service.invoices i cross join lateral jsonb_to_recordset(i.lines)
          l(ingredient_id uuid, unit_bani integer) where i.venue=v
        union all
        select l.ingredient_id, l.unit_bani, r.created_at, b.supplier,
          'Factură ' || b.number || ' · ' || b.supplier
        from qr_service.bill_receipts r join qr_service.bill_deliveries d on d.id=r.delivery
          join qr_service.company_bills b on b.id=d.bill_id
          cross join lateral jsonb_to_recordset(r.lines) l(ingredient_id uuid, unit_bani integer)
        where d.venue=v
        union all
        select l.ingredient_id, l.unit_bani, p.resolved_at, p.supplier,
          'Recepție · ' || p.supplier
        from qr_service.purchases p join qr_service.purchase_lines l on l.purchase_id=p.id
          left join qr_service.purchase_details d on d.purchase=p.id
        where p.venue=v and p.status='received' and d.delivery is null
      ) x where x.unit_bani is not null
    ),'[]') else '[]'::jsonb end,
    'orders',coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'supplier',p.supplier,
      'status',p.status,'delivery_date',d.delivery_date,'delivery',d.delivery,'created_at',p.created_at,
      'lines',coalesce((select jsonb_agg(jsonb_build_object('ingredient_id',l.ingredient_id,'quantity',l.quantity,
        'unit_bani',case when costs then l.unit_bani end,'remaining',greatest(0,l.quantity -
          case when d.delivery is null then 0 else qr_service.linked_received(d.delivery,l.ingredient_id) end))
        order by l.ingredient_id) from qr_service.purchase_lines l where l.purchase_id=p.id),'[]'))
      order by p.created_at desc) from qr_service.purchases p left join qr_service.purchase_details d on d.purchase=p.id
      where p.venue=v and (p.status='open' or p.created_at>now()-interval '90 days')),'[]'),
    'deliveries',coalesce((select jsonb_agg(jsonb_build_object(
      'id',d.id,'supplier',b.supplier,'number',b.number,
      'linkable',exists(select from qr_service.bill_progress(d.id) where remaining>0)
        and not exists(select from qr_service.bill_progress(d.id)
          where received>0 or closed>0 or quantity<>original_quantity)
        and not exists(select from qr_service.purchase_details where delivery=d.id),
      'lines',coalesce((select jsonb_agg(jsonb_build_object(
        'ingredient_id',r.ingredient_id,'quantity',r.remaining)) from (
          select i.id as ingredient_id, sum(greatest(0,a.remaining)) as remaining
          from qr_service.bill_progress(d.id) a
          join qr_service.ingredients i on i.venue=v and lower(i.name)=lower(b.lines->a.line->>'name')
            and i.unit=b.lines->a.line->>'unit'
          where a.remaining>0 group by i.id
        ) r),'[]')
    ) order by b.created_at desc)
      from qr_service.bill_deliveries d join qr_service.company_bills b on b.id=d.bill_id
      where d.venue=v and exists(select from qr_service.bill_progress(d.id) where remaining>0)
    ),'[]')
  );
end $$;

create function public.supplier_save(venue_slug text, supplier_id uuid, supplier_name text, contact_name text,
  contact_email text, payment_terms text, ingredient_ids uuid[], enabled boolean) returns uuid
language sql security invoker set search_path='' as $$ select qr_service.save_supplier($1,$2,$3,$4,$5,$6,$7,$8) $$;
create function public.supply_order(venue_slug text, supplier_id uuid, delivery_date date, lines jsonb, request_id uuid)
returns uuid language sql security invoker set search_path='' as $$ select qr_service.place_supply_order($1,$2,$3,$4,$5) $$;
create function public.supply_link(venue_slug text, purchase_id uuid, delivery_id uuid) returns void
language sql security invoker set search_path='' as $$ select qr_service.link_supply_delivery($1,$2,$3) $$;
create function public.procurement_overview(venue_slug text) returns jsonb
language sql security invoker set search_path='' as $$ select qr_service.procurement_overview($1) $$;
revoke execute on function qr_service.save_supplier, qr_service.place_supply_order, qr_service.link_supply_delivery,
  qr_service.linked_received, qr_service.guard_linked_purchase, qr_service.complete_linked_purchase,
  qr_service.procurement_overview, public.supplier_save, public.supply_order, public.supply_link,
  public.procurement_overview from public, anon, authenticated, service_role;
grant execute on function qr_service.save_supplier, qr_service.place_supply_order, qr_service.link_supply_delivery,
  qr_service.procurement_overview, public.supplier_save, public.supply_order, public.supply_link,
  public.procurement_overview to authenticated;
notify pgrst, 'reload schema';



revoke execute on function qr_service.consume_recipe() from public, anon, authenticated, service_role;
