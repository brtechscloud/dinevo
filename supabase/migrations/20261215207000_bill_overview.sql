-- Both the queue and membership changes use the allocation for this venue.
-- An invoice line may be split across venues and received in several batches.
create function qr_service.delivery_progress(target uuid, allocation jsonb)
returns table(line integer, quantity numeric, received numeric, last_receipt timestamptz)
language sql stable security invoker set search_path = '' as $$
  select a.line, a.quantity, coalesce(t.received, 0), t.last_receipt
  from jsonb_to_recordset(allocation) a(line integer, quantity numeric)
  left join (
    select p.line, sum(p.quantity) as received, max(r.created_at) as last_receipt
    from qr_service.bill_receipts r
    cross join lateral jsonb_to_recordset(r.lines) p(line integer, quantity numeric)
    where r.delivery = target
    group by p.line
  ) t on t.line = a.line
$$;

create function qr_service.guard_company_unlink() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and (new.company, new.venue) is not distinct from (old.company, old.venue)
    then return new; end if;

  if exists (
    select from qr_service.bill_deliveries d
    join qr_service.company_bills b on b.id = d.bill_id
    cross join lateral qr_service.delivery_progress(d.id, d.lines) p
    where d.venue = old.venue and b.company = old.company and p.received < p.quantity
  ) then
    raise exception 'Finalizează recepțiile în așteptare înainte de a scoate locația din firmă.'
      using errcode = 'PT409';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;
create trigger guard_company_unlink before delete or update on qr_service.company_venues
for each row execute function qr_service.guard_company_unlink();

create function qr_service.company_deliveries(venue_slug text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v uuid := qr_service.require_venue(venue_slug, true);
begin
  return (
    with queue as (
      select d.id, b.id as bill_id, m.slug, m.name as venue, b.supplier, b.number,
        b.issued_on, b.message_id, b.created_at, progress.*
      from qr_service.company_venues current_link
      join qr_service.fiscal_companies f on f.id = current_link.company and f.owner_id = auth.uid()
      join qr_service.company_bills b on b.company = f.id
      join qr_service.bill_deliveries d on d.bill_id = b.id
      join qr_service.company_venues destination on destination.venue = d.venue and destination.company = f.id
      join public.menus m on m.id = destination.venue and m.owner_id = f.owner_id
      cross join lateral (
        select bool_or(p.received < p.quantity) as pending, max(p.last_receipt) as last_receipt,
          jsonb_agg(jsonb_build_object(
            'line', p.line, 'name', b.lines -> p.line -> 'name',
            'unit', b.lines -> p.line -> 'unit', 'unit_bani', b.lines -> p.line -> 'unit_bani',
            'quantity', p.quantity, 'received', p.received
          ) order by p.line) as lines
        from qr_service.delivery_progress(d.id, d.lines) p
      ) progress
      where current_link.venue = v
    ), visible as (
      select * from queue where pending
      union all
      (select * from queue where not pending order by last_receipt desc, id limit 100)
    )
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', q.id, 'bill_id', q.bill_id, 'slug', q.slug, 'venue', q.venue,
      'supplier', q.supplier, 'number', q.number, 'issued_on', q.issued_on, 'message_id', q.message_id,
      'lines', q.lines, 'receipts', coalesce((
        select jsonb_agg(jsonb_build_object(
          'created_at', r.created_at,
          'lines', (select jsonb_agg(jsonb_build_object('line', p.line, 'quantity', p.quantity) order by p.line)
                    from jsonb_to_recordset(r.lines) p(line integer, quantity numeric))
        ) order by r.created_at, r.id)
        from qr_service.bill_receipts r where r.delivery = q.id
      ), '[]'::jsonb)
    ) order by q.pending desc, case when q.pending then q.created_at end,
      q.last_receipt desc, q.id), '[]'::jsonb)
    from visible q
  );
end;
$$;

-- Fetch the legal buyer, the permitted destinations and the queue in a single snapshot.
create function qr_service.company_intake(venue_slug text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v uuid := qr_service.require_venue(venue_slug, true);
begin
  return coalesce((
    select jsonb_build_object(
      'company', jsonb_build_object(
        'cif', f.cif, 'name', f.name,
        'locations', (
          select jsonb_agg(jsonb_build_object('slug', m.slug, 'name', m.name) order by m.name, m.slug)
          from qr_service.company_venues cv join public.menus m on m.id = cv.venue
          where cv.company = f.id and m.owner_id = f.owner_id
        )
      ),
      'deliveries', qr_service.company_deliveries(venue_slug)
    )
    from qr_service.company_venues link join qr_service.fiscal_companies f on f.id = link.company
    where link.venue = v and f.owner_id = auth.uid()
  ), '{"deliveries":[]}'::jsonb);
end;
$$;

create function public.company_intake(venue_slug text) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select qr_service.company_intake($1)
$$;
revoke execute on function qr_service.delivery_progress, qr_service.guard_company_unlink,
  qr_service.company_deliveries, qr_service.company_intake, public.company_intake
  from public, anon, authenticated, service_role;
grant execute on function qr_service.company_intake, public.company_intake to authenticated;

notify pgrst, 'reload schema';
