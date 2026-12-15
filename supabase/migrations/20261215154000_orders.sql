-- Routing belongs to the live catalog. After submission, tickets keep the
-- exact name, station, modifiers and full unit price that the guest ordered.
create table qr_service.product_routes (
  product_id uuid primary key references public.products on delete cascade,
  station text not null check (station in ('kitchen', 'bar')),
  modifiers jsonb not null default '[]' check (jsonb_array_length(modifiers) <= 30)
);

create table qr_service.cart_items (
  id uuid primary key default gen_random_uuid(),
  visit uuid not null references qr_service.visits on delete cascade,
  guest uuid not null references qr_service.guests on delete cascade,
  product_id uuid references public.products on delete set null,
  name text not null,
  quantity int not null check (quantity between 1 and 99),
  unit_bani int not null check (unit_bani > 0),
  modifiers jsonb not null default '[]',
  note text not null default '' check (length(note) <= 200),
  created_at timestamptz not null default now()
);
create index cart_by_visit on qr_service.cart_items (visit, guest);
create index cart_by_product on qr_service.cart_items (product_id);

-- A shared submission creates one order per guest. The caller's retry key
-- identifies the entire submission, even if its rows have left the cart.
create table qr_service.orders (
  id uuid primary key default gen_random_uuid(),
  venue uuid not null references public.menus on delete cascade,
  visit uuid not null references qr_service.visits on delete cascade,
  guest uuid references qr_service.guests on delete set null,
  submitted_by uuid references qr_service.guests on delete set null,
  request_id uuid,
  shared boolean not null default false,
  created_at timestamptz not null default now(),
  unique (visit, submitted_by, request_id, guest)
);
create index orders_by_venue on qr_service.orders (venue, created_at);
create index orders_by_guest on qr_service.orders (guest);

create table qr_service.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references qr_service.orders on delete cascade,
  product_id uuid references public.products on delete set null,
  name text not null,
  quantity int not null check (quantity > 0),
  unit_bani int not null check (unit_bani > 0),
  modifiers jsonb not null default '[]',
  note text not null default '' check (length(note) <= 200),
  station text not null check (station in ('kitchen', 'bar')),
  status text not null default 'queued' check (status in ('queued', 'preparing', 'ready', 'served')),
  created_at timestamptz not null default now(),
  preparing_at timestamptz,
  ready_at timestamptz,
  served_at timestamptz
);
create index items_by_order on qr_service.order_items (order_id);
create index items_by_product on qr_service.order_items (product_id);

create table qr_service.payments (
  id uuid primary key default gen_random_uuid(),
  visit uuid not null references qr_service.visits on delete cascade,
  amount_bani int not null check (amount_bani > 0),
  tip_bani int not null default 0 check (tip_bani >= 0),
  method text not null check (method in ('cash', 'card', 'room')),
  created_at timestamptz not null default now(),
  recorded_by uuid default auth.uid() references auth.users on delete set null,
  request_id uuid not null,
  unique (visit, request_id)
);

alter table qr_service.product_routes enable row level security;
alter table qr_service.cart_items enable row level security;
alter table qr_service.orders enable row level security;
alter table qr_service.order_items enable row level security;
alter table qr_service.payments enable row level security;

-- A deleted product remains visible as a stale line. Renamed or repriced
-- selections must be removed and re-added before they can be submitted.
create view qr_service.cart_lines with (security_invoker = true) as
select c.*, coalesce(r.station, 'kitchen') as station,
  coalesce(p.available and p.name = c.name
    and coalesce(r.modifiers, '[]') @> c.modifiers
    and p.price_bani + (
      select coalesce(sum((m->>'price_bani')::int), 0)
      from jsonb_array_elements(c.modifiers) m
    ) = c.unit_bani, false) as valid
from qr_service.cart_items c
join qr_service.visits v on v.id = c.visit
left join public.products p on p.id = c.product_id and p.menu_id = v.venue
left join qr_service.product_routes r on r.product_id = p.id;

revoke all on qr_service.product_routes, qr_service.cart_items, qr_service.cart_lines,
  qr_service.orders, qr_service.order_items, qr_service.payments
  from public, anon, authenticated, service_role;

