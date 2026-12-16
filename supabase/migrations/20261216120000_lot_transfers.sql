-- Each dispatched quantity keeps the identity and cost of its source lot.
create table qr_service.stock_transfer_lots (
  transfer_id uuid not null,
  source_ingredient uuid not null,
  destination_ingredient uuid not null references qr_service.ingredients,
  lot_id uuid not null references qr_service.stock_lots,
  quantity numeric(12,3) not null check (quantity between 0.001 and 999999.999),
  unit_bani integer,
  legacy boolean not null default false,
  legacy_received boolean not null default false,
  primary key (transfer_id, source_ingredient, lot_id),
  foreign key (transfer_id, source_ingredient)
    references qr_service.stock_transfer_lines(transfer_id, source_ingredient) on delete cascade
);
alter table qr_service.stock_transfer_lots enable row level security;
revoke all on qr_service.stock_transfer_lots from public, anon, authenticated, service_role;

-- Old transfers did not identify lots. Preserve an unlabelled identity for
-- transit. A previously received transfer can only be reversed against the
-- destination's opening lot, and only while sufficient quantity remains.
do $$
declare r record; lot uuid;
begin
  for r in select l.*,t.status,t.destination_store,t.created_at
    from qr_service.stock_transfer_lines l join qr_service.stock_transfers t on t.id=l.transfer_id
    order by t.created_at,l.source_ingredient
  loop
    lot:=null;
    if r.status='received' then
      select b.lot_id into lot from qr_service.lot_balances b
        join qr_service.stock_lots s on s.id=b.lot_id
        where b.store_id=r.destination_store and b.ingredient_id=r.destination_ingredient and s.origin='opening'
        order by b.quantity desc,s.id limit 1;
    end if;
    if lot is null then
      insert into qr_service.stock_lots(ingredient_id,origin,received_on,unit_bani)
        values(r.source_ingredient,'legacy_transfer',(r.created_at at time zone 'Europe/Bucharest')::date,
          r.source_unit_bani) returning id into lot;
    end if;
    insert into qr_service.stock_transfer_lots
      (transfer_id,source_ingredient,destination_ingredient,lot_id,quantity,unit_bani,legacy,legacy_received)
      values(r.transfer_id,r.source_ingredient,r.destination_ingredient,lot,r.quantity,r.source_unit_bani,true,r.status='received');
  end loop;
end; $$;

-- The caller holds ingredient locks. Keep the aggregate valuation consistent
-- with the lot value before posting the incoming quantity.
create function qr_service.value_transfer_stock(ingredient uuid, amount numeric, total_cost numeric, unknown_cost boolean)
returns void language plpgsql set search_path='' as $$
declare existing numeric; old_price integer; combined integer;
begin
  select i.unit_bani into strict old_price from qr_service.ingredients i where i.id=ingredient for update;
  select coalesce(sum(b.quantity),0) into existing from qr_service.stock_store_balances b
    where b.ingredient_id=ingredient;
  if existing<=0 then
    combined:=case when unknown_cost then null else round(total_cost/amount)::integer end;
  elsif old_price is null or unknown_cost then combined:=null;
  else combined:=round((existing*old_price+total_cost)/(existing+amount))::integer;
  end if;
  update qr_service.ingredients set unit_bani=combined where id=ingredient;
end; $$;

create or replace function qr_service.dispatch_stock_transfer(
  venue_slug text, source_store uuid, destination_store uuid, lines jsonb, request_id uuid
) returns uuid language plpgsql security definer set search_path='' as $$
declare
  v uuid:=qr_service.require_capability(venue_slug,'transfer');
  source qr_service.stock_stores; dest qr_service.stock_stores;
  payload jsonb; old_payload jsonb; transfer uuid;
  line record; lot record; selected record; src qr_service.ingredients; dst uuid;
  available numeric; remaining numeric; take numeric;
