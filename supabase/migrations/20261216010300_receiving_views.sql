-- Project the local queue without exposing other venues, supplier costs or
-- financial credits to staff who lack the corresponding capability.
create function qr_service.receipt_document(venue_slug text, receipt_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v uuid := qr_service.require_capability(venue_slug, 'receive');
  doc jsonb;
begin
  select r.document into doc from qr_service.bill_receipts r
    join qr_service.bill_deliveries d on d.id = r.delivery
    where r.id = receipt_id and d.venue = v;
  if not found then raise insufficient_privilege; end if;
  if qr_service.can_venue(v, 'costs') then
    return doc || jsonb_build_object('total_bani', (
      select round(sum(p.quantity * p.unit_bani)) from jsonb_to_recordset(doc->'lines')
        p(quantity numeric, unit_bani integer)
    ));
  end if;
  return doc || jsonb_build_object('lines', (
    select jsonb_agg(e - 'unit_bani' order by (e->>'line')::integer)
    from jsonb_array_elements(doc->'lines') e
  ));
end;
$$;

create function public.bill_receipt_document(venue_slug text, receipt_id uuid)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select qr_service.receipt_document($1,$2)
$$;

create or replace function qr_service.company_intake(venue_slug text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v uuid := qr_service.require_venue(venue_slug);
  owner_view boolean;
  can_receive boolean := qr_service.can_venue(v, 'receive');
  can_transfer boolean := qr_service.can_venue(v, 'transfer');
  can_costs boolean := qr_service.can_venue(v, 'costs');
  firm uuid;
  result jsonb;
begin
  select m.owner_id = auth.uid() into owner_view from public.menus m where m.id = v;
  if not (owner_view or can_receive or can_transfer) then raise insufficient_privilege; end if;
  select f.id into firm from qr_service.company_venues cv
    join qr_service.fiscal_companies f on f.id = cv.company
    join public.menus m on m.id = cv.venue and m.owner_id = f.owner_id
    where cv.venue = v;
  result := jsonb_build_object('permissions', jsonb_build_object(
    'receive', can_receive, 'transfer', can_transfer, 'supply', owner_view,
    'costs', can_costs, 'finance', owner_view
  ), 'deliveries', '[]'::jsonb);
  if firm is null then return result; end if;

  result := result || (
    select jsonb_build_object('company', jsonb_build_object(
      'cif', f.cif, 'name', f.name, 'locations', coalesce((
        select jsonb_agg(jsonb_build_object('slug', m.slug, 'name', m.name) order by m.name, m.slug)
        from qr_service.company_venues cv join public.menus m on m.id = cv.venue and m.owner_id = f.owner_id
        where cv.company = f.id and (owner_view or m.id = v or
          (can_transfer and qr_service.can_venue(m.id, 'transfer')))
      ), '[]'::jsonb)
    )) from qr_service.fiscal_companies f where f.id = firm
  );

  return result || jsonb_build_object('deliveries', (
    with queue as (
      select d.id, d.venue as venue_id, b.id bill_id, m.slug, m.name venue, b.supplier, b.supplier_cif, b.number,
        b.issued_on, b.message_id, b.created_at, b.lines source_lines,
        exists (select from qr_service.bill_progress(d.id) p where p.remaining > 0) pending,
        (select max(t) from (
          select r.created_at t from qr_service.bill_receipts r where r.delivery = d.id
          union all select e.created_at from qr_service.bill_events e
            where e.delivery = d.id or e.destination = d.id
        ) times) last_action
      from qr_service.company_bills b join qr_service.bill_deliveries d on d.bill_id = b.id
      join public.menus m on m.id = d.venue
      join qr_service.company_venues cv on cv.venue = d.venue and cv.company = b.company
      join qr_service.fiscal_companies f on f.id = b.company and f.owner_id = m.owner_id
      where b.company = firm and (owner_view or d.venue = v)
    ), visible as (
      select * from queue where pending
      union all
      (select * from queue where not pending order by last_action desc nulls last, id limit 100)
    )
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', q.id, 'bill_id', q.bill_id, 'slug', q.slug, 'venue', q.venue,
      'supplier', q.supplier, 'supplier_cif', case when owner_view then q.supplier_cif end, 'number', q.number, 'issued_on', q.issued_on,
      'message_id', case when owner_view then q.message_id end,
      'lines', coalesce((
        select jsonb_agg(jsonb_build_object(
          'line', p.line, 'name', q.source_lines -> p.line -> 'name',
          'unit', q.source_lines -> p.line -> 'unit', 'quantity', p.quantity,
          'original_quantity', p.original_quantity, 'received', p.received, 'closed', p.closed,
          'remaining', p.remaining, 'transferred', coalesce((
            select sum(x.quantity) from qr_service.bill_events e
              cross join lateral jsonb_to_recordset(e.details) x(line integer, quantity numeric)
            where e.kind = 'transfer' and e.delivery = q.id and x.line = p.line
          ), 0)
        ) || case when can_costs then jsonb_build_object('unit_bani', q.source_lines -> p.line -> 'unit_bani')
          else '{}'::jsonb end order by p.line)
        from qr_service.bill_progress(q.id) p
      ), '[]'::jsonb),
      'receipts', coalesce((
        select jsonb_agg(jsonb_build_object('id', r.id, 'number', r.nir_number,
          'received_on', r.received_on, 'created_at', r.created_at, 'lines', (
            select jsonb_agg((case when can_costs then e else e - 'unit_bani' end) ||
              jsonb_build_object('returned', coalesce((
                select sum(x.quantity) from qr_service.bill_events t
                  cross join lateral jsonb_to_recordset(t.details) x(line integer, quantity numeric)
                where t.kind = 'return' and t.receipt = r.id and x.line = (e->>'line')::integer
              ), 0)) order by (e->>'line')::integer)
            from jsonb_array_elements(r.lines) e
          )
        ) order by r.created_at, r.id)
        from qr_service.bill_receipts r where r.delivery = q.id
      ), '[]'::jsonb),
      'resolutions', coalesce((
        select jsonb_agg(jsonb_build_object('id', e.id, 'created_at', e.created_at, 'lines',
          case when e.kind = 'close' then (
            select jsonb_agg(x || jsonb_build_object('kind', 'closed', 'reason', e.reason)
              order by (x->>'line')::integer) from jsonb_array_elements(e.details) x
          ) else e.details end
        ) order by e.created_at, e.id) from qr_service.bill_events e
        where e.delivery = q.id and e.kind in ('resolve','close')
      ), '[]'::jsonb),
      'transfers', coalesce((
        select jsonb_agg(jsonb_build_object('id', e.id, 'created_at', e.created_at, 'reason', e.reason,
          'from_slug', case when owner_view or qr_service.can_venue(src.id, 'transfer') then src.slug end,
          'to_slug', case when owner_view or qr_service.can_venue(dst.id, 'transfer') then dst.slug end,
          'lines', e.details
        ) order by e.created_at, e.id)
        from qr_service.bill_events e join qr_service.bill_deliveries sd on sd.id = e.delivery
        join qr_service.bill_deliveries dd on dd.id = e.destination
        join public.menus src on src.id = sd.venue join public.menus dst on dst.id = dd.venue
        where e.kind = 'transfer' and (e.delivery = q.id or e.destination = q.id)
      ), '[]'::jsonb),
      'returns', coalesce((
        select jsonb_agg(jsonb_build_object('id', e.id, 'receipt_id', e.receipt, 'reason', e.reason,
          'created_at', e.created_at, 'lines', e.details) order by e.created_at, e.id)
        from qr_service.bill_events e where e.delivery = q.id and e.kind = 'return'
      ), '[]'::jsonb),
      'bill_lines', case when owner_view then q.source_lines end,
      'storno', case when owner_view then coalesce((
        select jsonb_agg(jsonb_build_object('id', e.id, 'reference', e.reason, 'amount_bani', e.amount_bani,
          'created_at', e.created_at, 'lines', e.details) order by e.created_at, e.id)
        from qr_service.bill_events e where e.bill = q.bill_id and e.kind = 'storno'
      ), '[]'::jsonb) end
    ) order by q.pending desc, case when q.pending then q.created_at end, q.last_action desc, q.id), '[]'::jsonb)
    from visible q
  ));
