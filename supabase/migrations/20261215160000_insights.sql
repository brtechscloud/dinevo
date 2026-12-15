-- One private, venue-scoped profile per signed-in customer. Never return auth IDs or email.
create table qr_service.customer_profiles (
  venue uuid not null references public.menus on delete cascade,
  account uuid not null references auth.users on delete cascade,
  nickname text not null default '' check (char_length(nickname) <= 60),
  preferences text not null default '' check (char_length(preferences) <= 500),
  redeemed bigint not null default 0 check (redeemed >= 0),
  revision integer not null default 0,
  primary key (venue, account)
);
alter table qr_service.customer_profiles enable row level security;
revoke all on qr_service.customer_profiles from public, anon, authenticated, service_role;

-- A shared checkout produces separate orders by guest. Grouping by account and visit
-- also folds re-joins into a single visit. Closing a visit requires full settlement.
create view qr_service.customer_visits with (security_invoker = true) as
select v.venue, g.account, v.id as visit, v.point_label, max(g.joined_at) as last_seen,
       encode(sha256(uuid_send(v.venue) || uuid_send(g.account)), 'hex') as customer_ref,
       coalesce(sum(i.quantity::bigint * i.unit_bani) filter (where v.closed_at is not null), 0)::bigint as paid_bani
from qr_service.visits v
join qr_service.guests g on g.visit = v.id
left join qr_service.orders o on o.visit = v.id and o.guest = g.id
left join qr_service.order_items i on i.order_id = o.id
where g.account is not null
group by v.id, g.account;
revoke all on qr_service.customer_visits from public, anon, authenticated, service_role;

create function qr_service.customers(venue_slug text, search_term text, page_index integer)
returns table (
  ref text, nickname text, preferences text, revision integer, visits bigint, last_seen timestamptz,
  last_point text, paid_bani bigint, available_points bigint, redeemed bigint, total_rows bigint
)
language plpgsql stable security definer set search_path = '' as $$
declare
  venue_id uuid := qr_service.require_venue(venue_slug, true);
begin
  return query
  with totals as (
    select c.account, c.customer_ref, count(*) as visits, max(c.last_seen) as last_seen,
           (array_agg(c.point_label order by c.last_seen desc))[1] as last_point,
           sum(c.paid_bani)::bigint as paid_bani
    from qr_service.customer_visits c
    where c.venue = venue_id
    group by c.account, c.customer_ref
  )
  select t.customer_ref, coalesce(p.nickname, ''), coalesce(p.preferences, ''), coalesce(p.revision, 0),
         t.visits, t.last_seen, t.last_point, t.paid_bani,
         t.paid_bani / 1000 - coalesce(p.redeemed, 0), coalesce(p.redeemed, 0), count(*) over ()
  from totals t left join qr_service.customer_profiles p on p.venue = venue_id and p.account = t.account
  where strpos(lower(concat_ws(' ', p.nickname, t.last_point, left(t.customer_ref, 8))), lower(btrim(search_term))) > 0
  order by t.last_seen desc, t.customer_ref
  limit 25 offset greatest(page_index, 0)::bigint * 25;
end;
$$;

create function qr_service.customer_history(venue_slug text, customer_ref text, page_index integer)
returns table (
  order_id uuid, ordered_at timestamptz, point_label text, items text, total_bani bigint,
  settled boolean, total_rows bigint
)
language plpgsql stable security definer set search_path = '' as $$
declare
  venue_id uuid := qr_service.require_venue(venue_slug, true);
begin
  return query
  select o.id, o.created_at, v.point_label,
         string_agg(i.quantity || ' × ' || i.name, ', ' order by i.name, i.id),
         sum(i.quantity::bigint * i.unit_bani)::bigint, v.closed_at is not null, count(*) over ()
  from qr_service.orders o
  join qr_service.visits v on v.id = o.visit and v.venue = o.venue
  join qr_service.guests g on g.id = o.guest and g.visit = v.id
  join qr_service.order_items i on i.order_id = o.id
  where o.venue = venue_id and g.account is not null
    and encode(sha256(uuid_send(venue_id) || uuid_send(g.account)), 'hex') = customer_ref
  group by o.id, v.id
  order by o.created_at desc, o.id
  limit 10 offset greatest(page_index, 0)::bigint * 10;
end;
$$;

