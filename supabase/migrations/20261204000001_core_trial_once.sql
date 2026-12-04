-- При первом запуске строки org_modules ещё нет. Проверяем trial_used в самом
-- upsert, чтобы два одновременных запроса не выдали пробный период дважды.
create or replace function public.start_module_trial(p_organization_id uuid, p_module text)
returns public.org_modules
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_module public.modules;
  result public.org_modules;
begin
  if not public.is_org_member(p_organization_id, array['owner']::public.member_role[]) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  select * into v_module from public.modules where key = p_module;
  if not found or not v_module.is_available or v_module.trial_days = 0 then
    raise exception 'trial_not_available' using errcode = '22023';
  end if;

  insert into public.org_modules as om (organization_id, module, status, active_until, trial_used)
  values (p_organization_id, p_module, 'active', now() + make_interval(days => v_module.trial_days), true)
  on conflict (organization_id, module) do update
    set status = 'active', active_until = excluded.active_until, trial_used = true
    where not om.trial_used and (om.status <> 'active' or om.active_until <= now())
  returning * into result;

  if not found then
    if exists (select from public.org_modules where organization_id = p_organization_id and module = p_module and trial_used) then
      raise exception 'trial_already_used' using errcode = '23505';
    end if;
    raise exception 'trial_not_available' using errcode = '22023';
  end if;
  return result;
end;
$$;

revoke execute on function public.start_module_trial(uuid, text) from public, anon;
grant execute on function public.start_module_trial(uuid, text) to authenticated;
