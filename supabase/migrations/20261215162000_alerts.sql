-- Keep operational context in the authenticated read. Realtime carries only a revision.
create function qr_service.board_tickets(venue_slug text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', i.id, 'label', p.label, 'status', i.status
  ) order by i.created_at desc, i.id), '[]'::jsonb)
  from qr_service.visits v
  join qr_service.points p on p.id = v.point
  join qr_service.orders o on o.visit = v.id
  join qr_service.order_items i on i.order_id = o.id
  where v.venue = (select qr_service.require_venue($1))
    and v.closed_at is null and i.status in ('queued', 'ready')
$$;
revoke all on function qr_service.board_tickets(text) from public, anon, authenticated;
grant execute on function qr_service.board_tickets(text) to authenticated;

create or replace function public.service_board(venue_slug text) returns jsonb
language sql stable set search_path = '' as $$
  select qr_service.board($1) || jsonb_build_object('tickets', qr_service.board_tickets($1))
$$;
