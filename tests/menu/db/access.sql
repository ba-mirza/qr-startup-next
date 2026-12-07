insert into auth.users values (gen_random_uuid()) returning id as owner_id \gset
insert into auth.users values (gen_random_uuid()) returning id as other_owner \gset
insert into public.organizations (name, tax_id, tax_id_type, slug, created_by)
values ('Кафе', '100000000001', 'bin', 'menu-test', :'owner_id') returning id as org \gset
insert into public.org_members (organization_id, user_id, role) values (:'org', :'owner_id', 'owner');
insert into public.points (organization_id, name) values (:'org', 'Центр') returning id as point \gset
select set_config('menu.test_org', :'org', false);

set role authenticated;
select set_config('request.jwt.claim.sub', :'owner_id', false);
do $$ declare
  org uuid := current_setting('menu.test_org')::uuid;
  trial public.org_modules := public.start_module_trial(org, 'menu');
begin
  if not trial.trial_used or trial.status <> 'active' or trial.active_until is distinct from now() + interval '14 days' then
    raise exception 'Меню должно подключаться на 14 дней';
  end if;
  begin
    perform public.start_module_trial(org, 'menu');
  exception when unique_violation then
    if sqlerrm = 'trial_already_used' then return; end if;
    raise;
  end;
  raise exception 'Повторный пробный период';
end $$;
insert into public.qr_codes (organization_id, point_id, module, purpose, label)
values (:'org', :'point', 'menu', 'table', 'Стол 1') returning token \gset
set role anon;
select public.resolve_qr(:'token') @> '{"module":"menu","purpose":"table"}'::jsonb as valid \gset
\if :valid
\echo OK: QR стола доступен до заполнения меню
\else
do $$ begin raise exception 'resolve_qr не вернул меню стола'; end $$;
\endif

reset role;
-- Имитируем добавление поля в контракт ядра на время одной транзакции.
begin;
alter function public.resolve_qr(text) rename to resolve_qr_original;
create function public.resolve_qr(p_token text) returns jsonb
language sql stable set search_path = '' as $$
  select public.resolve_qr_original(p_token) || jsonb_build_object('version', 2)
$$;
set local role anon;
select public.menu_open_menu(:'token');
rollback;

update public.qr_codes set is_active = false where token = :'token';
select set_config('menu.test_token', :'token', false);
set role anon;
do $$ begin
  begin
    perform public.resolve_qr(current_setting('menu.test_token'));
  exception when sqlstate 'P0002' then return;
  end;
  raise exception 'Выключенный QR открыл меню';
end $$;
reset role;
update public.qr_codes set is_active = true where token = :'token';

set role authenticated;
insert into public.menu_categories (organization_id, name) values (:'org', 'Напитки') returning id as category \gset
insert into public.menu_items (organization_id, category_id, name, price, is_available)
values (:'org', :'category', 'Кофе', 800, true), (:'org', :'category', 'Лимонад', 800, false);
select set_config('request.jwt.claim.sub', :'other_owner', false);
do $$ begin
  if exists (select from public.menu_items) or exists (select from public.menu_categories) then
    raise exception 'Видны записи чужой организации';
  end if;
end $$;
set role anon;
do $$ declare result text; begin
  result := public.menu_open_menu(current_setting('menu.test_token'))::text;
  if result is null or position('Кофе' in result) = 0 or position('Лимонад' in result) > 0 then
    raise exception 'Гость должен видеть только доступные блюда';
  end if;
end $$;
do $$ begin
  if exists (select from public.menu_items) then raise exception 'Гостю видна таблица'; end if;
exception when insufficient_privilege then null;
end $$;
select public.menu_call_waiter(:'token');
do $$ begin
  perform public.menu_call_waiter(current_setting('menu.test_token'));
exception when sqlstate 'P0001' then null;
end $$;
reset role;
do $$ begin
  if (select count(*) from public.menu_waiter_calls) <> 1 then raise exception 'Дубль вызова'; end if;
end $$;
insert into public.org_members (organization_id, user_id, point_id, role)
values (:'org', :'other_owner', :'point', 'cashier');
set role authenticated;
do $$ begin
  if exists (select from public.menu_items) or exists (select from public.menu_waiter_calls) then
    raise exception 'Кассиру видны данные владельца';
  end if;
  update public.menu_waiter_calls set is_open = false;
  if found then raise exception 'Кассир закрыл вызов'; end if;
end $$;
select set_config('request.jwt.claim.sub', :'owner_id', false);
do $$ begin
  update public.menu_waiter_calls set is_open = false where is_open;
  if not found then raise exception 'Владелец не смог закрыть вызов'; end if;
end $$;
set role anon;
do $$ begin
  begin
    perform public.menu_call_waiter(current_setting('menu.test_token'));
  exception when sqlstate 'P0001' then
    if sqlerrm = 'call_too_soon' then return; end if;
    raise;
  end;
  raise exception 'Немедленный повтор после закрытия принят';
end $$;
reset role;
update public.org_modules set active_until = now() - interval '1 minute' where organization_id = :'org';
set role anon;
do $$ begin
  begin
    perform public.menu_call_waiter(current_setting('menu.test_token'));
  exception when sqlstate 'P0002' then
    if sqlerrm = 'module_inactive' then return; end if;
    raise;
  end;
  raise exception 'Истёкший модуль принял вызов';
end $$;
