
alter table qr_service.stock_transfer_lines add column source_unit_bani integer;
alter table qr_service.stock_transfers add column request_payload jsonb not null;
create table qr_service.stock_transfer_events (
  id uuid primary key default gen_random_uuid(),
  transfer_id uuid not null references qr_service.stock_transfers on delete cascade,
  event text not null check (event in ('dispatched','received','rejected','reversed')),
  actor uuid not null,
  recorded_at timestamptz not null default clock_timestamp(),
  reason text
);
alter table qr_service.stock_transfer_events enable row level security;
revoke all on qr_service.stock_transfer_events from public, anon, authenticated, service_role;


-- Value incoming stock using the source price captured at dispatch. A missing
-- price on either existing or incoming stock leaves the combined cost unknown.
create function qr_service.receive_transfer_stock(store uuid,ingredient uuid,amount numeric,
    incoming_price integer,original_ingredient uuid,label text)
returns void language plpgsql set search_path='' as $$
declare existing numeric; old_price integer; combined integer;
begin
  select i.unit_bani into strict old_price from qr_service.ingredients i where i.id=ingredient for update;
  select coalesce(sum(b.quantity),0) into existing from qr_service.stock_store_balances b
    where b.ingredient_id=ingredient;
  if existing<=0 then combined:=incoming_price;
  elsif old_price is null or incoming_price is null then combined:=null;
  else combined:=round((existing*old_price+amount*incoming_price)/(existing+amount))::integer;
  end if;
  update qr_service.ingredients set unit_bani=combined where id=ingredient;
  perform qr_service.store_move(store,ingredient,amount,label);
end; $$;

-- Removing or changing a fiscal association must not strand goods.
create function qr_service.guard_company_transfer_stock() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if tg_op='UPDATE' and new.venue=old.venue and new.company=old.company then return new; end if;
  if exists(select from qr_service.stock_transfers t join qr_service.stock_stores a on a.id=t.source_store
      join qr_service.stock_stores b on b.id=t.destination_store
      where t.status='transit' and (a.venue=old.venue or b.venue=old.venue))
    or exists(select from qr_service.stock_stores s join qr_service.stock_store_balances b on b.store_id=s.id
      where s.venue=old.venue and s.kind='central' and b.quantity<>0)
  then raise sqlstate 'PT409' using message='Locația are transferuri în tranzit sau stoc în depozitul central.'; end if;
  if tg_op='DELETE' then return old; end if;
  return new;
end; $$;
create trigger guard_company_transfer_stock before delete or update on qr_service.company_venues
 for each row execute function qr_service.guard_company_transfer_stock();

