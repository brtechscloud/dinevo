-- One SPV download can supply stock to just one location of an owner.
-- Invoice data, receipt time and the retry key stay on the original invoice.
create table qr_service.spv_receipts (
  invoice_id uuid primary key references qr_service.invoices on delete cascade,
  owner_id uuid not null references qr_service.organizations on delete cascade,
  buyer_cif text not null check (buyer_cif ~ '^[0-9]{2,10}$'),
  environment text not null check (environment in ('test', 'prod')),
  message_id text not null check (message_id ~ '^[0-9]{1,32}$'),
  unique (owner_id, buyer_cif, environment, message_id)
);
alter table qr_service.spv_receipts enable row level security;
revoke all on qr_service.spv_receipts from public, anon, authenticated, service_role;

create function qr_service.spv_owner(venue_slug text, cif text, stage text, ids text[])
returns uuid language plpgsql stable set search_path = '' as $$
begin
  perform qr_service.require_venue(venue_slug, true);
  if cif is null or cif !~ '^[0-9]{2,10}$' or stage is null or stage not in ('test', 'prod')
    or ids is null or cardinality(ids) > 500 or array_ndims(ids) > 1
    or exists (select from unnest(ids) as t(id) where t.id is null or t.id !~ '^[0-9]{1,32}$')
  then raise invalid_parameter_value; end if;
  return auth.uid();
end;
$$;

create function qr_service.receive_spv_invoice(
  venue_slug text, supplier_name text, invoice_number text, issued_on date, lines jsonb,
  request_id uuid, cif text, download_id text, stage text
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  caller uuid := qr_service.spv_owner(venue_slug, cif, stage, array[download_id]);
  receipt_id uuid;
  previous qr_service.spv_receipts;
begin
  -- The existing RPC validates the invoice and makes identical retries safe.
  -- A competing location losing the unique insert rolls back every stock move.
  receipt_id := qr_service.receive_invoice(
    venue_slug, supplier_name, invoice_number, issued_on, lines, request_id
  );
  insert into qr_service.spv_receipts(invoice_id, owner_id, buyer_cif, environment, message_id)
  values (receipt_id, caller, cif, stage, download_id)
  on conflict do nothing;
  if not found then
    select * into previous from qr_service.spv_receipts where invoice_id = receipt_id;
    if not found then
      raise unique_violation using message = 'Mesajul SPV a fost deja recepționat în organizație.';
    end if;
    if (previous.owner_id, previous.buyer_cif, previous.environment, previous.message_id)
      is distinct from (caller, cif, stage, download_id)
    then raise serialization_failure using message = 'Sursa SPV a recepției s-a schimbat.'; end if;
  end if;
  return receipt_id;
end;
$$;

create function qr_service.spv_receipt_status(venue_slug text, cif text, stage text, ids text[])
returns table(message_id text, location_name text, invoice_number text)
language plpgsql stable security definer set search_path = '' as $$
declare
  caller uuid := qr_service.spv_owner(venue_slug, cif, stage, ids);
begin
  return query
    select r.message_id, m.name, i.number
    from qr_service.spv_receipts r
    join qr_service.invoices i on i.id = r.invoice_id
    join public.menus m on m.id = i.venue and m.owner_id = r.owner_id
    where r.owner_id = caller and r.buyer_cif = cif and r.environment = stage
      and r.message_id = any(ids);
end;
$$;

create function public.receive_spv_invoice(
  venue_slug text, supplier_name text, invoice_number text, issued_on date, lines jsonb,
  request_id uuid, buyer_cif text, message_id text, environment text
) returns uuid language sql security invoker set search_path = '' as $$
  select qr_service.receive_spv_invoice($1,$2,$3,$4,$5,$6,$7,$8,$9)
$$;
create function public.spv_receipt_status(
  venue_slug text, buyer_cif text, environment text, message_ids text[]
) returns table(message_id text, location_name text, invoice_number text)
language sql stable security invoker set search_path = '' as $$
  select * from qr_service.spv_receipt_status($1,$2,$3,$4)
$$;

revoke execute on function qr_service.spv_owner, qr_service.receive_spv_invoice,
  qr_service.spv_receipt_status, public.receive_spv_invoice, public.spv_receipt_status
  from public, anon, authenticated, service_role;
grant execute on function qr_service.receive_spv_invoice, qr_service.spv_receipt_status,
  public.receive_spv_invoice, public.spv_receipt_status to authenticated;

notify pgrst, 'reload schema';
