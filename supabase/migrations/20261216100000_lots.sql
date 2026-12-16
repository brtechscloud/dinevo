-- Physical stock and usable stock have different meanings. A lot is shared
-- across transfers, while each store and local ingredient has its own balance.
create function qr_service.lot_today() returns date
language sql stable set search_path = '' as $$
  select (now() at time zone 'Europe/Bucharest')::date
$$;

create table qr_service.stock_lots (
  id uuid primary key default gen_random_uuid(),
  ingredient_id uuid references qr_service.ingredients on delete set null,
  origin text not null,
  lot_code text check (length(btrim(lot_code)) between 1 and 100),
  received_on date not null default qr_service.lot_today(),
  expires_on date check (isfinite(expires_on)),
  unit_bani integer check (unit_bani between 0 and 99999999),
  receipt_id uuid references qr_service.bill_receipts on delete set null,
  receipt_line integer,
  supplier text,
  document text,
  unique (receipt_id, receipt_line)
);

create table qr_service.lot_balances (
  store_id uuid not null references qr_service.stock_stores on delete cascade,
  ingredient_id uuid not null references qr_service.ingredients on delete cascade,
  lot_id uuid not null references qr_service.stock_lots,
  quantity numeric(16,3) not null,
  revision bigint not null default 1,
  primary key (store_id, ingredient_id, lot_id)
);
create index lot_by_ingredient on qr_service.lot_balances(ingredient_id, store_id) where quantity <> 0;
create index lot_by_origin on qr_service.lot_balances(lot_id);

create table qr_service.lot_movements (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null,
  ingredient_id uuid not null,
  lot_id uuid not null,
  kind text not null,
  ref uuid,
  delta numeric(16,3) not null,
  balance numeric(16,3) not null,
  reason text not null,
  recorded_at timestamptz not null default clock_timestamp(),
  actor uuid,
  actor_label text not null,
  foreign key (store_id, ingredient_id, lot_id)
    references qr_service.lot_balances on delete cascade
);
create index lot_timeline on qr_service.lot_movements(lot_id, recorded_at);
create index store_timeline on qr_service.lot_movements(store_id, recorded_at desc);
create index lot_reference on qr_service.lot_movements(ref, ingredient_id) where ref is not null;

alter table qr_service.stock_lots enable row level security;
alter table qr_service.lot_balances enable row level security;
alter table qr_service.lot_movements enable row level security;
revoke all on qr_service.stock_lots, qr_service.lot_balances, qr_service.lot_movements
  from public, anon, authenticated, service_role;

-- A historical NIR is conclusive only if there was no later withdrawal.
-- Prior releases posted receipts to the kitchen. Never reconstruct origin
-- by parsing movement labels, or allocate the same opening stock twice.
do $$
declare
  b record;
  r record;
  lot_key uuid;
  unassigned numeric;
