create or replace function public.menu_table_qr(p_token text) returns public.qr_codes
language plpgsql stable security definer set search_path = '' as $$
declare
  q public.qr_codes;
  resolved jsonb := public.resolve_qr(p_token);
begin
  if resolved->>'module' is distinct from 'menu'
    or resolved->>'purpose' is distinct from 'table' then
    raise exception 'qr_not_found' using errcode = 'P0002';
  end if;
  select * into q from public.qr_codes where token = p_token and point_id is not null;
  if not found then raise exception 'qr_not_found' using errcode = 'P0002'; end if;
  return q;
end $$;
revoke execute on function public.menu_table_qr(text) from public, anon, authenticated;