begin
  if request_id is null or source_store is null or destination_store is null or source_store=destination_store
    or lines is null or jsonb_typeof(lines)<>'array' then raise invalid_parameter_value; end if;
  if jsonb_array_length(lines) not between 1 and 100 then raise invalid_parameter_value; end if;
  if exists(select from jsonb_to_recordset(lines) x(ingredient_id uuid,quantity numeric,lot_id uuid)
    where ingredient_id is null or quantity is null or quantity not between 0.001 and 999999.999
      or round(quantity,3)<>quantity)
    or exists(select from jsonb_to_recordset(lines) x(ingredient_id uuid,quantity numeric,lot_id uuid)
      group by ingredient_id having sum(quantity)>999999.999 or
        (count(*)>1 and (bool_or(lot_id is null) or count(distinct lot_id)<>count(*))))
    then raise invalid_parameter_value; end if;
  payload:=jsonb_build_object('source',source_store,'destination',destination_store,'lines',
    (select jsonb_agg(to_jsonb(x) order by x.ingredient_id,x.lot_id nulls first)
      from jsonb_to_recordset(lines) x(ingredient_id uuid,quantity numeric,lot_id uuid)));
  perform pg_advisory_xact_lock(hashtextextended(request_id::text,0));
  select t.id,t.request_payload into transfer,old_payload from qr_service.stock_transfers t
    where t.request_id=dispatch_stock_transfer.request_id;
  if found then
    if (old_payload<>payload and not (
      not exists(select from jsonb_to_recordset(lines) x(lot_id uuid) where x.lot_id is not null)
      and old_payload=jsonb_set(payload,'{lines}',(
        select jsonb_agg(x-'lot_id' order by x->>'ingredient_id') from jsonb_array_elements(payload->'lines') x
      ))
    )) or not exists(select from qr_service.stock_stores s
      where s.id=source_store and s.venue=v) then raise sqlstate 'PT409' using message='Cerere diferită.'; end if;
    return transfer;
  end if;
  select * into source from qr_service.stock_stores s where s.id=source_store and s.venue=v;
  if not found then raise insufficient_privilege; end if;
  select * into dest from qr_service.stock_stores s where s.id=destination_store;
  if not found then raise insufficient_privilege; end if;
  perform m.id from public.menus m where m.id in (source.venue,dest.venue) order by m.id for share;
  if source.venue<>dest.venue and not exists(
    select from qr_service.company_venues a join qr_service.company_venues b on a.company=b.company
      where a.venue=source.venue and b.venue=dest.venue) then raise insufficient_privilege; end if;
  perform i.id from qr_service.ingredients i
    where i.id in (select x.ingredient_id from jsonb_to_recordset(lines) x(ingredient_id uuid))
      or (i.venue=dest.venue and exists(
        select from qr_service.ingredients s join jsonb_to_recordset(lines) x(ingredient_id uuid)
          on x.ingredient_id=s.id where s.venue=source.venue and lower(s.name)=lower(i.name) and s.unit=i.unit))
    order by i.id for update;
  insert into qr_service.stock_transfers(request_id,source_store,destination_store,actor,request_payload)
    values(dispatch_stock_transfer.request_id,source_store,destination_store,auth.uid(),payload) returning id into transfer;
  for line in select x.ingredient_id,sum(x.quantity) quantity
    from jsonb_to_recordset(lines) x(ingredient_id uuid,quantity numeric,lot_id uuid)
    group by x.ingredient_id order by x.ingredient_id
  loop
    select * into src from qr_service.ingredients i where i.id=line.ingredient_id and i.venue=source.venue;
    if not found then raise invalid_parameter_value; end if;
    select i.id into dst from qr_service.ingredients i
      where i.venue=dest.venue and lower(i.name)=lower(src.name) and i.unit=src.unit;
    if not found then raise sqlstate 'PT409' using message='Ingredientul lipsește la destinație sau are altă unitate.'; end if;
    select coalesce((select b.quantity from qr_service.stock_store_balances b
      where b.store_id=source_store and b.ingredient_id=src.id),0) into available;
    if available<line.quantity then raise sqlstate 'PT409' using message='Stoc insuficient în gestiunea sursă.'; end if;
    insert into qr_service.stock_transfer_lines
      (transfer_id,source_ingredient,destination_ingredient,quantity,source_unit_bani)
      values(transfer,src.id,dst,line.quantity,null);
    for lot in select x.lot_id,x.quantity from jsonb_to_recordset(lines) x(ingredient_id uuid,quantity numeric,lot_id uuid)
      where x.ingredient_id=src.id order by x.lot_id nulls first
    loop
      remaining:=lot.quantity;
      -- Explicit selection is limited to that lot. Automatic selection follows FEFO.
      for selected in select b.lot_id,b.quantity,s.unit_bani from qr_service.lot_balances b
        join qr_service.stock_lots s on s.id=b.lot_id
        where b.store_id=source_store and b.ingredient_id=src.id and b.quantity>0
          and (lot.lot_id is null or b.lot_id=lot.lot_id)
          and (s.expires_on is null or s.expires_on>=qr_service.lot_today())
        order by s.expires_on nulls last,s.received_on,s.id
      loop
        take:=least(remaining,selected.quantity);
        insert into qr_service.stock_transfer_lots
          (transfer_id,source_ingredient,destination_ingredient,lot_id,quantity,unit_bani)
          values(transfer,src.id,dst,selected.lot_id,take,selected.unit_bani);
        perform qr_service.post_lot(source_store,src.id,selected.lot_id,-take,'dispatch',transfer,'Transfer expediat · '||transfer);
        remaining:=remaining-take;
        exit when remaining=0;
      end loop;
      if remaining>0 then raise sqlstate 'PT409' using message='Stoc eligibil insuficient în lotul ales sau pentru expediere.'; end if;
    end loop;
    update qr_service.stock_transfer_lines l set source_unit_bani=(
      select case when bool_or(tl.unit_bani is null) then null
        else round(sum(tl.quantity*tl.unit_bani)/sum(tl.quantity))::integer end
      from qr_service.stock_transfer_lots tl where tl.transfer_id=transfer and tl.source_ingredient=src.id)
      where l.transfer_id=transfer and l.source_ingredient=src.id;
  end loop;
  insert into qr_service.stock_transfer_events(transfer_id,event,actor) values(transfer,'dispatched',auth.uid());
  perform qr_service.touch(source.venue);
  if dest.venue<>source.venue then perform qr_service.touch(dest.venue); end if;
  return transfer;