begin
  lock table qr_service.stock_store_balances in share row exclusive mode;
  for b in
    select s.kind, s.venue, x.*, i.unit_bani
      from qr_service.stock_store_balances x
      join qr_service.stock_stores s on s.id=x.store_id
      join qr_service.ingredients i on i.id=x.ingredient_id
      where x.quantity <> 0
  loop
    unassigned := b.quantity;
    if b.kind='kitchen' and unassigned > 0 then
      for r in
        select br.id, br.nir_number, br.actor, br.created_at, br.received_on,
          cb.supplier, cb.number, x.*
        from qr_service.bill_receipts br
        join qr_service.bill_deliveries d on d.id=br.delivery and d.venue=b.venue
        join qr_service.company_bills cb on cb.id=d.bill_id
        cross join lateral jsonb_to_recordset(br.lines) x(
          line integer, ingredient_id uuid, quantity numeric, lot text, expires_on date, unit_bani integer
        )
        where x.ingredient_id=b.ingredient_id and not exists (
          select from qr_service.stock_moves m
          where m.ingredient_id=b.ingredient_id and m.delta<0 and m.recorded_at>=br.created_at
        )
        order by br.created_at desc, br.id, x.line
      loop
        exit when r.quantity > unassigned;
        insert into qr_service.stock_lots
          (ingredient_id,origin,lot_code,received_on,expires_on,unit_bani,receipt_id,receipt_line,supplier,document)
        values (b.ingredient_id,'receipt',nullif(btrim(r.lot),''),r.received_on,r.expires_on,r.unit_bani,
          r.id,r.line,r.supplier,'NIR ' || r.nir_number || ' · Factură ' || r.number)
        returning id into lot_key;
        insert into qr_service.lot_balances(store_id,ingredient_id,lot_id,quantity)
          values(b.store_id,b.ingredient_id,lot_key,r.quantity);
        insert into qr_service.lot_movements
          (store_id,ingredient_id,lot_id,kind,ref,delta,balance,reason,recorded_at,actor,actor_label)
        values(b.store_id,b.ingredient_id,lot_key,'receipt',r.id,r.quantity,r.quantity,
          'NIR '||r.nir_number,r.created_at,r.actor,
          coalesce((select st.name from qr_service.staff st where st.account=r.actor and st.venue=b.venue),
            (select 'Proprietar' from public.menus m where m.id=b.venue and m.owner_id=r.actor),'Recepție anterioară'));
        unassigned := unassigned-r.quantity;
      end loop;
    end if;
    if unassigned<>0 then
      insert into qr_service.stock_lots(ingredient_id,origin,unit_bani,document)
        values(b.ingredient_id,'opening',b.unit_bani,'Sold anterior evidenței pe loturi')
        returning id into lot_key;
      insert into qr_service.lot_balances(store_id,ingredient_id,lot_id,quantity)
        values(b.store_id,b.ingredient_id,lot_key,unassigned);
      insert into qr_service.lot_movements
        (store_id,ingredient_id,lot_id,kind,delta,balance,reason,actor_label)
        values(b.store_id,b.ingredient_id,lot_key,'opening',unassigned,unassigned,
          'Sold anterior evidenței pe loturi','Migrare');
    end if;
  end loop;
end;
$$;

create function qr_service.usable_stock(ingredient uuid) returns numeric
language sql stable set search_path = '' as $$
  select greatest(0,coalesce(sum(b.quantity),0))
  from qr_service.lot_balances b
  join qr_service.stock_lots l on l.id=b.lot_id
  join qr_service.stock_stores s on s.id=b.store_id
  where b.ingredient_id=$1 and s.kind in ('kitchen','bar')
    and b.quantity<>0 and (l.expires_on is null or l.expires_on>=qr_service.lot_today())
$$;

-- Private, called only after the parent RPC has checked access, locked the
-- operation and deduplicated it. Lock the ingredient first on every path.
create function qr_service.post_lot(
  store uuid, ingredient uuid, lot uuid, delta numeric, kind text, ref uuid, reason text
) returns void language plpgsql set search_path='' as $$
declare
  venue_id uuid;
  old_qty numeric;
  new_qty numeric;
  operator_name text;
  previous_store text := current_setting('qr_service.transfer_store', true);
  store_kind text;
  aggregate_qty numeric;
