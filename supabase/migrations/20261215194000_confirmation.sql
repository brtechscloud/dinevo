-- Confirmed cart snapshots wait for staff separately from accepted sales.
-- Existing tickets and imported deliveries remain accepted, with no submission.
create table qr_service.submissions (
  id uuid primary key default gen_random_uuid(),
  venue uuid not null references public.menus on delete cascade,
  visit uuid not null references qr_service.visits on delete cascade,
  submitted_by uuid not null references qr_service.guests on delete cascade,
  request_id uuid not null,
  shared boolean not null,
  created_at timestamptz not null default now(),
  lines jsonb not null check (jsonb_array_length(lines) > 0),
  status text not null default 'pending' check (status in ('pending','accepted','rejected')),
  reason text,
  decided_at timestamptz,
  decided_by uuid references auth.users on delete set null,
  unique (visit, submitted_by, request_id)
);
create index pending_by_venue on qr_service.submissions(venue, created_at) where status = 'pending';
alter table qr_service.submissions enable row level security;
revoke all on qr_service.submissions from public, anon, authenticated, service_role;
alter table qr_service.orders
  add column submission_id uuid references qr_service.submissions on delete set null,
  add unique (submission_id, guest);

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
    having bool_or(p.auto_stock) and sum(r.quantity * c.quantity) > i.stock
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

create function qr_service.decide_order(submission uuid, approved boolean, explanation text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  vid uuid;
  v qr_service.visits;
  s qr_service.submissions;
  response text := case when approved then 'accepted' else 'rejected' end;
  refusal text := nullif(btrim(explanation), '');
begin
  if approved is null or (approved and refusal is not null)
    or (not approved and (refusal is null or refusal !~ '[^[:space:]]' or length(refusal) > 200))
  then raise invalid_parameter_value; end if;

  select visit into vid from qr_service.submissions where id = submission;
  if not found then raise insufficient_privilege; end if;
  -- Same shift and visit locks as collection and close, then the pending row.
  v := qr_service.lock_cashier_visit(vid);
  select * into s from qr_service.submissions
    where id = submission and visit = v.id and venue = v.venue for update;
  if not found then raise serialization_failure; end if;
  if s.status <> 'pending' then
    if s.decided_by = auth.uid() and s.status = response and s.reason is not distinct from refusal
      then return; end if;
    raise serialization_failure;
  end if;

  if approved then
    -- Keep confirmed prices, modifiers and routing. A removed or unavailable
    -- product must be refused explicitly instead of silently substituting it.
    perform p.id from jsonb_array_elements(s.lines) l
    join public.products p on p.id = (l->>'product_id')::uuid and p.menu_id = v.venue
    order by p.id for share of p;
    if exists (
      select from jsonb_array_elements(s.lines) l
      left join public.products p on p.id = (l->>'product_id')::uuid and p.menu_id = v.venue
      where p.available is not true
    ) then raise exception 'Produs indisponibil.' using errcode = 'PT409'; end if;

    insert into qr_service.orders (venue, visit, guest, submitted_by, request_id, shared, submission_id)
    select distinct v.venue, v.id, (l->>'guest')::uuid, s.submitted_by, s.request_id, s.shared, s.id
    from jsonb_array_elements(s.lines) l;

    -- One insert for the whole party. The stock trigger sees every line
    -- together and any shortage rolls back all tickets and the decision.
    insert into qr_service.order_items (order_id, product_id, name, quantity, unit_bani, modifiers, note, station)
    select o.id, l.product_id, l.name, l.quantity, l.unit_bani, l.modifiers, l.note, l.station
    from jsonb_to_recordset(s.lines) l(guest uuid, product_id uuid, name text, quantity int,
                                      unit_bani int, modifiers jsonb, note text, station text)
    join qr_service.orders o on o.submission_id = s.id and o.guest = l.guest;
  end if;

  update qr_service.submissions set status = response, reason = refusal,
    decided_at = clock_timestamp(), decided_by = auth.uid() where id = s.id;
  perform qr_service.touch(v.venue);
end;
$$;

-- The guest token limits the view to the open visit. A staff view spans
-- the authorized location but only shows the pending queue.
create function qr_service.submission_list(venue_id uuid, vid uuid, member uuid) returns jsonb
language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', s.id, 'visit_id', v.id, 'point_label', v.point_label, 'created_at', s.created_at,
    'shared', s.shared, 'status', s.status, 'reason', s.reason,
    'mine', coalesce(s.submitted_by = member, false),
    'request_id', case when s.submitted_by = member then s.request_id end,
    'items', (
      select jsonb_agg(jsonb_build_object(
        'name', l.item->'name', 'quantity', l.item->'quantity', 'unit_bani', l.item->'unit_bani',
        'modifiers', l.item->'modifiers', 'note', l.item->'note', 'station', l.item->'station',
        'mine', coalesce((l.item->>'guest')::uuid = member, false)
      ) order by l.idx)
      from jsonb_array_elements(s.lines) with ordinality as l(item, idx)
    )
  ) order by s.created_at, s.id), '[]')
  from qr_service.submissions s join qr_service.visits v on v.id = s.visit and v.venue = s.venue
  where s.venue = venue_id and v.closed_at is null
    and ((vid is null and s.status = 'pending') or s.visit = vid);