end;
$$;

-- An unlink must also account for quantities moved into or out of a venue.
create or replace function qr_service.guard_company_unlink() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and (new.company, new.venue) is not distinct from (old.company, old.venue)
    then return new; end if;
  if exists (
    select from qr_service.bill_deliveries d
    join qr_service.company_bills b on b.id = d.bill_id
    cross join lateral qr_service.bill_progress(d.id) p
    where d.venue = old.venue and b.company = old.company and p.remaining > 0
  ) then raise exception 'Finalizează recepțiile în așteptare înainte de a scoate locația din firmă.'
    using errcode = 'PT409'; end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

revoke execute on function qr_service.receipt_document, public.bill_receipt_document
  from public, anon, authenticated, service_role;
grant execute on function qr_service.receipt_document, public.bill_receipt_document to authenticated;
notify pgrst, 'reload schema';

-- A previously linked venue can be unlinked after completion. Its invoice
-- history still prevents a direct receipt of the same supplier document.
create or replace function qr_service.guard_legacy_receipt() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform from public.menus where id = new.venue for update;
  if exists (select from qr_service.company_venues where venue = new.venue) then
    raise exception 'Repartizează factura în firmă înainte de recepția la locație.' using errcode = 'PT409';
  end if;
  if exists (
    select from qr_service.bill_deliveries d join qr_service.company_bills b on b.id = d.bill_id
    where d.venue = new.venue
      and lower(b.supplier) = lower(btrim(regexp_replace(new.supplier, '[[:space:]]+', ' ', 'g')))
      and lower(b.number) = lower(btrim(regexp_replace(new.number, '[[:space:]]+', ' ', 'g')))
  ) then raise unique_violation using message = 'Factura există deja în istoricul locației.'; end if;
  return new;
end;
$$;
notify pgrst, 'reload schema';
