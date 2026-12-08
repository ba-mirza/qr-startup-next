create function public.menu_import_items(p_org uuid, p_rows jsonb) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  added integer;
begin
  if not public.is_org_member(p_org, array['owner']::public.member_role[])
     or not public.has_module(p_org, 'menu') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows) not between 1 and 1000 then
    raise exception 'invalid_import';
  end if;
  if exists (
    select from jsonb_array_elements(p_rows) r
    where jsonb_typeof(r->'category') is distinct from 'string'
       or jsonb_typeof(r->'name') is distinct from 'string'
       or length(btrim(r->>'category')) not between 1 and 100
       or length(btrim(r->>'name')) not between 1 and 100
       or jsonb_typeof(r->'available') is distinct from 'boolean'
       or jsonb_typeof(r->'price') is distinct from 'number'
       or (r->>'price')::numeric not between 0 and 9999999999.99
       or round((r->>'price')::numeric, 2) <> (r->>'price')::numeric
  ) or exists (
    select from jsonb_array_elements(p_rows) r
    group by lower(btrim(r->>'category')), lower(btrim(r->>'name')) having count(*) > 1
  ) then raise exception 'invalid_import'; end if;

  -- Повторные и одновременные импорты одной организации пропускают существующие блюда.
  perform pg_advisory_xact_lock(hashtextextended(p_org::text, 0));
  insert into public.menu_categories (organization_id, name)
  select p_org, min(btrim(r->>'category')) from jsonb_array_elements(p_rows) r
  group by lower(btrim(r->>'category')) on conflict do nothing;

  insert into public.menu_items (organization_id, category_id, name, price, is_available)
  select p_org, c.id, btrim(r.name), r.price, r.available
  from jsonb_to_recordset(p_rows) as r(category text, name text, price numeric, available boolean)
  join public.menu_categories c on c.organization_id = p_org and lower(btrim(c.name)) = lower(btrim(r.category))
  where not exists (select from public.menu_items i where i.category_id = c.id and lower(btrim(i.name)) = lower(btrim(r.name)));
  get diagnostics added = row_count;
  return added;
end $$;
revoke execute on function public.menu_import_items(uuid,jsonb) from public, anon;
grant execute on function public.menu_import_items(uuid,jsonb) to authenticated;