$$;

create function qr_service.pending_orders(venue_slug text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select qr_service.submission_list(qr_service.require_venue($1), null, null)
$$;

create function qr_service.pending_count(venue_slug text) returns bigint
language plpgsql stable security definer set search_path = '' as $$
declare
  v uuid := qr_service.require_venue(venue_slug);
begin
  return (select count(*) from qr_service.submissions where venue = v and status = 'pending');
end;
$$;

create or replace function qr_service.tickets(venue_id uuid, vid uuid, member uuid) returns jsonb
language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', i.id, 'order_id', o.id, 'submission_id', o.submission_id, 'visit_id', v.id, 'point_label', v.point_label,
    'name', i.name, 'quantity', i.quantity, 'unit_bani', i.unit_bani, 'modifiers', i.modifiers,
    'note', i.note, 'station', i.station, 'status', i.status,
    'created_at', i.created_at, 'ready_at', i.ready_at, 'mine', coalesce(member = o.guest, false)
  ) order by i.created_at, o.id, i.id), '[]')
  from qr_service.visits v join qr_service.orders o on o.visit = v.id and o.venue = v.venue
  join qr_service.order_items i on i.order_id = o.id
  where v.venue = venue_id and v.closed_at is null and (vid is null or v.id = vid);
$$;

create or replace function qr_service.guest_order_state(token text) returns jsonb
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
    'submissions', qr_service.submission_list(venue_id, g.visit, g.id),
    'items', qr_service.tickets(venue_id, g.visit, g.id),
    'bill', qr_service.bill(g.visit, false)
  );
end;
$$;

create or replace function qr_service.visit_bill(vid uuid) returns jsonb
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
    'pending_count', (select count(*) from qr_service.submissions s where s.visit = vid and s.status = 'pending'),
    'cart_count', (select count(*) from qr_service.cart_items c where c.visit = vid)
  );
end;
$$;

create or replace function qr_service.check_visit_settled() returns trigger
language plpgsql set search_path = '' as $$
begin
  if exists (select from qr_service.submissions where visit = old.id and status = 'pending') then
    raise foreign_key_violation using message = 'orders_pending';
  end if;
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

create or replace function public.service_board(venue_slug text) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select qr_service.board($1) || jsonb_build_object(
    'tickets', qr_service.board_tickets($1), 'pending_orders', qr_service.pending_count($1)
  ) || qr_service.booking_board($1)
$$;

create function public.pending_orders(venue_slug text) returns jsonb
language sql stable security invoker set search_path = '' as $$ select qr_service.pending_orders($1) $$;
create function public.decide_order(order_id uuid, accept boolean, reason text) returns void
language sql security invoker set search_path = '' as $$ select qr_service.decide_order($1,$2,$3) $$;

revoke execute on function qr_service.submission_list, qr_service.pending_orders,
  qr_service.pending_count, qr_service.decide_order, public.pending_orders, public.decide_order
  from public, anon, authenticated, service_role;
grant execute on function qr_service.pending_orders, qr_service.pending_count, qr_service.decide_order,
  public.pending_orders, public.decide_order to authenticated;

notify pgrst, 'reload schema';