begin
  if $4 is null or $4=0 or round($4,3)<>$4 or $4::text in ('NaN','Infinity','-Infinity')
    or $5 is null or $5 not in ('opening','receipt','supplier_return','dispatch','receive','reject','reverse','consumption','loss','count')
    or nullif(btrim($7),'') is null then raise invalid_parameter_value; end if;
  select i.venue,s.kind into strict venue_id,store_kind from qr_service.ingredients i
    join qr_service.stock_stores s on s.venue=i.venue and s.id=$1
    where i.id=$2 for update of i;
  select b.quantity into old_qty from qr_service.lot_balances b
    where b.store_id=$1 and b.ingredient_id=$2 and b.lot_id=$3 for update;
  new_qty := coalesce(old_qty,0)+$4;
  if new_qty<0 then
    raise sqlstate 'PT409' using message='Cantitatea depășește soldul lotului din gestiunea selectată.';
  end if;
  if $5 in ('consumption','dispatch') and exists (
    select from qr_service.stock_lots l where l.id=$3 and l.expires_on<qr_service.lot_today()
  ) then raise sqlstate 'PT409' using message='Lotul a expirat.'; end if;
  insert into qr_service.lot_balances as b(store_id,ingredient_id,lot_id,quantity)
    values ($1,$2,$3,new_qty)
    on conflict on constraint lot_balances_pkey
    do update set quantity=excluded.quantity,revision=b.revision+1;
  operator_name := coalesce(
    (select st.name from qr_service.staff st where st.venue=venue_id and st.account=auth.uid()),
    (select 'Proprietar' from public.menus m where m.id=venue_id and m.owner_id=auth.uid()),
    case when $5 in ('reject','reverse') then 'Echipă parteneră' else 'Sistem' end
  );
  insert into qr_service.lot_movements
    (store_id,ingredient_id,lot_id,kind,ref,delta,balance,reason,actor,actor_label)
    values ($1,$2,$3,$5,$6,$4,new_qty,$7,auth.uid(),operator_name);
  if store_kind='central' then
    perform qr_service.store_move($1,$2,$4,$7);
  else
    -- Store the lot price in the service journal without replacing the
    -- ingredient's planning price. The partition trigger updates this store.
    perform set_config('qr_service.transfer_store',$1::text,true);
    update qr_service.ingredients i set stock=i.stock+$4 where i.id=$2
      returning i.stock into strict aggregate_qty;
    insert into qr_service.stock_moves(ingredient_id,reason,delta,balance,unit_bani,movement_kind)
      select $2,$7,$4,aggregate_qty,l.unit_bani,
        case when $5 in ('loss','consumption') then $5 else 'other' end
      from qr_service.stock_lots l where l.id=$3;
    perform set_config('qr_service.transfer_store',coalesce(previous_store,''),true);
  end if;
end;
$$;

-- Reject any legacy or future quantity writer that skips the lot journal.
create function qr_service.check_store_lots() returns trigger
language plpgsql set search_path='' as $$
begin
  if new.quantity is distinct from (select coalesce(sum(b.quantity),0) from qr_service.lot_balances b
    where b.store_id=new.store_id and b.ingredient_id=new.ingredient_id) then
    raise sqlstate 'PT409' using message='Soldul gestiunii diferă de totalul loturilor.';
  end if;
  return new;
end;
$$;
create trigger check_store_lots after insert or update of quantity on qr_service.stock_store_balances
  for each row execute function qr_service.check_store_lots();

create or replace function qr_service.add_ingredient(venue_slug text, item_name text, unit_code text,
    opening_qty numeric, min_qty numeric, initial_unit_bani integer default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v uuid;
  ingredient uuid;
  kitchen uuid;
  opening_lot uuid;
begin
  select id into v from public.menus where slug = $1;
  if not (qr_service.can_venue(v, 'stock') or qr_service.can_venue(v, 'receive')) then raise insufficient_privilege; end if;
  if $6 is not null and not qr_service.can_venue(v, 'costs') then raise insufficient_privilege; end if;
  if opening_qty is null or opening_qty not between 0 and 999999.999
      or round(opening_qty, 3) <> opening_qty or round(min_qty, 3) <> min_qty then
    raise invalid_parameter_value;
  end if;
  insert into qr_service.ingredients (venue, name, unit, minimum, unit_bani)
    values (v, btrim(item_name), unit_code, min_qty, initial_unit_bani) returning id into ingredient;
  if opening_qty > 0 then
    select id into strict kitchen from qr_service.stock_stores where venue=v and kind='kitchen';
    insert into qr_service.stock_lots(ingredient_id,origin,unit_bani,document)
      values(ingredient,'opening',$6,'Stoc inițial') returning id into opening_lot;
    perform qr_service.post_lot(kitchen,ingredient,opening_lot,opening_qty,'opening',null,'Stoc inițial');
  end if;
  perform qr_service.touch(v);
end;
$$;

revoke all on function qr_service.lot_today, qr_service.usable_stock, qr_service.post_lot,
  qr_service.check_store_lots from public, anon, authenticated, service_role;
