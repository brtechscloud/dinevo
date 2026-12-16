-- Physical counts and losses are recorded per store and lot. Request keys
-- identify the entire operation, including the operator and its preview.
create table qr_service.lot_operations (
  request_id uuid primary key,
  venue uuid not null references public.menus on delete cascade,
  store_id uuid not null references qr_service.stock_stores on delete cascade,
  kind text not null check (kind in ('count','loss')),
  reason text not null check (length(reason) between 1 and 100 and reason ~ '[^[:space:]]'),
  actor uuid not null,
  payload jsonb not null,
  recorded_at timestamptz not null default clock_timestamp()
);
create table qr_service.lot_operation_lines (
  operation_id uuid not null references qr_service.lot_operations(request_id) on delete cascade,
  line_no integer not null,
  ingredient_id uuid not null references qr_service.ingredients,
  lot_id uuid not null references qr_service.stock_lots,
  expected_qty numeric not null,
  expected_revision bigint not null,
  delta numeric not null,
  loss_id uuid references qr_service.stock_losses(request_id),
  primary key(operation_id,line_no)
);
create index lot_operations_venue on qr_service.lot_operations(venue,recorded_at desc);
alter table qr_service.lot_operations enable row level security;
alter table qr_service.lot_operation_lines enable row level security;
revoke all on qr_service.lot_operations,qr_service.lot_operation_lines
  from public,anon,authenticated,service_role;

create function qr_service.apply_lot_operation(
  venue_slug text, store_id uuid, lines jsonb, reason text, request_id uuid, operation_kind text
) returns void language plpgsql security definer set search_path='' as $$
declare
  v uuid := qr_service.require_capability(venue_slug,'stock');
  previous qr_service.lot_operations;
  line jsonb;
  line_no integer := 0;
  ingredient uuid;
  lot uuid;
  expected numeric;
  revision bigint;
  actual numeric;
  actual_revision bigint;
  amount numeric;
  delta numeric;
  code text;
  expiry date;
  price integer;
  loss uuid;
  payload jsonb := jsonb_build_object('store',store_id,'kind',operation_kind,'reason',btrim(reason),'lines',lines);