create function qr_service.order_options(venue_slug text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', p.id, 'name', p.name, 'station', coalesce(r.station, 'kitchen'),
    'modifiers', coalesce(r.modifiers, '[]')
  ) order by p.position, p.id), '[]')
  from public.menus m join public.products p on p.menu_id = m.id
  left join qr_service.product_routes r on r.product_id = p.id
  where m.slug = venue_slug;
$$;

create function qr_service.set_routing(pid uuid, target text, options jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  venue_id uuid;
  entry jsonb;
  option_id uuid;
  label text;
  normalized jsonb := '[]';
begin
  -- The product row is the common lock for price, availability and routing.
  select p.menu_id into venue_id from public.products p
  where p.id = pid and p.menu_id = qr_menu_internal.my_menu_id() for update;
  if not found then raise insufficient_privilege; end if;
  if target is null or target not in ('kitchen', 'bar')
    or jsonb_typeof(options) is distinct from 'array' then
    raise invalid_parameter_value;
  end if;
  if jsonb_array_length(options) > 30 then raise invalid_parameter_value; end if;
  for entry in select value from jsonb_array_elements(options) loop
    label := btrim(entry->>'name');
    if jsonb_typeof(entry->'name') is distinct from 'string'
      or label !~ '[^[:space:]]' or length(label) > 60
      or jsonb_typeof(entry->'price_bani') is distinct from 'number'
      or entry->>'price_bani' !~ '^[0-9]{1,6}$' then
      raise invalid_parameter_value;
    end if;
    option_id := coalesce((entry->>'id')::uuid, gen_random_uuid());
    if exists (select from jsonb_array_elements(normalized) m
      where lower(m->>'name') = lower(label) or (m->>'id')::uuid = option_id) then
      raise invalid_parameter_value;
    end if;
    normalized := normalized || jsonb_build_object(
      'id', option_id, 'name', label, 'price_bani', (entry->>'price_bani')::int
    );
  end loop;
  insert into qr_service.product_routes (product_id, station, modifiers)
  values (pid, target, normalized) on conflict (product_id)
  do update set station = excluded.station, modifiers = excluded.modifiers;
  perform qr_service.touch(venue_id);
exception when invalid_text_representation then raise invalid_parameter_value;
end;
$$;

-- Every cart, checkout and payment change serializes on the visit row. A
-- close that won the lock invalidates later writes, even with a once-valid key.
create function qr_service.lock_guest_visit(token text) returns qr_service.visits
language plpgsql set search_path = '' as $$
declare
  session_row qr_service.visits;
  visit_id uuid := qr_service.guest_visit(token);
begin
  select v.* into session_row from qr_service.visits v
  where v.id = visit_id and v.closed_at is null for update;
  if not found then raise insufficient_privilege; end if;
  return session_row;
end;
$$;

create function qr_service.add_cart_item(
  token text, pid uuid, qty int, selections uuid[], comment_text text
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v qr_service.visits := qr_service.lock_guest_visit(token);
  member uuid := qr_service.guest_id(token);
  product public.products;
  chosen jsonb;
  extra int;
  result uuid;
begin
  if qty is null or qty not between 1 and 99 or selections is null
    or cardinality(selections) > 30 or length(btrim(comment_text)) > 200 then
    raise invalid_parameter_value;
  end if;
  select p.* into product from public.products p
  where p.id = pid and p.menu_id = v.venue and p.available for share;
  if not found then raise serialization_failure; end if;

  select coalesce(jsonb_agg(m order by idx), '[]'), coalesce(sum((m->>'price_bani')::int), 0)
  into chosen, extra
  from qr_service.product_routes r
  cross join lateral jsonb_array_elements(r.modifiers) with ordinality as options(m, idx)
  where r.product_id = pid and (m->>'id')::uuid = any(selections);
  -- Also rejects duplicate ids, nulls and options from other products.
  if jsonb_array_length(chosen) <> cardinality(selections) then raise invalid_parameter_value; end if;

  insert into qr_service.cart_items (visit, guest, product_id, name, quantity, unit_bani, modifiers, note)
  values (v.id, member, pid, product.name, qty, product.price_bani + extra, chosen,
          coalesce(btrim(comment_text), ''))
  returning id into result;
  perform qr_service.touch(v.venue);
  return result;
end;
$$;

create function qr_service.set_cart_quantity(token text, line_id uuid, qty int) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v qr_service.visits := qr_service.lock_guest_visit(token);
  member uuid := qr_service.guest_id(token);
begin
  if qty is null or qty not between 0 and 99 then raise invalid_parameter_value; end if;
  if qty = 0 then
    delete from qr_service.cart_items where id = line_id and visit = v.id and guest = member;
  else
    update qr_service.cart_items set quantity = qty
    where id = line_id and visit = v.id and guest = member;
  end if;
  if not found then raise serialization_failure; end if;
  perform qr_service.touch(v.venue);
end;
$$;

create function qr_service.place_order(
  token text, whole_cart boolean, retry_key uuid, expected_cart jsonb
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v qr_service.visits := qr_service.lock_guest_visit(token);
  member uuid := qr_service.guest_id(token);
  previous_scope boolean;
  actual_cart jsonb;
begin
  if retry_key is null or whole_cart is null then raise invalid_parameter_value; end if;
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

  insert into qr_service.orders (venue, visit, guest, submitted_by, request_id, shared)
  select distinct v.venue, v.id, c.guest, member, retry_key, whole_cart
  from qr_service.cart_items c where c.visit = v.id and (whole_cart or c.guest = member);

  insert into qr_service.order_items (order_id, product_id, name, quantity, unit_bani, modifiers, note, station)
  select o.id, c.product_id, c.name, c.quantity, c.unit_bani, c.modifiers, c.note, c.station
  from qr_service.cart_lines c join qr_service.orders o on o.visit = c.visit and o.guest = c.guest
  where c.visit = v.id and o.submitted_by = member and o.request_id = retry_key
  order by c.created_at, c.id;

  delete from qr_service.cart_items c where c.visit = v.id and (whole_cart or c.guest = member);
  perform qr_service.touch(v.venue);
end;
$$;

-- Use the same calculation for display, admitting a payment and closing the
-- visit. Tips are not part of the price of an order or the remaining balance.
create function qr_service.balance(vid uuid)
returns table(total_bani bigint, paid_bani bigint, due_bani bigint, tip_bani bigint)
language sql stable set search_path = '' as $$
  select total, paid, total - paid, tips
  from (
    select coalesce(sum(i.quantity::bigint * i.unit_bani), 0)::bigint as total
    from qr_service.orders o join qr_service.order_items i on i.order_id = o.id
    where o.visit = vid
  ) sales cross join (
    select coalesce(sum(p.amount_bani), 0) as paid, coalesce(sum(p.tip_bani), 0) as tips
    from qr_service.payments p where p.visit = vid
  ) receipts;
$$;

create function qr_service.bill(vid uuid, with_receipts boolean) returns jsonb
language sql stable set search_path = '' as $$
  select to_jsonb(b) || jsonb_build_object('payments', coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', p.id, 'amount_bani', p.amount_bani, 'tip_bani', p.tip_bani,
      'method', p.method, 'created_at', p.created_at
    ) order by p.created_at, p.id)
    from qr_service.payments p where p.visit = vid and with_receipts
  ), '[]'))
  from qr_service.balance(vid) b;