-- The same revision protects both profile edits and point redemption on uncertain retries.
create function qr_service.save_customer(
  venue_slug text, customer_ref text, display_name text, notes text, spend_points integer, expected_revision integer
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  venue_id uuid := qr_service.require_venue(venue_slug, true);
  customer_id uuid;
  earned bigint;
  profile qr_service.customer_profiles%rowtype;
begin
  if display_name is null or char_length(btrim(display_name)) > 60 or notes is null
     or char_length(btrim(notes)) > 500 or spend_points is null or spend_points < 0 then
    raise invalid_parameter_value;
  end if;
  select c.account, sum(c.paid_bani)::bigint / 1000 into strict customer_id, earned
  from qr_service.customer_visits c where c.venue = venue_id and c.customer_ref = $2
  group by c.account;
  insert into qr_service.customer_profiles(venue, account)
  values (venue_id, customer_id) on conflict do nothing;
  select * into strict profile from qr_service.customer_profiles
  where venue = venue_id and account = customer_id for update;
  if profile.revision is distinct from expected_revision then raise serialization_failure; end if;
  if profile.redeemed + spend_points > earned then raise invalid_parameter_value; end if;
  update qr_service.customer_profiles
  set nickname = btrim(display_name), preferences = btrim(notes),
      redeemed = redeemed + spend_points, revision = revision + 1
  where venue = venue_id and account = customer_id;
  perform qr_service.touch(venue_id);
end;
$$;

-- Reconcile visits, payments and order lines independently. Summing a join of lines
-- with split tenders would multiply both revenue and cost. NULL cost means unknown.
create function qr_service.insights(venue_slug text, span_days integer) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  venue_id uuid := qr_service.require_venue(venue_slug, true);
  starts_at timestamptz;
begin
  if span_days is null or span_days not in (1, 7, 30, 90) then raise invalid_parameter_value; end if;
  starts_at := ((now() at time zone 'Europe/Bucharest')::date + 1 - span_days)::timestamp at time zone 'Europe/Bucharest';
  return (
    with visits as (
      select v.id, v.party_size, v.assignee, v.assignee_name,
             extract(epoch from (v.closed_at - v.opened_at)) as seconds
      from qr_service.visits v where v.venue = venue_id and v.closed_at between starts_at and now()
    ), payments as (
      select p.visit, sum(p.amount_bani) as paid, sum(p.tip_bani) as tips
      from qr_service.payments p join visits v on v.id = p.visit group by p.visit
    ), sessions as (
      select v.*, coalesce(p.paid, 0) as paid, coalesce(p.tips, 0) as tips
      from visits v left join payments p on p.visit = v.id
    ), lines as (
      select i.name, i.quantity, i.unit_bani::bigint * i.quantity as revenue, i.cost_bani,
             extract(epoch from (i.ready_at - o.created_at)) as ready_seconds
      from visits v join qr_service.orders o on o.visit = v.id and o.venue = venue_id
      join qr_service.order_items i on i.order_id = o.id
    ), products as (
      select name, sum(quantity) as quantity, sum(revenue) as revenue,
             sum(quantity) filter (where cost_bani is null) as missing,
             sum(cost_bani) as cost, sum(revenue - cost_bani) as margin,
             round(avg(ready_seconds)) as preparation
      from lines group by name
    ), staff as (
      select coalesce(assignee_name, 'Fără alocare') as name, count(*) as visits,
             sum(party_size) as guests, sum(paid) as paid, sum(tips) as tips,
             round(avg(seconds)) as duration
      from sessions group by assignee, assignee_name
    )
    select jsonb_build_object(
      'visits', count(*), 'guests', coalesce(sum(party_size), 0),
      'paid', coalesce(sum(paid), 0), 'tips', coalesce(sum(tips), 0),
      'duration', coalesce(round(avg(seconds)), 0),
      'staff', coalesce((select jsonb_agg(s order by s.paid desc, s.name) from staff s), '[]'),
      'products', coalesce((select jsonb_agg(p order by p.revenue desc, p.name) from products p), '[]')
    ) from sessions
  );
end;
$$;

create function public.customers(venue_slug text, search_term text, page_index integer)
returns table (
  ref text, nickname text, preferences text, revision integer, visits bigint, last_seen timestamptz,
  last_point text, paid_bani bigint, available_points bigint, redeemed bigint, total_rows bigint
)
language sql stable set search_path = '' as $$ select * from qr_service.customers($1, $2, $3) $$;
create function public.customer_history(venue_slug text, customer_ref text, page_index integer)
returns table (
  order_id uuid, ordered_at timestamptz, point_label text, items text, total_bani bigint,
  settled boolean, total_rows bigint
)
language sql stable set search_path = '' as $$ select * from qr_service.customer_history($1, $2, $3) $$;
create function public.save_customer(
  venue_slug text, customer_ref text, display_name text, notes text, spend_points integer, expected_revision integer
) returns void language sql set search_path = '' as $$ select qr_service.save_customer($1, $2, $3, $4, $5, $6) $$;
create function public.venue_insights(venue_slug text, span_days integer) returns jsonb
language sql stable set search_path = '' as $$ select qr_service.insights($1, $2) $$;

revoke execute on function qr_service.customers, qr_service.customer_history, qr_service.save_customer,
  qr_service.insights, public.customers, public.customer_history, public.save_customer, public.venue_insights
  from public, anon, authenticated, service_role;
grant execute on function qr_service.customers, qr_service.customer_history, qr_service.save_customer,
  qr_service.insights, public.customers, public.customer_history, public.save_customer, public.venue_insights
  to authenticated;