begin
  if request_id is null or store_id is null or operation_kind is null or operation_kind not in ('count','loss')
    or reason is null or length(btrim(reason)) not between 1 and 100 or reason !~ '[^[:space:]]'
    or lines is null or jsonb_typeof(lines)<>'array'
  then raise invalid_parameter_value; end if;
  if jsonb_array_length(lines) not between 1 and 100
    or exists(select from jsonb_array_elements(lines) e where jsonb_typeof(e)<>'object')
  then raise invalid_parameter_value; end if;
  if not exists(select from qr_service.stock_stores s where s.id=store_id and s.venue=v)
    then raise insufficient_privilege; end if;

  perform pg_advisory_xact_lock(hashtextextended(request_id::text,0));
  select * into previous from qr_service.lot_operations o where o.request_id=apply_lot_operation.request_id;
  if found then
    if previous.venue<>v or previous.actor<>auth.uid() or previous.payload<>payload
      then raise sqlstate 'PT409' using message='Cheia cererii a fost folosită pentru alte date.'; end if;
    return;
  end if;

  -- Validate every row before acquiring ingredient locks or making changes.
  for line in select value from jsonb_array_elements(lines) loop
    if (operation_kind='count' and line - array['ingredient_id','lot_id','expected_qty','revision','counted_qty','lot_code','expires_on'] <> '{}'::jsonb)
      or (operation_kind='loss' and line - array['ingredient_id','lot_id','expected_qty','revision','quantity'] <> '{}'::jsonb)
      or coalesce(line->>'ingredient_id','')=''
      or coalesce(line->>'expected_qty','') !~ '^-?[0-9]{1,13}(\.[0-9]{1,3})?$'
      or coalesce(line->>'revision','') !~ '^[0-9]{1,18}$'
      or coalesce(line->>(case when operation_kind='count' then 'counted_qty' else 'quantity' end),'')
        !~ '^[0-9]{1,6}(\.[0-9]{1,3})?$'
    then raise invalid_parameter_value; end if;
    ingredient := (line->>'ingredient_id')::uuid;
    lot := (line->>'lot_id')::uuid;
    amount := (line->>(case when operation_kind='count' then 'counted_qty' else 'quantity' end))::numeric;
    if amount>999999.999 or (operation_kind='loss' and (lot is null or amount<=0))
      then raise invalid_parameter_value; end if;
    if lot is null then
      if operation_kind<>'count' or amount<=0 or (line->>'expected_qty')::numeric<>0 or (line->>'revision')::bigint<>0
        or jsonb_typeof(line->'lot_code') is distinct from 'string'
        or coalesce(length(btrim(line->>'lot_code')),0) not between 1 and 80
        or coalesce(line->>'lot_code','') !~ '[^[:space:]]'
      then raise invalid_parameter_value; end if;
      if line->>'expires_on' is not null then
        if (line->>'expires_on') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then raise invalid_parameter_value; end if;
        expiry := (line->>'expires_on')::date;
      end if;
    elsif line->>'lot_code' is not null or line->>'expires_on' is not null then
      raise invalid_parameter_value;
    end if;
  end loop;
  if exists (
    select from jsonb_array_elements(lines) e
    group by case when e->>'lot_id' is not null then 'lot:'||(e->>'lot_id')::uuid::text
      else 'new:'||(e->>'ingredient_id')::uuid::text||':'||lower(btrim(e->>'lot_code'))||':'||coalesce(e->>'expires_on','') end
    having count(*)>1
  ) then raise invalid_parameter_value; end if;

  -- The same ingredient locks are used by sales, receipts and transfers.
  perform i.id from qr_service.ingredients i
    where i.venue=v and i.id in (select (e->>'ingredient_id')::uuid from jsonb_array_elements(lines) e)
    order by i.id for update;
  insert into qr_service.lot_operations(request_id,venue,store_id,kind,reason,actor,payload)
    values(request_id,v,store_id,operation_kind,btrim(reason),auth.uid(),payload);
  for line in select value from jsonb_array_elements(lines) loop
    line_no := line_no+1;
    ingredient := (line->>'ingredient_id')::uuid;
    lot := (line->>'lot_id')::uuid;
    expected := (line->>'expected_qty')::numeric;
    revision := (line->>'revision')::bigint;
    amount := (line->>(case when operation_kind='count' then 'counted_qty' else 'quantity' end))::numeric;
    if not exists(select from qr_service.ingredients i where i.id=ingredient and i.venue=v)
      then raise insufficient_privilege; end if;
    if lot is null then
      code := btrim(line->>'lot_code');
      expiry := (line->>'expires_on')::date;
      -- A second count cannot create another live lot with the same label
      -- after the operator reviewed the available lots.
      if exists(select from qr_service.lot_balances b join qr_service.stock_lots l on l.id=b.lot_id
        where b.store_id=apply_lot_operation.store_id and b.ingredient_id=ingredient
          and b.quantity<>0 and lower(btrim(l.lot_code))=lower(code)
          and l.expires_on is not distinct from expiry)
      then raise sqlstate 'PT409' using message='Lotul există deja în gestiune. Reîncarcă inventarul.'; end if;
      insert into qr_service.stock_lots(ingredient_id,lot_code,expires_on,received_on,unit_bani,origin)
        values(ingredient,code,expiry,qr_service.lot_today(),null,'count') returning id into lot;
      actual := 0; actual_revision := 0;
    else
      -- A transferred lot retains its original ingredient on stock_lots.
      -- Authority follows the local store/ingredient/lot balance, including zero.
      select b.quantity,b.revision into actual,actual_revision from qr_service.lot_balances b
        where b.store_id=apply_lot_operation.store_id and b.ingredient_id=ingredient and b.lot_id=lot for update;
      if not found then raise insufficient_privilege; end if;
    end if;
    if actual is distinct from expected or actual_revision is distinct from revision then
      raise sqlstate 'PT409' using message='Stocul s-a schimbat după previzualizare. Reîncarcă inventarul.';
    end if;
    if operation_kind='loss' and (actual<=0 or amount>actual) then
      raise sqlstate 'PT409' using message='Stoc insuficient în lotul selectat.';
    end if;
    delta := case when operation_kind='count' then amount-actual else -amount end;
    loss := null;
    if operation_kind='loss' then
      select l.unit_bani into price from qr_service.stock_lots l where l.id=lot;
      loss := gen_random_uuid();
      insert into qr_service.stock_losses(request_id,venue,ingredient_id,quantity,unit_bani,reason,recorded_by)
        values(loss,v,ingredient,amount,price,btrim(reason),auth.uid());
    end if;
    if delta<>0 then
      perform qr_service.post_lot(store_id,ingredient,lot,delta,operation_kind,request_id,btrim(reason));
    end if;
    insert into qr_service.lot_operation_lines(operation_id,line_no,ingredient_id,lot_id,expected_qty,expected_revision,delta,loss_id)
      values(request_id,line_no,ingredient,lot,expected,revision,delta,loss);
  end loop;
  perform qr_service.touch(v);