create function qr_service.dispatch_stock_transfer(
  venue_slug text, source_store uuid, destination_store uuid, lines jsonb, request_id uuid
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v uuid := qr_service.require_capability(venue_slug,'transfer');
  source qr_service.stock_stores;
  dest qr_service.stock_stores;
  payload jsonb;
  old_payload jsonb;
  transfer uuid;
  line record;
  src qr_service.ingredients;
  dst uuid;
  available numeric;
begin
  if request_id is null or source_store is null or destination_store is null or source_store=destination_store
    or lines is null or jsonb_typeof(lines)<>'array' then raise invalid_parameter_value; end if;
  if jsonb_array_length(lines) not between 1 and 100 then raise invalid_parameter_value; end if;
  if exists (select from jsonb_to_recordset(lines) x(ingredient_id uuid, quantity numeric)
      where ingredient_id is null or quantity is null or quantity not between 0.001 and 999999.999
        or round(quantity,3)<>quantity)
    or (select count(distinct ingredient_id) from jsonb_to_recordset(lines) x(ingredient_id uuid, quantity numeric))
      <> jsonb_array_length(lines) then raise invalid_parameter_value; end if;
  payload := jsonb_build_object('source',source_store,'destination',destination_store,'lines',
    (select jsonb_agg(to_jsonb(x) order by x.ingredient_id)
      from jsonb_to_recordset(lines) x(ingredient_id uuid, quantity numeric)));
  -- Serialize retries with the same request key before checking balances.
  perform pg_advisory_xact_lock(hashtextextended(request_id::text,0));
  select id,request_payload into transfer,old_payload from qr_service.stock_transfers t
    where t.request_id=dispatch_stock_transfer.request_id;
  if found then
    if old_payload<>payload or not exists (select from qr_service.stock_stores s
        where s.id=source_store and s.venue=v) then raise sqlstate 'PT409' using message='Cerere diferită.'; end if;
    return transfer;
  end if;
  select * into source from qr_service.stock_stores s where s.id=source_store and s.venue=v;
  if not found then raise insufficient_privilege; end if;
  select * into dest from qr_service.stock_stores s where s.id=destination_store;
  if not found then raise insufficient_privilege; end if;
  -- Company links cannot change during dispatch or receipt.
  perform m.id from public.menus m where m.id in (source.venue,dest.venue) order by m.id for share;
  if source.venue<>dest.venue and not exists (
    select from qr_service.company_venues a join qr_service.company_venues b on a.company=b.company
      where a.venue=source.venue and b.venue=dest.venue) then raise insufficient_privilege; end if;
  -- All stock operations lock ingredients in UUID order.
  perform i.id from qr_service.ingredients i
    where i.id in (select x.ingredient_id from jsonb_to_recordset(lines) x(ingredient_id uuid, quantity numeric))
       or (i.venue=dest.venue and exists (
         select from qr_service.ingredients s join jsonb_to_recordset(lines) x(ingredient_id uuid,quantity numeric)
           on x.ingredient_id=s.id where s.venue=source.venue and lower(s.name)=lower(i.name) and s.unit=i.unit))
    order by i.id for update;
  insert into qr_service.stock_transfers(request_id,source_store,destination_store,actor,request_payload)
    values(dispatch_stock_transfer.request_id,source_store,destination_store,auth.uid(),payload) returning id into transfer;
  for line in select * from jsonb_to_recordset(lines) x(ingredient_id uuid,quantity numeric) order by ingredient_id loop
    select * into src from qr_service.ingredients i where i.id=line.ingredient_id and i.venue=source.venue;
    if not found then raise invalid_parameter_value; end if;
    select i.id into dst from qr_service.ingredients i
      where i.venue=dest.venue and lower(i.name)=lower(src.name) and i.unit=src.unit;
    if not found then raise sqlstate 'PT409' using message='Ingredientul lipsește la destinație sau are altă unitate.'; end if;
    select coalesce((select b.quantity from qr_service.stock_store_balances b
      where b.store_id=source_store and b.ingredient_id=src.id),0) into available;
    if available<line.quantity then raise sqlstate 'PT409' using message='Stoc insuficient în gestiunea sursă.'; end if;
    insert into qr_service.stock_transfer_lines(transfer_id,source_ingredient,destination_ingredient,quantity,source_unit_bani)
      values(transfer,src.id,dst,line.quantity,src.unit_bani);
    perform qr_service.store_move(source_store,src.id,-line.quantity,'Transfer expediat · '||transfer);
  end loop;
  insert into qr_service.stock_transfer_events(transfer_id,event,actor) values(transfer,'dispatched',auth.uid());
  perform qr_service.touch(source.venue);
  if dest.venue<>source.venue then perform qr_service.touch(dest.venue); end if;
  return transfer;
end;
$$;

create function qr_service.resolve_stock_transfer(venue_slug text, transfer_id uuid, action text, reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v uuid := qr_service.require_capability(venue_slug,'transfer');
  t qr_service.stock_transfers;
  source qr_service.stock_stores;
  dest qr_service.stock_stores;
  line record;
  available numeric;
  target text;
begin
  if action not in ('receive','reject','reverse') or action is null then raise invalid_parameter_value; end if;
  if action in ('reject','reverse') and coalesce(length(btrim(reason)),0) not between 1 and 200
    then raise invalid_parameter_value; end if;
  select * into t from qr_service.stock_transfers s where s.id=transfer_id for update;
  if not found then raise insufficient_privilege; end if;
  select * into strict source from qr_service.stock_stores where id=t.source_store;
  select * into strict dest from qr_service.stock_stores where id=t.destination_store;
  -- Receipt and rejection belong to destination; reversing a receipt needs both sides.
  if v<>dest.venue or not qr_service.can_venue(dest.venue,'transfer')
    or (action='reverse' and not qr_service.can_venue(source.venue,'transfer'))
    then raise insufficient_privilege; end if;
  target := case action when 'receive' then 'received' when 'reject' then 'rejected' else 'reversed' end;
  if t.status=target then return; end if;
  if (action in ('receive','reject') and t.status<>'transit') or (action='reverse' and t.status<>'received')
    then raise sqlstate 'PT409' using message='Transferul a fost deja soluționat.'; end if;
  perform m.id from public.menus m where m.id in (source.venue,dest.venue) order by m.id for share;
  if source.venue<>dest.venue and not exists (
    select from qr_service.company_venues a join qr_service.company_venues b on a.company=b.company
      where a.venue=source.venue and b.venue=dest.venue) then raise insufficient_privilege; end if;
  perform i.id from qr_service.ingredients i where i.id in (
    select source_ingredient from qr_service.stock_transfer_lines where stock_transfer_lines.transfer_id=t.id
    union select destination_ingredient from qr_service.stock_transfer_lines where stock_transfer_lines.transfer_id=t.id
  ) order by i.id for update;
  for line in select * from qr_service.stock_transfer_lines l where l.transfer_id=t.id order by l.source_ingredient loop
    if action='receive' then
      perform qr_service.receive_transfer_stock(dest.id,line.destination_ingredient,line.quantity,
        line.source_unit_bani,line.source_ingredient,'Transfer primit · '||t.id);
    elsif action='reject' then
      perform qr_service.receive_transfer_stock(source.id,line.source_ingredient,line.quantity,
        line.source_unit_bani,line.destination_ingredient,'Transfer refuzat · '||t.id);
    else
      select coalesce((select b.quantity from qr_service.stock_store_balances b
        where b.store_id=dest.id and b.ingredient_id=line.destination_ingredient),0) into available;
      if available<line.quantity then raise sqlstate 'PT409' using message='Stoc insuficient pentru stornare.'; end if;
      perform qr_service.store_move(dest.id,line.destination_ingredient,-line.quantity,'Transfer stornat · '||t.id);
      perform qr_service.receive_transfer_stock(source.id,line.source_ingredient,line.quantity,
        line.source_unit_bani,line.destination_ingredient,'Transfer stornat · '||t.id);
    end if;
  end loop;
  update qr_service.stock_transfers set status=target, resolved_at=clock_timestamp(),resolver=auth.uid(),
    reason=nullif(btrim($4),'') where id=t.id;
  insert into qr_service.stock_transfer_events(transfer_id,event,actor,reason)
    values(t.id,case action when 'receive' then 'received' when 'reject' then 'rejected' else 'reversed' end,
      auth.uid(),nullif(btrim(reason),''));
  perform qr_service.touch(source.venue);
  if dest.venue<>source.venue then perform qr_service.touch(dest.venue); end if;
end;
$$;


create function qr_service.transfer_workspace(venue_slug text) returns jsonb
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
 'transfers',coalesce((select jsonb_agg(jsonb_build_object(
  'id',t.id,'source_store',t.source_store,'destination_store',t.destination_store,
  'status',t.status,'created_at',t.created_at,'reason',t.reason,
  'source_venue',ss.venue,'destination_venue',ds.venue,
  'source_label',(select m.name||' · '||ss.name from public.menus m where m.id=ss.venue),
  'destination_label',(select m.name||' · '||ds.name from public.menus m where m.id=ds.venue),
  'can_reverse',qr_service.can_venue(ss.venue,'transfer'),
  'lines',coalesce((select jsonb_agg(jsonb_build_object('name',i.name,'unit',i.unit,'quantity',l.quantity) order by i.name)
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

create function public.transfer_workspace(venue_slug text) returns jsonb
language sql stable security invoker set search_path='' as $$ select qr_service.transfer_workspace($1) $$;
create function public.create_stock_store(venue_slug text,store_name text) returns void
language sql security invoker set search_path='' as $$ select qr_service.create_stock_store($1,$2) $$;
create function public.dispatch_stock_transfer(venue_slug text,source_store uuid,destination_store uuid,lines jsonb,request_id uuid)
returns uuid language sql security invoker set search_path='' as $$ select qr_service.dispatch_stock_transfer($1,$2,$3,$4,$5) $$;
create function public.resolve_stock_transfer(venue_slug text,transfer_id uuid,action text,reason text default null)
returns void language sql security invoker set search_path='' as $$ select qr_service.resolve_stock_transfer($1,$2,$3,$4) $$;
revoke execute on function qr_service.receive_transfer_stock(uuid,uuid,numeric,integer,uuid,text),
 qr_service.guard_company_transfer_stock(),qr_service.add_default_stores(),qr_service.partition_stock_move(),
 qr_service.store_move(uuid,uuid,numeric,text),qr_service.create_stock_store(text,text),
 qr_service.dispatch_stock_transfer(text,uuid,uuid,jsonb,uuid),qr_service.resolve_stock_transfer(text,uuid,text,text),
 qr_service.transfer_workspace(text),public.transfer_workspace(text),public.create_stock_store(text,text),
 public.dispatch_stock_transfer(text,uuid,uuid,jsonb,uuid),public.resolve_stock_transfer(text,uuid,text,text)
 from public,anon,authenticated,service_role;
grant execute on function qr_service.create_stock_store(text,text),
 qr_service.dispatch_stock_transfer(text,uuid,uuid,jsonb,uuid),qr_service.resolve_stock_transfer(text,uuid,text,text),
 qr_service.transfer_workspace(text),public.transfer_workspace(text),public.create_stock_store(text,text),
 public.dispatch_stock_transfer(text,uuid,uuid,jsonb,uuid),public.resolve_stock_transfer(text,uuid,text,text) to authenticated;
notify pgrst,'reload schema';
