-- Вход персонала: сотрудник, кассир и другие не-владельцы входят по ссылке организации
-- (/s/<slug>) логином и паролем или PIN. Доступ создаёт владелец внутри модуля.
--
-- Почты у персонала нет, секретный ключ Supabase приложение не использует. Поэтому
-- браузер получает анонимную сессию Supabase, а staff_sign_in привязывает её к доступу.
-- Модули узнают сотрудника через current_staff_id(организация, модуль).

create extension if not exists pgcrypto with schema extensions;

create type public.staff_secret_kind as enum ('password', 'pin');

-- ============================================================================
-- Таблицы
-- ============================================================================

create table public.staff_accounts (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  module text not null references public.modules (key),
  point_id uuid,
  name text not null check (char_length(name) between 1 and 120),
  login text not null check (login ~ '^[a-z0-9][a-z0-9._-]{2,31}$'),
  secret_kind public.staff_secret_kind not null,
  secret_hash text not null,
  -- null — без ограничения устройств; 1 — вход с нового устройства выкидывает старое.
  device_limit int check (device_limit is null or device_limit >= 1),
  failed_attempts int not null default 0,
  locked_until timestamptz,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (organization_id, login),
  constraint staff_accounts_point_same_org_fkey
    foreign key (point_id, organization_id)
    references public.points (id, organization_id)
    on delete restrict
);

comment on table public.staff_accounts is
  'Доступ персонала к модулю. Поля модуля — в его таблице со ссылкой на staff_account_id';

create index staff_accounts_organization_id_idx on public.staff_accounts (organization_id, module);

-- Анонимная сессия Supabase, привязанная к доступу. Пишут только функции ниже.
create table public.staff_sessions (
  user_id uuid primary key references auth.users (id) on delete cascade,
  staff_account_id uuid not null references public.staff_accounts (id) on delete cascade,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);

create index staff_sessions_account_idx on public.staff_sessions (staff_account_id, created_at);

-- ============================================================================
-- RLS и права на таблицы
-- ============================================================================

alter table public.staff_accounts enable row level security;
alter table public.staff_sessions enable row level security;

-- Хеш секрета не читает никто, кроме функций (security definer).
revoke all on public.staff_accounts from anon, authenticated;
grant select (
  id, organization_id, module, point_id, name, login, secret_kind, device_limit,
  locked_until, is_active, created_at
) on public.staff_accounts to authenticated;
-- device_limit — функция подписки: меняется отдельно, когда появится оплата.
grant update (name, point_id, is_active) on public.staff_accounts to authenticated;

revoke all on public.staff_sessions from anon, authenticated;

create policy staff_accounts_select on public.staff_accounts
  for select to authenticated
  using (public.is_org_member(organization_id, array['owner']::public.member_role[]));

create policy staff_accounts_update on public.staff_accounts
  for update to authenticated
  using (public.is_org_member(organization_id, array['owner']::public.member_role[]))
  with check (public.is_org_member(organization_id, array['owner']::public.member_role[]));

-- ============================================================================
-- Вспомогательные функции
-- ============================================================================

-- Анонимная сессия Supabase тоже имеет роль authenticated: отличаем по claim.
create function public.is_anonymous()
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false);
$$;

-- Активный доступ текущей сессии к модулю организации; null — не сотрудник.
-- Для политик и RPC модулей: attendance_* проверяют сотрудника через неё.
create function public.current_staff_id(p_organization_id uuid, p_module text)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select a.id
  from public.staff_sessions s
  join public.staff_accounts a on a.id = s.staff_account_id
  where s.user_id = (select auth.uid())
    and a.organization_id = p_organization_id
    and a.module = p_module
    and a.is_active
    and public.has_module(a.organization_id, a.module);
$$;

-- Случайный секрет: PIN из 6 цифр или пароль из 10 символов без похожих (0/o, 1/l/i).
create function public.generate_staff_secret(p_kind public.staff_secret_kind)
returns text
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_alphabet constant text := 'abcdefghjkmnpqrstuvwxyz23456789';
  v_bytes bytea := extensions.gen_random_bytes(10);
  v_secret text := '';
begin
  if p_kind = 'pin' then
    return lpad(
      ((('x' || encode(extensions.gen_random_bytes(4), 'hex'))::bit(32)::bigint & 2147483647) % 1000000)::text,
      6, '0'
    );
  end if;
  for i in 0..9 loop
    v_secret := v_secret || substr(v_alphabet, get_byte(v_bytes, i) % length(v_alphabet) + 1, 1);
  end loop;
  return v_secret;
end;
$$;

create function public.hash_staff_secret(p_secret text)
returns text
language sql
volatile
set search_path = ''
as $$
  select extensions.crypt(p_secret, extensions.gen_salt('bf', 8));
$$;

-- ============================================================================
-- Владелец: создание доступа, сброс секрета, разблокировка
-- ============================================================================