end;
$$;

create function public.post_lot_count(venue_slug text,store_id uuid,lines jsonb,reason text,request_id uuid)
returns void language sql security definer set search_path='' as $$
  select qr_service.apply_lot_operation($1,$2,$3,$4,$5,'count')
$$;
create function public.post_lot_loss(venue_slug text,store_id uuid,lines jsonb,reason text,request_id uuid)
returns void language sql security definer set search_path='' as $$
  select qr_service.apply_lot_operation($1,$2,$3,$4,$5,'loss')
$$;

-- The old aggregate form can still change the minimum, but cannot overwrite
-- a lot balance. All quantity corrections now require the physical count RPC.
create or replace function qr_service.count_stock(venue_slug text, ingredient_id uuid, expected_stock numeric,
    counted_qty numeric, min_qty numeric, reason text) returns void
language plpgsql security definer set search_path='' as $$
declare v uuid := qr_service.require_capability(venue_slug,'stock');
begin
  if expected_stock is null or counted_qty is distinct from expected_stock then
    raise sqlstate 'PT409' using message='Folosește inventarul pe loturi pentru corectarea cantității.';
  end if;
  if min_qty is null or min_qty not between 0 and 999999.999 or round(min_qty,3)<>min_qty
    or reason is null or length(btrim(reason)) not between 1 and 100 or reason !~ '[^[:space:]]'
    then raise invalid_parameter_value; end if;
  update qr_service.ingredients i set minimum=min_qty
    where i.venue=v and i.id=ingredient_id and i.stock=expected_stock;
  if not found then raise sqlstate 'PT409' using message='Stocul s-a schimbat. Reîncarcă lista.'; end if;
  perform qr_service.touch(v);
end;
$$;

create or replace function qr_service.record_stock_loss(venue_slug text, ingredient_id uuid,
  quantity numeric, reason text, request_id uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
  perform qr_service.require_capability(venue_slug,'stock');
  raise sqlstate 'PT409' using message='Înregistrează pierderea din gestiunea și lotul selectat.';
end;
$$;

revoke execute on function qr_service.apply_lot_operation(text,uuid,jsonb,text,uuid,text),
  public.post_lot_count(text,uuid,jsonb,text,uuid),public.post_lot_loss(text,uuid,jsonb,text,uuid)
  from public,anon,authenticated,service_role;
grant execute on function public.post_lot_count(text,uuid,jsonb,text,uuid),
  public.post_lot_loss(text,uuid,jsonb,text,uuid) to authenticated;
notify pgrst,'reload schema';