end; $$;
create or replace function qr_service.resolve_stock_transfer(venue_slug text, transfer_id uuid, action text, reason text)
returns void language plpgsql security definer set search_path='' as $$
declare
  v uuid:=qr_service.require_capability(venue_slug,'transfer');
  t qr_service.stock_transfers; source qr_service.stock_stores; dest qr_service.stock_stores;
  line record; valuation record; available numeric; target text;
begin
  if action not in ('receive','reject','reverse') or action is null then raise invalid_parameter_value; end if;
  if action in ('reject','reverse') and coalesce(length(btrim($4)),0) not between 1 and 200
    then raise invalid_parameter_value; end if;
  select * into t from qr_service.stock_transfers s where s.id=transfer_id for update;
  if not found then raise insufficient_privilege; end if;
  select * into strict source from qr_service.stock_stores where id=t.source_store;
  select * into strict dest from qr_service.stock_stores where id=t.destination_store;
  if v<>dest.venue or not qr_service.can_venue(dest.venue,'transfer')
    or (action='reverse' and not qr_service.can_venue(source.venue,'transfer'))
    then raise insufficient_privilege; end if;
  target:=case action when 'receive' then 'received' when 'reject' then 'rejected' else 'reversed' end;
  if t.status=target then return; end if;
  if (action in ('receive','reject') and t.status<>'transit') or (action='reverse' and t.status<>'received')
    then raise sqlstate 'PT409' using message='Transferul a fost deja soluționat.'; end if;
  perform m.id from public.menus m where m.id in (source.venue,dest.venue) order by m.id for share;
  if source.venue<>dest.venue and not exists(
    select from qr_service.company_venues a join qr_service.company_venues b on a.company=b.company
      where a.venue=source.venue and b.venue=dest.venue) then raise insufficient_privilege; end if;
  perform i.id from qr_service.ingredients i where i.id in (
    select l.source_ingredient from qr_service.stock_transfer_lines l where l.transfer_id=t.id
    union select l.destination_ingredient from qr_service.stock_transfer_lines l where l.transfer_id=t.id
  ) order by i.id for update;
  -- Round once per ingredient, even when FEFO split the shipment into several lots.
  for valuation in select l.source_ingredient,l.destination_ingredient,sum(l.quantity) amount,
      sum(l.quantity*l.unit_bani) total_cost,bool_or(l.unit_bani is null) unknown_cost
    from qr_service.stock_transfer_lots l where l.transfer_id=t.id
    group by l.source_ingredient,l.destination_ingredient order by l.source_ingredient
  loop
    if action<>'reverse' or valuation.source_ingredient<>valuation.destination_ingredient then
      perform qr_service.value_transfer_stock(
        case when action='receive' then valuation.destination_ingredient else valuation.source_ingredient end,
        valuation.amount,valuation.total_cost,valuation.unknown_cost);
    end if;
  end loop;
  for line in select * from qr_service.stock_transfer_lots l where l.transfer_id=t.id
    order by l.source_ingredient,l.lot_id
  loop
    if action='receive' then
      perform qr_service.post_lot(dest.id,line.destination_ingredient,line.lot_id,line.quantity,
        'receive',t.id,'Transfer primit · '||t.id);
    elsif action='reject' then
      perform qr_service.post_lot(source.id,line.source_ingredient,line.lot_id,line.quantity,
        'reject',t.id,'Transfer refuzat · '||t.id);
    else
      if line.legacy_received and not exists(
        select from qr_service.stock_lots s where s.id=line.lot_id and s.origin='opening'
      ) then raise sqlstate 'PT409' using message='Transferul vechi nu are un lot de deschidere disponibil pentru stornare.'; end if;
      select coalesce((select b.quantity from qr_service.lot_balances b where b.store_id=dest.id
        and b.ingredient_id=line.destination_ingredient and b.lot_id=line.lot_id),0) into available;
      if available<line.quantity then raise sqlstate 'PT409' using message='Stoc insuficient în lotul primit pentru stornare.'; end if;
      perform qr_service.post_lot(dest.id,line.destination_ingredient,line.lot_id,-line.quantity,'reverse',t.id,
        'Transfer stornat · '||t.id);
      perform qr_service.post_lot(source.id,line.source_ingredient,line.lot_id,line.quantity,
        'reverse',t.id,'Transfer stornat · '||t.id);
    end if;
  end loop;
  update qr_service.stock_transfers set status=target,resolved_at=clock_timestamp(),resolver=auth.uid(),
    reason=nullif(btrim($4),'') where id=t.id;
  insert into qr_service.stock_transfer_events(transfer_id,event,actor,reason)
    values(t.id,case action when 'receive' then 'received' when 'reject' then 'rejected' else 'reversed' end,
      auth.uid(),nullif(btrim($4),''));
  perform qr_service.touch(source.venue);
  if dest.venue<>source.venue then perform qr_service.touch(dest.venue); end if;
