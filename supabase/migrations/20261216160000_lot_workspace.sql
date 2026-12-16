-- Keep quantities, movement history and transit in a single location snapshot.
create function qr_service.lot_workspace(venue_slug text) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare
  v uuid := qr_service.require_capability(venue_slug,'stock');
  show_costs boolean := qr_service.can_venue(v,'costs');
begin
  return jsonb_build_object(
    'today',qr_service.lot_today(),
    'costs',show_costs,
    'permissions',jsonb_build_object('stock',true,'loss',true),
    'stores',coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'name',s.name,'kind',s.kind) order by s.name)
      from qr_service.stock_stores s where s.venue=v),'[]'),
    'ingredients',coalesce((select jsonb_agg(jsonb_build_object('id',i.id,'name',i.name,'unit',i.unit) order by i.name)
      from qr_service.ingredients i where i.venue=v),'[]'),
    'balances',coalesce((select jsonb_agg(jsonb_build_object(
        'store_id',b.store_id,'ingredient_id',b.ingredient_id,'lot_id',b.lot_id,
        'quantity',b.quantity,'revision',b.revision,'lot_code',l.lot_code,
        'expires_on',l.expires_on,'received_on',l.received_on,
        'unit_bani',case when show_costs then l.unit_bani end,
        'origin',l.origin,'document',l.document,'supplier',l.supplier)
        order by l.expires_on nulls last,l.received_on,l.id,s.name)
      from qr_service.lot_balances b join qr_service.stock_lots l on l.id=b.lot_id
      join qr_service.stock_stores s on s.id=b.store_id where s.venue=v),'[]'),
    -- A split can span venues. Only expose quantities that the caller can
    -- independently read, never another venue's ledger or costs.
    'other_stores',coalesce((select jsonb_agg(jsonb_build_object(
        'lot_id',b.lot_id,'store_id',s.id,'label',m.name||' · '||s.name,'quantity',b.quantity)
        order by m.name,s.name)
      from qr_service.lot_balances b join qr_service.stock_stores s on s.id=b.store_id
      join public.menus m on m.id=s.venue
      where s.venue<>v and b.quantity>0 and qr_service.can_venue(s.venue,'stock')
        and exists(select from qr_service.lot_balances local_balance
          join qr_service.stock_stores local_store on local_store.id=local_balance.store_id
          where local_balance.lot_id=b.lot_id and local_store.venue=v)),'[]'),
    'movements',coalesce((select jsonb_agg(jsonb_build_object(
        'store_id',m.store_id,'ingredient_id',m.ingredient_id,'lot_id',m.lot_id,
        'kind',m.kind,'ref',m.ref,'delta',m.delta,'balance',m.balance,'reason',m.reason,
        'recorded_at',m.recorded_at,'actor_name',m.actor_label) order by m.recorded_at desc,m.id)
      from qr_service.lot_movements m join qr_service.stock_stores s on s.id=m.store_id where s.venue=v),'[]'),
    'transit',coalesce((select jsonb_agg(jsonb_build_object(
        'store_id',s.id,'destination',m.name||' · '||d.name,'lot_id',x.lot_id,
        'ingredient_id',x.source_ingredient,'quantity',x.quantity,'ref',t.id,'created_at',t.created_at)
        order by t.created_at desc)
      from qr_service.stock_transfers t join qr_service.stock_transfer_lots x on x.transfer_id=t.id
      join qr_service.stock_stores s on s.id=t.source_store
      join qr_service.stock_stores d on d.id=t.destination_store join public.menus m on m.id=d.venue
      where s.venue=v and t.status='transit'),'[]')
  );
end;
$$;

create function public.lot_workspace(venue_slug text) returns jsonb
language sql stable security invoker set search_path='' as $$
  select qr_service.lot_workspace($1)
$$;
revoke all on function qr_service.lot_workspace,public.lot_workspace from public,anon,authenticated,service_role;
grant execute on function qr_service.lot_workspace,public.lot_workspace to authenticated;
