-- Landmark centres may be outside the building. These public, decorative
-- shapes carry no booking, staff or service point identifiers.
alter function qr_service.layout_points(jsonb) rename to layout_structure_points;

create function qr_service.layout_points(doc jsonb) returns uuid[]
language plpgsql immutable set search_path = '' as $$
declare
  layer jsonb;
  marks jsonb;
  core jsonb;
begin
  if jsonb_typeof(doc->'levels') is distinct from 'array'
     or jsonb_array_length(doc->'levels') not between 1 and 30 then
    raise invalid_parameter_value;
  end if;

  for layer in select value from jsonb_array_elements(doc->'levels') loop
    if jsonb_typeof(layer) is distinct from 'object' then raise invalid_parameter_value; end if;
    if not (layer ? 'landmarks') then continue; end if;
    marks := layer->'landmarks';
    if jsonb_typeof(marks) is distinct from 'array' or jsonb_array_length(marks) > 64 then
      raise invalid_parameter_value;
    end if;
    if exists (
      select from jsonb_array_elements(marks) m
      where jsonb_typeof(m->'kind') is distinct from 'string'
         or m->>'kind' not in ('beach','water','pool','terrace','street','garden')
         or not qr_service.layout_xy(m - array['kind','width','height'])
         or not qr_service.layout_integer(m->'width', 40, 100000)
         or not qr_service.layout_integer(m->'height', 40, 100000)
    ) then raise invalid_parameter_value; end if;
  end loop;

  -- Keep the original strict schema check and placement lookup. Only its
  -- input is projected. save_venue_layout still stores the full document.
  select jsonb_agg(value - 'landmarks' order by ordinality) into core
  from jsonb_array_elements(doc->'levels') with ordinality;
  return qr_service.layout_structure_points(jsonb_set(doc, '{levels}', core));
end;
$$;

revoke execute on function qr_service.layout_structure_points(jsonb), qr_service.layout_points(jsonb)
  from public, anon, authenticated, service_role;