end; $$;

create or replace function qr_service.transfer_workspace(venue_slug text) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare v uuid:=qr_service.require_capability(venue_slug,'transfer'); company_id uuid;
begin
 select company into company_id from qr_service.company_venues where venue=v;
 return jsonb_build_object(
 'can_create_store',qr_service.can_venue(v,'stock') and company_id is not null,
 'stores',coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'venue_id',s.venue,
  'name',s.name,'kind',s.kind,'venue_name',m.name) order by m.name,s.kind)
  from qr_service.stock_stores s join public.menus m on m.id=s.venue
  where s.venue=v or exists(select from qr_service.company_venues c where c.venue=s.venue and c.company=company_id)), '[]'),
 'balances',coalesce((select jsonb_agg(jsonb_build_object('store_id',s.id,'ingredient_id',i.id,
  'name',i.name,'unit',i.unit,'quantity',coalesce(b.quantity,0)) order by i.name)
  from qr_service.stock_stores s join qr_service.ingredients i on i.venue=s.venue
  left join qr_service.stock_store_balances b on b.store_id=s.id and b.ingredient_id=i.id
  where s.venue=v), '[]'),
 'lots',coalesce((select jsonb_agg(jsonb_build_object(
   'store_id',b.store_id,'ingredient_id',b.ingredient_id,'lot_id',b.lot_id,
   'lot_code',l.lot_code,'expires_on',l.expires_on,'received_on',l.received_on,
   'quantity',b.quantity,'expired',coalesce(l.expires_on<qr_service.lot_today(),false))
   order by l.expires_on nulls last,l.received_on,l.id)
   from qr_service.lot_balances b join qr_service.stock_lots l on l.id=b.lot_id
   join qr_service.stock_stores s on s.id=b.store_id
   where s.venue=v and b.quantity>0), '[]'),
 'transfers',coalesce((select jsonb_agg(jsonb_build_object(
  'id',t.id,'source_store',t.source_store,'destination_store',t.destination_store,
  'status',t.status,'created_at',t.created_at,'reason',t.reason,
  'source_venue',ss.venue,'destination_venue',ds.venue,
  'source_label',(select m.name||' · '||ss.name from public.menus m where m.id=ss.venue),
  'destination_label',(select m.name||' · '||ds.name from public.menus m where m.id=ds.venue),
  'can_reverse',qr_service.can_venue(ss.venue,'transfer'),
  'lines',coalesce((select jsonb_agg(jsonb_build_object('name',i.name,'unit',i.unit,'quantity',l.quantity,
    'lots',coalesce((select jsonb_agg(jsonb_build_object('lot_id',tl.lot_id,'lot_code',sl.lot_code,
      'expires_on',sl.expires_on,'quantity',tl.quantity,'legacy',tl.legacy) order by sl.expires_on nulls last,sl.received_on,sl.id)
      from qr_service.stock_transfer_lots tl join qr_service.stock_lots sl on sl.id=tl.lot_id
      where tl.transfer_id=l.transfer_id and tl.source_ingredient=l.source_ingredient),'[]')) order by i.name)
   from qr_service.stock_transfer_lines l join qr_service.ingredients i on i.id=l.source_ingredient where l.transfer_id=t.id),'[]'),
  'events',coalesce((select jsonb_agg(jsonb_build_object('event',e.event,'recorded_at',e.recorded_at,
   'actor_name',coalesce(
     (select st.name from qr_service.staff st where st.account=e.actor and st.venue in (ss.venue,ds.venue)
       order by (st.venue=v) desc limit 1),
     case when exists(select from public.menus m where m.owner_id=e.actor and m.id in (ss.venue,ds.venue))
       then 'Administrator' end,'Membru al echipei'),'reason',e.reason) order by e.recorded_at)
   from qr_service.stock_transfer_events e where e.transfer_id=t.id),'[]')
  ) order by t.created_at desc) from (
   select t.* from qr_service.stock_transfers t
   join qr_service.stock_stores a on a.id=t.source_store join qr_service.stock_stores b on b.id=t.destination_store
   where (a.venue=v or b.venue=v) and (t.status='transit' or t.id in (
     select h.id from qr_service.stock_transfers h
     join qr_service.stock_stores hs on hs.id=h.source_store join qr_service.stock_stores hd on hd.id=h.destination_store
     where (hs.venue=v or hd.venue=v) and h.status<>'transit' order by h.created_at desc limit 200
   ))
  ) t join qr_service.stock_stores ss on ss.id=t.source_store
   join qr_service.stock_stores ds on ds.id=t.destination_store), '[]')
 );
end; $$;


revoke execute on function qr_service.value_transfer_stock(uuid,numeric,numeric,boolean)
  from public,anon,authenticated,service_role;
notify pgrst,'reload schema';
