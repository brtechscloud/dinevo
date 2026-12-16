-- Physical stock includes expired goods and goods in transit. Usable stock
-- excludes both, as well as central stores. Prices come from the lot.
create or replace function qr_service.operations_location(v uuid, starts_at timestamptz) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  stock_access boolean := qr_service.can_venue(v, 'stock');
  cost_access boolean := qr_service.can_venue(v, 'costs');
  finance_access boolean := qr_service.can_venue(v, 'finance');
  today date := qr_service.lot_today();
  result jsonb;
begin
  with visits as (
    select id from qr_service.visits where venue = v and closed_at >= starts_at and closed_at <= now()
  ), payments as (
    select coalesce(sum(p.amount_bani::numeric), 0) as revenue
    from qr_service.payments p join visits x on x.id = p.visit
  ), lines as (
    select coalesce(sum(i.quantity), 0) as portions,
      coalesce(sum(i.quantity) filter (where i.cost_bani is null), 0) as missing,
      sum(i.cost_bani::numeric) as known_cost,
      sum(i.unit_bani::numeric * i.quantity - i.cost_bani) filter (where i.cost_bani is not null) as known_margin
    from qr_service.orders o join visits x on x.id = o.visit
    join qr_service.order_items i on i.order_id = o.id where o.venue = v
  ), physical_lots as (
    select s.id as store_id, s.name as store_name, s.kind, i.id as ingredient_id,
      i.name, lower(btrim(i.name)) as grouping_name, i.unit, b.lot_id, b.quantity,
      l.expires_on, l.unit_bani
    from qr_service.lot_balances b join qr_service.stock_stores s on s.id = b.store_id and s.venue = v
    join qr_service.ingredients i on i.id = b.ingredient_id and i.venue = v
    join qr_service.stock_lots l on l.id = b.lot_id
    where b.quantity <> 0
    union all
    -- Transit belongs to the source until receipt. The source lot and price
    -- are captured at dispatch, even if the destination uses a different lot.
    select s.id, 'În tranzit'::text, 'transit'::text, i.id, i.name, lower(btrim(i.name)), i.unit,
      tlot.lot_id, tlot.quantity, l.expires_on, tlot.unit_bani
    from qr_service.stock_transfers t join qr_service.stock_stores s on s.id = t.source_store and s.venue = v
    join qr_service.stock_transfer_lots tlot on tlot.transfer_id = t.id
    join qr_service.ingredients i on i.id = tlot.source_ingredient and i.venue = v
    left join qr_service.stock_lots l on l.id = tlot.lot_id
    where t.status = 'transit' and tlot.quantity <> 0
  ), stock_rows as (
    select store_id, store_name, kind, ingredient_id, name, grouping_name, unit, sum(quantity) as quantity,
      coalesce(sum(quantity) filter (where expires_on < today), 0) as expired_quantity,
      coalesce(sum(quantity) filter (where expires_on between today and today + 7), 0) as expiring_quantity,
      case when bool_or(unit_bani is null) then null else round(sum(quantity * unit_bani)) end as value_bani
    from physical_lots group by store_id, store_name, kind, ingredient_id, name, grouping_name, unit
  ), consumption_parts as (
    -- New movements have the actual cost of each lot used. Older usage has
    -- only the unit cost recorded with the original usage snapshot.
    select m.ingredient_id, -m.delta as quantity, l.unit_bani
    from qr_service.lot_movements m join qr_service.ingredients i on i.id = m.ingredient_id and i.venue = v
    left join qr_service.stock_lots l on l.id = m.lot_id
    where m.kind = 'consumption' and m.recorded_at >= starts_at and m.recorded_at <= now()
    union all
    select u.ingredient_id, u.quantity, u.unit_bani
    from qr_service.ingredient_usage u join qr_service.ingredients i on i.id = u.ingredient_id and i.venue = v
    where u.recorded_at >= starts_at and u.recorded_at <= now() and not exists (
      select from qr_service.lot_movements m where m.kind = 'consumption'
        and m.ref = u.order_item and m.ingredient_id = u.ingredient_id
    )
  ), usage_rows as (
    select i.id as ingredient_id, i.name, i.unit, sum(u.quantity) as quantity,
      case when bool_or(u.unit_bani is null) then null else round(sum(u.quantity * u.unit_bani)) end as value_bani
    from consumption_parts u join qr_service.ingredients i on i.id = u.ingredient_id
    group by i.id, i.name, i.unit
  ), loss_rows as (
    select l.*, i.name, i.unit from qr_service.stock_losses l
    join qr_service.ingredients i on i.id = l.ingredient_id and i.venue = v
    where l.venue = v and l.recorded_at >= starts_at and l.recorded_at <= now()
  )
  select jsonb_build_object(
    'access', jsonb_build_object('stock', stock_access, 'costs', cost_access, 'finance', finance_access),
    'visits', (select count(*) from visits),
    'revenue_bani', case when finance_access then (select revenue::text from payments) end,
    'portions', (select portions from lines), 'missing_cost_portions',
      case when cost_access then (select missing from lines) end,
    'known_cost_bani', case when cost_access then (select case when missing = portions and portions > 0 then null
      else coalesce(known_cost, 0)::text end from lines) end,
    'known_margin_bani', case when cost_access and finance_access then (select case
      when missing = portions and portions > 0 then null else coalesce(known_margin, 0)::text end from lines) end,
    'stock_value_bani', case when stock_access and cost_access then (select case
      when coalesce(bool_or(value_bani is null), false) then null else coalesce(sum(value_bani), 0)::text end from stock_rows) end,
    'expiry', case when stock_access then (select jsonb_build_object(
      'expired_lots', count(distinct lot_id) filter (where quantity > 0 and expires_on < today),
      'expiring_lots', count(distinct lot_id) filter (where quantity > 0 and expires_on between today and today + 7)
    ) from physical_lots) end,
    'stock_rows', case when stock_access then coalesce((select jsonb_agg(jsonb_build_object(
      'store_id', store_id, 'store', store_name, 'kind', kind, 'ingredient_id', ingredient_id,
      'name', name, 'grouping_name', grouping_name, 'unit', unit, 'quantity', quantity::text,
      'expired_quantity', expired_quantity::text, 'expiring_quantity', expiring_quantity::text,
      'value_bani', case when cost_access then value_bani::text end
    ) order by store_name, name) from stock_rows), '[]'::jsonb) end,
    'ingredients', case when stock_access then coalesce((select jsonb_agg(jsonb_build_object(
      'id', id, 'name', name, 'unit', unit, 'stock', qr_service.usable_stock(id)::text
    ) order by name) from qr_service.ingredients where venue = v), '[]'::jsonb) end,
    'consumption', case when stock_access then coalesce((select jsonb_agg(jsonb_build_object(
      'ingredient_id', ingredient_id, 'name', name, 'unit', unit, 'quantity', quantity::text,
      'value_bani', case when cost_access then value_bani::text end
    ) order by name) from usage_rows), '[]'::jsonb) end,
    'consumption_value_bani', case when stock_access and cost_access then (select case
      when coalesce(bool_or(value_bani is null), false) then null else coalesce(sum(value_bani), 0)::text end from usage_rows) end,
    'loss_value_bani', case when stock_access and cost_access then (select case
      when coalesce(bool_or(unit_bani is null), false) then null
      else coalesce(round(sum(quantity * unit_bani)), 0)::text end from loss_rows) end,
    'losses', case when stock_access then coalesce((select jsonb_agg(jsonb_build_object(
      'id', request_id, 'name', name, 'unit', unit, 'quantity', quantity::text, 'reason', reason,
      'recorded_at', recorded_at, 'value_bani', case when cost_access then round(quantity * unit_bani)::text end
    ) order by recorded_at desc) from (select * from loss_rows order by recorded_at desc limit 30) recent), '[]'::jsonb) end
  ) into result;
  return result;
end;
$$;

-- Reuse the authorized procurement projection and change its stock input to
-- usable service stock. Suggestions must exclude expired and central goods.
alter function qr_service.procurement_overview(text) rename to procurement_overview_before_lots;
revoke execute on function qr_service.procurement_overview_before_lots(text) from public, anon, authenticated, service_role;
create function qr_service.procurement_overview(venue_slug text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  data jsonb := qr_service.procurement_overview_before_lots(venue_slug);
  ingredients jsonb;
begin
  select coalesce(jsonb_agg(item || jsonb_build_object('stock', qr_service.usable_stock((item->>'id')::uuid))
    order by item->>'name'), '[]'::jsonb) into ingredients
  from jsonb_array_elements(data->'ingredients') item;
  return jsonb_set(data, '{ingredients}', ingredients);
end;
$$;
create or replace function public.procurement_overview(venue_slug text) returns jsonb
language sql security invoker set search_path = '' as $$
  select qr_service.procurement_overview($1)
$$;
revoke execute on function qr_service.procurement_overview(text) from public, anon, authenticated, service_role;
grant execute on function qr_service.procurement_overview(text) to authenticated;
notify pgrst, 'reload schema';