-- Возвращает доступ и секрет открытым текстом — единственный раз, чтобы владелец передал его.
create function public.staff_create(
  p_organization_id uuid,
  p_module text,
  p_name text,
  p_login text,
  p_secret_kind public.staff_secret_kind,
  p_point_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_secret text;
  v_account public.staff_accounts;
begin
  if not public.is_org_member(p_organization_id, array['owner']::public.member_role[]) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if not public.has_module(p_organization_id, p_module) then
    raise exception 'module_inactive' using errcode = 'P0001';
  end if;

  p_name := trim(p_name);
  p_login := lower(trim(p_login));
  if char_length(p_name) not between 1 and 120 then
    raise exception 'invalid_name' using errcode = '22023';
  end if;
  if p_login !~ '^[a-z0-9][a-z0-9._-]{2,31}$' then
    raise exception 'invalid_login' using errcode = '22023';
  end if;
  if p_point_id is not null and not exists (
    select 1 from public.points
    where id = p_point_id and organization_id = p_organization_id and is_active
  ) then
    raise exception 'invalid_point' using errcode = '22023';
  end if;

  v_secret := public.generate_staff_secret(p_secret_kind);

  begin
    insert into public.staff_accounts
      (organization_id, module, point_id, name, login, secret_kind, secret_hash)
    values
      (p_organization_id, p_module, p_point_id, p_name, p_login, p_secret_kind,
       public.hash_staff_secret(v_secret))
    returning * into v_account;
  exception
    when unique_violation then
      raise exception 'login_taken' using errcode = '23505';
  end;

  return jsonb_build_object('id', v_account.id, 'secret', v_secret);
end;
$$;

-- Новый секрет: прежний перестаёт работать, все устройства выходят, блокировка снимается.
create function public.staff_reset_secret(p_staff_account_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_account public.staff_accounts;
  v_secret text;
begin
  select * into v_account from public.staff_accounts where id = p_staff_account_id;
  if not found
    or not public.is_org_member(v_account.organization_id, array['owner']::public.member_role[])
  then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  v_secret := public.generate_staff_secret(v_account.secret_kind);

  update public.staff_accounts
  set secret_hash = public.hash_staff_secret(v_secret), failed_attempts = 0, locked_until = null
  where id = v_account.id;

  delete from public.staff_sessions where staff_account_id = v_account.id;

  return v_secret;
end;
$$;

create function public.staff_unlock(p_staff_account_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.staff_accounts
  set failed_attempts = 0, locked_until = null
  where id = p_staff_account_id
    and public.is_org_member(organization_id, array['owner']::public.member_role[]);
  if not found then
    raise exception 'forbidden' using errcode = '42501';
  end if;
end;
$$;

-- ============================================================================
-- Персонал: вход, выход, «кто я»
-- ============================================================================

-- Результат — jsonb, а не исключение: исключение откатило бы счётчик неудачных попыток.
-- Неверный логин и неверный пароль неразличимы: invalid_credentials.
create function public.staff_sign_in(p_organization_slug text, p_login text, p_secret text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  c_max_attempts constant int := 5;
  c_lock constant interval := interval '15 minutes';
  -- Хеш-заглушка: при неизвестном логине тратим то же время на crypt.
  c_dummy_hash constant text := '$2a$08$C5i4C7oO1K6s0bZ3Vt2sDu8mHqY5vQe3y1o3kq7S7cS2r1yq3oQ5K';
  v_uid uuid := (select auth.uid());
  v_account public.staff_accounts;
begin
  if v_uid is null or not public.is_anonymous() then
    return jsonb_build_object('ok', false, 'error', 'not_anonymous');
  end if;

  select a.* into v_account
  from public.staff_accounts a
  join public.organizations o on o.id = a.organization_id
  where o.slug = lower(trim(p_organization_slug))
    and a.login = lower(trim(p_login))
  for update of a;

  if not found or not v_account.is_active then
    perform extensions.crypt(coalesce(p_secret, ''), c_dummy_hash);
    return jsonb_build_object('ok', false, 'error', 'invalid_credentials');
  end if;

  if v_account.locked_until is not null and v_account.locked_until > now() then
    return jsonb_build_object('ok', false, 'error', 'account_locked');
  end if;

  if extensions.crypt(coalesce(p_secret, ''), v_account.secret_hash) <> v_account.secret_hash then
    update public.staff_accounts
    set
      failed_attempts = case when failed_attempts + 1 >= c_max_attempts then 0 else failed_attempts + 1 end,
      locked_until = case when failed_attempts + 1 >= c_max_attempts then now() + c_lock else locked_until end
    where id = v_account.id;
    return jsonb_build_object('ok', false, 'error', 'invalid_credentials');
  end if;

  if not public.has_module(v_account.organization_id, v_account.module) then
    return jsonb_build_object('ok', false, 'error', 'module_inactive');
  end if;

  update public.staff_accounts
  set failed_attempts = 0, locked_until = null
  where id = v_account.id;

  -- Одна сессия — один доступ: повторный вход на том же устройстве перепривязывает её.
  insert into public.staff_sessions (user_id, staff_account_id)
  values (v_uid, v_account.id)
  on conflict (user_id) do update
    set staff_account_id = excluded.staff_account_id, created_at = now(), last_seen_at = now();

  if v_account.device_limit is not null then
    delete from public.staff_sessions
    where staff_account_id = v_account.id
      and user_id not in (
        select user_id from public.staff_sessions
        where staff_account_id = v_account.id
        order by created_at desc
        limit v_account.device_limit
      );
  end if;

  return jsonb_build_object('ok', true, 'module', v_account.module);
end;
$$;

create function public.staff_sign_out()
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.staff_sessions where user_id = (select auth.uid());
$$;

-- Доступ текущей сессии: для экрана персонала. null — сессия не привязана или доступ выключен.
create function public.staff_me()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_result jsonb;
begin
  update public.staff_sessions set last_seen_at = now() where user_id = (select auth.uid());

  select jsonb_build_object(
    'id', a.id,
    'name', a.name,
    'module', a.module,
    'organization', jsonb_build_object('id', o.id, 'slug', o.slug, 'name', o.name),
    'point', case when p.id is null then null else jsonb_build_object('id', p.id, 'name', p.name) end
  ) into v_result
  from public.staff_sessions s
  join public.staff_accounts a on a.id = s.staff_account_id
  join public.organizations o on o.id = a.organization_id
  left join public.points p on p.id = a.point_id
  where s.user_id = (select auth.uid())
    and a.is_active
    and public.has_module(a.organization_id, a.module);

  return v_result;
end;
$$;

-- ============================================================================
-- Анонимная сессия не создаёт организации
-- ============================================================================

create or replace function public.create_organization(
  p_name text,
  p_tax_id text,
  p_tax_id_type public.tax_id_type,
  p_timezone text default 'Asia/Almaty'
)
returns public.organizations
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  base_slug text;
  candidate text;
  attempt int := 0;
  org public.organizations;
  violated text;
begin
  if uid is null or public.is_anonymous() then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  p_name := trim(p_name);
  if char_length(p_name) not between 2 and 120 then
    raise exception 'invalid_name' using errcode = '22023';
  end if;

  if not public.is_valid_kz_tax_id(p_tax_id) then
    raise exception 'invalid_tax_id' using errcode = '22023';
  end if;

  if not exists (select 1 from pg_catalog.pg_timezone_names where name = p_timezone) then
    raise exception 'invalid_timezone' using errcode = '22023';
  end if;

  if exists (select 1 from public.organizations where tax_id = p_tax_id) then
    raise exception 'tax_id_taken' using errcode = '23505';
  end if;

  base_slug := coalesce(nullif(public.slugify(p_name), ''), 'org');
  candidate := base_slug;
  while exists (select 1 from public.organizations where slug = candidate) loop
    attempt := attempt + 1;
    candidate := base_slug || '-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 4 + attempt / 5);
  end loop;

  begin
    insert into public.organizations (name, tax_id, tax_id_type, slug, timezone, created_by)
    values (p_name, p_tax_id, p_tax_id_type, candidate, p_timezone, uid)
    returning * into org;
  exception
    when unique_violation then
      get stacked diagnostics violated = constraint_name;
      if violated = 'organizations_tax_id_key' then
        raise exception 'tax_id_taken' using errcode = '23505';
      end if;
      raise exception 'slug_taken' using errcode = '23505';
  end;

  insert into public.points (organization_id, name, is_main)
  values (org.id, 'Главная точка', true);

  insert into public.org_members (organization_id, user_id, role)
  values (org.id, uid, 'owner');

  return org;
end;
$$;

-- ============================================================================
-- Права на функции
-- ============================================================================

revoke execute on function public.is_anonymous() from public, anon;
revoke execute on function public.current_staff_id(uuid, text) from public, anon;
revoke execute on function public.generate_staff_secret(public.staff_secret_kind) from public, anon, authenticated;
revoke execute on function public.hash_staff_secret(text) from public, anon, authenticated;
revoke execute on function public.staff_create(uuid, text, text, text, public.staff_secret_kind, uuid) from public, anon;
revoke execute on function public.staff_reset_secret(uuid) from public, anon;
revoke execute on function public.staff_unlock(uuid) from public, anon;
revoke execute on function public.staff_sign_in(text, text, text) from public, anon;
revoke execute on function public.staff_sign_out() from public, anon;
revoke execute on function public.staff_me() from public, anon;

grant execute on function public.is_anonymous() to authenticated;
grant execute on function public.current_staff_id(uuid, text) to authenticated;
grant execute on function public.staff_create(uuid, text, text, text, public.staff_secret_kind, uuid) to authenticated;
grant execute on function public.staff_reset_secret(uuid) to authenticated;
grant execute on function public.staff_unlock(uuid) to authenticated;
grant execute on function public.staff_sign_in(text, text, text) to authenticated;
grant execute on function public.staff_sign_out() to authenticated;
grant execute on function public.staff_me() to authenticated;
