-- An allocated message is already claimed, even when some goods have not arrived.
create or replace function qr_service.spv_receipt_status(venue_slug text, cif text, stage text, ids text[])
returns table(message_id text, location_name text, invoice_number text)
language plpgsql stable security definer set search_path = '' as $$
declare
  caller uuid := qr_service.spv_owner(venue_slug, cif, stage, ids);
begin
  if (qr_service.spv_context(venue_slug)->>'cif') is distinct from cif then raise insufficient_privilege; end if;
  if stage <> 'prod' then return; end if;
  return query
    select b.message_id, string_agg(m.name, ', ' order by m.name), b.number
    from qr_service.fiscal_companies f join qr_service.company_bills b on b.company = f.id
    join qr_service.bill_deliveries d on d.bill_id = b.id
    join public.menus m on m.id = d.venue and m.owner_id = f.owner_id
    where f.owner_id = caller and f.cif = $2 and b.message_id = any(ids)
    group by b.id
    union all
    select r.message_id, m.name, i.number
    from qr_service.spv_receipts r join qr_service.invoices i on i.id = r.invoice_id
    join public.menus m on m.id = i.venue and m.owner_id = r.owner_id
    where r.owner_id = caller and r.buyer_cif = $2 and r.environment = 'prod' and r.message_id = any(ids);
end;
$$;