$$;

-- Explicit projections keep guest identity, payment references and private
-- operational data (e.g. recipe cost) out of ticket and guest responses.
create function qr_service.tickets(venue_id uuid, vid uuid, member uuid) returns jsonb
language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', i.id, 'order_id', o.id, 'visit_id', v.id, 'point_label', v.point_label,
    'name', i.name, 'quantity', i.quantity, 'unit_bani', i.unit_bani, 'modifiers', i.modifiers,
    'note', i.note, 'station', i.station, 'status', i.status,
    'created_at', i.created_at, 'ready_at', i.ready_at, 'mine', coalesce(member = o.guest, false)
  ) order by i.created_at, o.id, i.id), '[]')
  from qr_service.visits v join qr_service.orders o on o.visit = v.id and o.venue = v.venue
  join qr_service.order_items i on i.order_id = o.id
  where v.venue = venue_id and v.closed_at is null and (vid is null or v.id = vid);
$$;

create function qr_service.guest_order_state(token text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  g qr_service.guests := qr_service.active_guest(token);
  venue_id uuid;
begin
  select venue into strict venue_id from qr_service.visits where id = g.visit;
  return jsonb_build_object(
    'visit_id', g.visit,
    'cart', coalesce((select jsonb_agg(jsonb_build_object(
      'id', c.id, 'product_id', c.product_id, 'name', c.name, 'quantity', c.quantity,
      'unit_bani', c.unit_bani, 'modifiers', c.modifiers, 'note', c.note,
      'mine', g.id = c.guest, 'valid', c.valid
    ) order by c.created_at, c.id) from qr_service.cart_lines c where c.visit = g.visit), '[]'),
    'items', qr_service.tickets(venue_id, g.visit, g.id),
    'bill', qr_service.bill(g.visit, false)
  );
end;
$$;

create function qr_service.kitchen_orders(venue_slug text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select qr_service.tickets(qr_service.require_venue(venue_slug), null, null);
$$;

create function qr_service.visit_bill(vid uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  venue_id uuid;
begin
  select qr_service.require_venue(m.slug) into venue_id
  from qr_service.visits v join public.menus m on m.id = v.venue
  where v.id = vid and v.closed_at is null;
  if not found then raise serialization_failure; end if;
  return jsonb_build_object(
    'items', qr_service.tickets(venue_id, vid, null),
    'bill', qr_service.bill(vid, true),
    'cart_count', (select count(*) from qr_service.cart_items c where c.visit = vid)
  );
end;
$$;

create function qr_service.advance_item(line_id uuid, target text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  venue_id uuid;
  vid uuid;
begin
  select qr_service.require_venue(m.slug), o.visit into venue_id, vid
  from qr_service.order_items i join qr_service.orders o on o.id = i.order_id
  join public.menus m on m.id = o.venue where i.id = line_id;
  if not found then raise serialization_failure; end if;
  perform qr_service.floor_operator(venue_id);
  perform from qr_service.visits v
  where v.id = vid and v.venue = venue_id and v.closed_at is null for update;
  if not found then raise serialization_failure; end if;

  update qr_service.order_items set status = target,
    preparing_at = case when target = 'preparing' then clock_timestamp() else preparing_at end,
    ready_at = case when target = 'ready' then clock_timestamp() else ready_at end,
    served_at = case when target = 'served' then clock_timestamp() else served_at end
  where id = line_id and (
    (status = 'queued' and target = 'preparing') or
    (status = 'preparing' and target = 'ready') or
    (status = 'ready' and target = 'served')
  );
  if not found then raise serialization_failure; end if;
  perform qr_service.touch(venue_id);
end;
$$;

-- Only an owner or a waiter on shift may collect funds or clear an abandoned
-- cart. Take the shift lock before the visit lock, just like close_visit.
create function qr_service.lock_cashier_visit(vid uuid) returns qr_service.visits
language plpgsql set search_path = '' as $$
declare
  venue_id uuid;
  v qr_service.visits;
begin
  select venue into venue_id from qr_service.visits where id = vid;
  if not found then raise serialization_failure; end if;
  perform qr_service.floor_operator(venue_id);
  select * into v from qr_service.visits
  where id = vid and venue = venue_id and closed_at is null for update;
  if not found then raise serialization_failure; end if;
  return v;
end;
$$;

create function qr_service.clear_visit_cart(vid uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v qr_service.visits := qr_service.lock_cashier_visit(vid);
begin
  delete from qr_service.cart_items where visit = v.id;
  perform qr_service.touch(v.venue);
end;
$$;

create function qr_service.record_payment(
  vid uuid, amount int, tip int, payment_method text, retry_key uuid
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v qr_service.visits := qr_service.lock_cashier_visit(vid);
  receipt qr_service.payments;
begin
  if retry_key is null or amount is null or amount <= 0 or tip is null or tip < 0
    or payment_method is null or payment_method not in ('cash', 'card', 'room')
    or (payment_method = 'room' and v.point_kind <> 'room') then
    raise invalid_parameter_value;
  end if;

  select * into receipt from qr_service.payments where visit = v.id and request_id = retry_key;
  if found then
    if receipt.recorded_by is distinct from auth.uid() or receipt.amount_bani <> amount
      or receipt.tip_bani <> tip or receipt.method <> payment_method then
      raise serialization_failure;
    end if;
    return;
  end if;
  if amount > (select due_bani from qr_service.balance(v.id)) then
    raise serialization_failure;
  end if;
  insert into qr_service.payments (visit, amount_bani, tip_bani, method, request_id)
  values (v.id, amount, tip, payment_method, retry_key);
  perform qr_service.touch(v.venue);
end;
$$;

create function qr_service.check_visit_settled() returns trigger
language plpgsql set search_path = '' as $$
begin
  if exists (select from qr_service.cart_items where visit = old.id) then
    raise foreign_key_violation using message = 'cart_not_empty';
  end if;
  if exists (select from qr_service.orders o join qr_service.order_items i on i.order_id = o.id
    where o.visit = old.id and i.status <> 'served') then
    raise foreign_key_violation using message = 'orders_unfinished';
  end if;
  if (select due_bani from qr_service.balance(old.id)) <> 0 then
    raise foreign_key_violation using message = 'bill_unpaid';
  end if;
  return new;
end;
$$;
create trigger check_visit_settled before update of closed_at on qr_service.visits
  for each row when (old.closed_at is null and new.closed_at is not null)
  execute function qr_service.check_visit_settled();

create function public.order_options(venue_slug text) returns jsonb
language sql stable set search_path = '' as $$ select qr_service.order_options($1) $$;
create function public.set_routing(product_id uuid, station_name text, modifiers jsonb) returns void
language sql set search_path = '' as $$ select qr_service.set_routing($1, $2, $3) $$;

create function public.guest_order_state(guest_key text) returns jsonb
language sql stable set search_path = '' as $$ select qr_service.guest_order_state($1) $$;
create function public.add_cart_item(
  guest_key text, product_id uuid, quantity int, modifier_ids uuid[], note text
) returns uuid language sql set search_path = ''
as $$ select qr_service.add_cart_item($1, $2, $3, $4, $5) $$;
create function public.set_cart_quantity(guest_key text, item_id uuid, quantity int) returns void
language sql set search_path = '' as $$ select qr_service.set_cart_quantity($1, $2, $3) $$;
create function public.place_order(
  guest_key text, shared boolean, request_id uuid, expected_cart jsonb
) returns void language sql set search_path = '' as $$ select qr_service.place_order($1, $2, $3, $4) $$;

create function public.kitchen_orders(venue_slug text) returns jsonb
language sql stable set search_path = '' as $$ select qr_service.kitchen_orders($1) $$;
create function public.advance_item(item_id uuid, next_status text) returns void
language sql set search_path = '' as $$ select qr_service.advance_item($1, $2) $$;
create function public.visit_bill(visit_id uuid) returns jsonb
language sql stable set search_path = '' as $$ select qr_service.visit_bill($1) $$;
create function public.clear_visit_cart(visit_id uuid) returns void
language sql set search_path = '' as $$ select qr_service.clear_visit_cart($1) $$;
create function public.record_payment(
  visit_id uuid, amount_bani int, tip_bani int, method text, request_id uuid
) returns void language sql set search_path = ''
as $$ select qr_service.record_payment($1, $2, $3, $4, $5) $$;

revoke execute on function qr_service.lock_guest_visit, qr_service.lock_cashier_visit,
  qr_service.balance, qr_service.bill, qr_service.tickets, qr_service.check_visit_settled,
  qr_service.order_options, qr_service.set_routing, qr_service.guest_order_state,
  qr_service.add_cart_item, qr_service.set_cart_quantity, qr_service.place_order,
  qr_service.kitchen_orders, qr_service.advance_item, qr_service.visit_bill,
  qr_service.clear_visit_cart, qr_service.record_payment,
  public.order_options, public.set_routing, public.guest_order_state,
  public.add_cart_item, public.set_cart_quantity, public.place_order,
  public.kitchen_orders, public.advance_item, public.visit_bill,
  public.clear_visit_cart, public.record_payment
  from public, anon, authenticated, service_role;

grant execute on function qr_service.order_options, qr_service.guest_order_state,
  qr_service.add_cart_item, qr_service.set_cart_quantity, qr_service.place_order,
  public.order_options, public.guest_order_state, public.add_cart_item,
  public.set_cart_quantity, public.place_order to anon, authenticated;
grant execute on function qr_service.set_routing, qr_service.kitchen_orders,
  qr_service.advance_item, qr_service.visit_bill, qr_service.clear_visit_cart,
  qr_service.record_payment, public.set_routing, public.kitchen_orders,
  public.advance_item, public.visit_bill, public.clear_visit_cart, public.record_payment
  to authenticated;

notify pgrst, 'reload schema';
