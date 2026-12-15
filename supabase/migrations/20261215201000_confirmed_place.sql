-- Once a guest's choice is confirmed, preserve the actual agreed point,
-- including an accepted alternative. Keep the FK cleanup for retired points.
create function qr_service.keep_confirmed_place() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'Locul confirmat cu oaspetele nu poate fi schimbat.' using errcode = 'PT409';
end;
$$;
revoke execute on function qr_service.keep_confirmed_place() from public, anon, authenticated, service_role;

create trigger keep_confirmed_place before update of point, kind on qr_service.reservations
for each row when (
  old.status = 'confirmed' and new.status = 'confirmed'
  and old.preferred_point is not null and new.point is not null
  and (new.point is distinct from old.point or new.kind is distinct from old.kind)
)
execute function qr_service.keep_confirmed_place();
