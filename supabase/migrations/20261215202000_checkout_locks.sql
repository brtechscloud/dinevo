-- Catalog edits lock the venue before its products. Follow that order when
-- checking out or accepting, ahead of the FK checks on submissions and orders.
create or replace function qr_service.lock_guest_visit(token text) returns qr_service.visits
language plpgsql set search_path = '' as $$
declare
  session_row qr_service.visits;
  visit_id uuid := qr_service.guest_visit(token);
begin
  select v.* into session_row from qr_service.visits v
  where v.id = visit_id and v.closed_at is null for update;
  if not found then raise insufficient_privilege; end if;
  perform from public.menus where id = session_row.venue for key share;
  return session_row;
end;
$$;

create or replace function qr_service.lock_cashier_visit(vid uuid) returns qr_service.visits
language plpgsql set search_path = '' as $$
declare
  venue_id uuid;
  v qr_service.visits;
begin
  select venue into venue_id from qr_service.visits where id = vid;
  if not found then raise serialization_failure; end if;
  perform qr_service.floor_operator(venue_id);
  select * into v from qr_service.visits
  where id = vid and venue = venue_id and closed_at is null for update;
  if not found then raise serialization_failure; end if;
  perform from public.menus where id = venue_id for key share;
  return v;
end;
$$;
