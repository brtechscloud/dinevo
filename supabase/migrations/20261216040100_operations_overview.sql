-- A report is a snapshot of authorized locations. Payments, order lines and
-- stock movements are aggregated separately to avoid multiplying amounts.
create function qr_service.operations_location(v uuid, starts_at timestamptz) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  stock_access boolean := qr_service.can_venue(v, 'stock');
  cost_access boolean := qr_service.can_venue(v, 'costs');
  finance_access boolean := qr_service.can_venue(v, 'finance');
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
  ), store_rows as (
    select s.id as store_id, s.name as store_name, s.kind, i.id as ingredient_id,
      i.name, lower(btrim(i.name)) as grouping_name, i.unit, b.quantity,
      case when b.quantity = 0 then 0 when i.unit_bani is not null
        then round(b.quantity * i.unit_bani) end as value_bani
    from qr_service.stock_store_balances b
    join qr_service.stock_stores s on s.id = b.store_id and s.venue = v
    join qr_service.ingredients i on i.id = b.ingredient_id and i.venue = v
    where b.quantity <> 0
  ), transit_rows as (
    -- In-transit goods belong to the source until receipt. Destination stock
    -- only increases on receipt, so the same goods appear exactly once.
    select s.id as store_id, 'În tranzit'::text as store_name, 'transit'::text as kind,
      i.id as ingredient_id, i.name, lower(btrim(i.name)) as grouping_name, i.unit,
      sum(l.quantity) as quantity,
      case when bool_or(l.source_unit_bani is null) then null
        else sum(round(l.quantity * l.source_unit_bani)) end as value_bani
    from qr_service.stock_transfers t
    join qr_service.stock_stores s on s.id = t.source_store and s.venue = v
    join qr_service.stock_transfer_lines l on l.transfer_id = t.id
    join qr_service.ingredients i on i.id = l.source_ingredient and i.venue = v
    where t.status = 'transit'
    group by s.id, i.id, i.name, i.unit
  ), stock_rows as (
    select * from store_rows union all select * from transit_rows
  ), usage_rows as (
    select i.id as ingredient_id, i.name, i.unit, sum(u.quantity) as quantity,
      case when bool_or(u.unit_bani is null) then null
        else sum(round(u.quantity * u.unit_bani)) end as value_bani
    from qr_service.ingredient_usage u join qr_service.ingredients i on i.id = u.ingredient_id and i.venue = v
    where u.recorded_at >= starts_at and u.recorded_at <= now()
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
    'stock_rows', case when stock_access then coalesce((select jsonb_agg(jsonb_build_object(
      'store_id', store_id, 'store', store_name, 'kind', kind, 'ingredient_id', ingredient_id,
      'name', name, 'grouping_name', grouping_name, 'unit', unit, 'quantity', quantity::text,
      'value_bani', case when cost_access then value_bani::text end
    ) order by store_name, name) from stock_rows), '[]'::jsonb) end,
    'ingredients', case when stock_access then coalesce((select jsonb_agg(jsonb_build_object(
      'id', id, 'name', name, 'unit', unit, 'stock', stock::text
    ) order by name) from qr_service.ingredients where venue = v), '[]'::jsonb) end,
    'consumption', case when stock_access then coalesce((select jsonb_agg(jsonb_build_object(
      'ingredient_id', ingredient_id, 'name', name, 'unit', unit, 'quantity', quantity::text,
      'value_bani', case when cost_access then value_bani::text end
    ) order by name) from usage_rows), '[]'::jsonb) end,
    'consumption_value_bani', case when stock_access and cost_access then (select case
      when coalesce(bool_or(value_bani is null), false) then null else coalesce(sum(value_bani), 0)::text end from usage_rows) end,
    'loss_value_bani', case when stock_access and cost_access then (select case
      when coalesce(bool_or(unit_bani is null), false) then null
      else coalesce(sum(round(quantity * unit_bani)), 0)::text end from loss_rows) end,
    'losses', case when stock_access then coalesce((select jsonb_agg(jsonb_build_object(
      'id', request_id, 'name', name, 'unit', unit, 'quantity', quantity::text, 'reason', reason,
      'recorded_at', recorded_at, 'value_bani', case when cost_access then round(quantity * unit_bani)::text end
    ) order by recorded_at desc) from (select * from loss_rows order by recorded_at desc limit 30) recent), '[]'::jsonb) end
  ) into result;
  return result;
end;
$$;

create function qr_service.operations_overview(venue_slug text, company_id uuid, span_days integer)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  anchor uuid := qr_service.require_capability(venue_slug, 'reports');
  starts_at timestamptz;
begin
  if $3 is null or $3 not in (1, 7, 30, 90) then raise invalid_parameter_value; end if;
  starts_at := ((now() at time zone 'Europe/Bucharest')::date + 1 - $3)::timestamp at time zone 'Europe/Bucharest';
  return (
    with allowed as (
      select m.id, m.slug, m.name, f.id as company_id, f.name as company_name
      from public.menus m left join qr_service.company_venues cv on cv.venue = m.id
      left join qr_service.fiscal_companies f on f.id = cv.company and f.owner_id = m.owner_id
      where qr_service.can_venue(m.id, 'reports')
    ), companies as (
      select distinct a.company_id as id, a.company_name as name from allowed a where a.company_id is not null
    )
    select jsonb_build_object(
      'starts_at', starts_at,
      'companies', coalesce((select jsonb_agg(c order by c.name, c.id) from companies c), '[]'::jsonb),
      'locations', coalesce((select jsonb_agg(jsonb_build_object(
        'id', a.id, 'slug', a.slug, 'name', a.name, 'company_id', a.company_id,
        'company_name', a.company_name, 'metrics', qr_service.operations_location(a.id, starts_at)
      ) order by a.name, a.slug) from allowed a where $2 is null or a.company_id = $2), '[]'::jsonb)
    )
  );
end;
$$;

create function public.operations_overview(venue_slug text, company_id uuid default null, span_days integer default 7)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select qr_service.operations_overview($1,$2,$3)
$$;
revoke execute on function qr_service.operations_location, qr_service.operations_overview, public.operations_overview
  from public, anon, authenticated, service_role;
-- The helper is deliberately private. The public wrapper invokes the checked RPC.
grant execute on function qr_service.operations_overview, public.operations_overview to authenticated;
notify pgrst, 'reload schema';
