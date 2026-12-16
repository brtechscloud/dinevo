create table qr_service.stock_stores (
 id uuid primary key default gen_random_uuid(), venue uuid not null references public.menus on delete cascade,
 name text not null check(length(btrim(name)) between 1 and 80),
 kind text not null check(kind in ('kitchen','bar','central')), unique(venue,kind)
);
create table qr_service.stock_store_balances (
 store_id uuid not null references qr_service.stock_stores on delete cascade,
 ingredient_id uuid not null references qr_service.ingredients on delete cascade,
 quantity numeric(16,3) not null default 0, primary key(store_id,ingredient_id)
);
create table qr_service.stock_transfers (
 id uuid primary key default gen_random_uuid(), request_id uuid not null unique,
 source_store uuid not null references qr_service.stock_stores,
 destination_store uuid not null references qr_service.stock_stores,
 status text not null default 'transit' check(status in ('transit','received','rejected','reversed')),
 created_at timestamptz not null default clock_timestamp(), resolved_at timestamptz,
 actor uuid not null, resolver uuid, reason text, check(source_store<>destination_store)
);
create table qr_service.stock_transfer_lines (
 transfer_id uuid not null references qr_service.stock_transfers on delete cascade,
 source_ingredient uuid not null references qr_service.ingredients,
 destination_ingredient uuid not null references qr_service.ingredients,
 quantity numeric(12,3) not null check(quantity between 0.001 and 999999.999),
 primary key(transfer_id,source_ingredient)
);
create index transfers_source on qr_service.stock_transfers(source_store,created_at desc);
create index transfers_destination on qr_service.stock_transfers(destination_store,created_at desc);
alter table qr_service.stock_stores enable row level security;
alter table qr_service.stock_store_balances enable row level security;
alter table qr_service.stock_transfers enable row level security;
alter table qr_service.stock_transfer_lines enable row level security;
revoke all on qr_service.stock_stores,qr_service.stock_store_balances,qr_service.stock_transfers,
 qr_service.stock_transfer_lines from public,anon,authenticated,service_role;

create function qr_service.add_default_stores() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 insert into qr_service.stock_stores(venue,name,kind)
 values(new.id,'Bucătărie','kitchen'),(new.id,'Bar','bar');
 return new;
end; $$;
create trigger add_default_stores after insert on public.menus
 for each row execute function qr_service.add_default_stores();
insert into qr_service.stock_stores(venue,name,kind)
 select m.id,s.name,s.kind from public.menus m cross join
 (values ('Bucătărie','kitchen'),('Bar','bar')) s(name,kind);
insert into qr_service.stock_store_balances(store_id,ingredient_id,quantity)
 select s.id,i.id,i.stock from qr_service.ingredients i
 join qr_service.stock_stores s on s.venue=i.venue and s.kind='kitchen';

-- Ordinary movements partition service stock, consuming kitchen first and then bar.
create function qr_service.partition_stock_move() returns trigger
language plpgsql security definer set search_path='' as $$
declare v uuid; chosen uuid; kitchen uuid; bar uuid; available numeric; remaining numeric:=new.delta;
begin
 select venue into strict v from qr_service.ingredients where id=new.ingredient_id;
 chosen:=nullif(current_setting('qr_service.transfer_store',true),'')::uuid;
 if chosen is not null then
  if not exists(select from qr_service.stock_stores where id=chosen and venue=v and kind<>'central')
    then raise invalid_parameter_value; end if;
  insert into qr_service.stock_store_balances as b(store_id,ingredient_id,quantity)
   values(chosen,new.ingredient_id,new.delta)
   on conflict(store_id,ingredient_id) do update set quantity=b.quantity+excluded.quantity;
  return new;
 end if;
 select id into strict kitchen from qr_service.stock_stores where venue=v and kind='kitchen';
 select id into strict bar from qr_service.stock_stores where venue=v and kind='bar';
 if remaining<0 then
  select coalesce((select quantity from qr_service.stock_store_balances
   where store_id=kitchen and ingredient_id=new.ingredient_id),0) into available;
  available:=least(greatest(available,0),-remaining);
  if available>0 then
   insert into qr_service.stock_store_balances as b values(kitchen,new.ingredient_id,-available)
    on conflict(store_id,ingredient_id) do update set quantity=b.quantity+excluded.quantity;
   remaining:=remaining+available;
  end if;
  if remaining<0 then
   select coalesce((select quantity from qr_service.stock_store_balances
    where store_id=bar and ingredient_id=new.ingredient_id),0) into available;
   available:=least(greatest(available,0),-remaining);
   if available>0 then
    insert into qr_service.stock_store_balances as b values(bar,new.ingredient_id,-available)
     on conflict(store_id,ingredient_id) do update set quantity=b.quantity+excluded.quantity;
    remaining:=remaining+available;
   end if;
  end if;
 end if;
 if remaining<>0 then
  insert into qr_service.stock_store_balances as b values(kitchen,new.ingredient_id,remaining)
   on conflict(store_id,ingredient_id) do update set quantity=b.quantity+excluded.quantity;
 end if;
 return new;
end; $$;
create trigger partition_stock_move after insert on qr_service.stock_moves
 for each row execute function qr_service.partition_stock_move();

-- Central stock and stock in transit are excluded from recipe availability.
create function qr_service.store_move(store uuid,ingredient uuid,amount numeric,label text)
returns void language plpgsql set search_path='' as $$
declare k text; previous text;
begin
 select kind into strict k from qr_service.stock_stores where id=store;
 if k='central' then
  insert into qr_service.stock_store_balances as b values(store,ingredient,amount)
   on conflict(store_id,ingredient_id) do update set quantity=b.quantity+excluded.quantity;
 else
  previous:=current_setting('qr_service.transfer_store',true);
  perform set_config('qr_service.transfer_store',store::text,true);
  perform qr_service.move_stock(ingredient,amount,label);
  perform set_config('qr_service.transfer_store',coalesce(previous,''),true);
 end if;
end; $$;
create function qr_service.create_stock_store(venue_slug text,store_name text)
returns void language plpgsql security definer set search_path='' as $$
declare v uuid:=qr_service.require_capability(venue_slug,'stock');
begin
 if coalesce(length(btrim(store_name)),0) not between 1 and 80 then raise invalid_parameter_value; end if;
 perform m.id from public.menus m where m.id=v for share;
 if not exists(select from qr_service.company_venues where venue=v) then
  raise sqlstate 'PT409' using message='Asociază locația unei firme înainte de a crea depozitul.';
 end if;
 insert into qr_service.stock_stores(venue,name,kind) values(v,btrim(store_name),'central');
 perform qr_service.touch(v);
end; $$;
