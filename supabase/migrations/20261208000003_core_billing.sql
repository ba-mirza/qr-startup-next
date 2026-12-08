-- Оплата и подписки.
--
-- Тарифы (billing_plans) — модуль или пакет модулей, цена за период и лимиты: сколько
-- сотрудников и QR входит в цену и сколько можно докупить. Каждая единица сверх включённого
-- стоит addon_percent % от цены тарифа в месяц.
--
-- Оплату создаёт владелец (billing_checkout, billing_change_limits): сумму считает база,
-- не браузер. Подтверждает её платёжный провайдер уведомлением на /api/billing/result.
-- Сервер проверяет подпись провайдера и вызывает billing_apply_payment с общим секретом
-- из Vault — ключ service_role приложению не нужен.
--
-- Доступ к модулю по-прежнему даёт org_modules.active_until: оплата продлевает его до конца
-- оплаченного периода, has_module и политики модулей не меняются.
--
-- Перед применением (Supabase → SQL Editor), один раз:
--   select vault.create_secret('<случайная строка>', 'billing_webhook_secret');
-- Та же строка — в BILLING_WEBHOOK_SECRET в .env сервера.

begin;

create type public.billing_plan_kind as enum ('module', 'bundle');
create type public.billing_resource as enum ('staff', 'qr');
create type public.billing_subscription_status as enum ('pending', 'active', 'canceled');
create type public.billing_invoice_kind as enum ('subscription', 'renewal', 'addon');
create type public.billing_invoice_status as enum ('pending', 'paid', 'failed');

-- ============================================================================
-- Тарифы
-- ============================================================================

create table public.billing_plans (
  key text primary key check (key ~ '^[a-z][a-z0-9_]*$'),
  kind public.billing_plan_kind not null,
  -- Тенге за период.
  price int not null check (price > 0),
  period_months int not null default 1 check (period_months between 1 and 12),
  addon_percent numeric(5, 2) not null default 2 check (addon_percent > 0 and addon_percent <= 100),
  is_active boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);

comment on column public.billing_plans.addon_percent is
  'Цена единицы лимита сверх включённого: % от price за период';
comment on column public.billing_plans.is_active is
  'false — тариф не продаётся; оформленные подписки продлеваются';

create table public.billing_plan_modules (
  plan_key text not null references public.billing_plans (key) on delete cascade,
  module text not null references public.modules (key),
  created_at timestamptz not null default now(),
  primary key (plan_key, module)
);

create table public.billing_plan_limits (
  plan_key text not null,
  module text not null,
  resource public.billing_resource not null,
  included int not null check (included >= 0),
  max_quantity int not null,
  created_at timestamptz not null default now(),
  primary key (plan_key, module, resource),
  foreign key (plan_key, module)
    references public.billing_plan_modules (plan_key, module) on delete cascade,
  check (max_quantity >= included)
);

comment on column public.billing_plan_limits.included is
  'Входит в цену тарифа. У тарифа модуля — ещё и лимит пробного периода';

-- ============================================================================
-- Подписки и счета
-- ============================================================================

create table public.billing_subscriptions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  plan_key text not null references public.billing_plans (key),
  status public.billing_subscription_status not null default 'pending',
  auto_renew boolean not null default true,
  current_period_start timestamptz,
  current_period_end timestamptz,
  -- Маска карты для экрана; токен для автосписания клиенту не выдаётся.
  card_pan text,
  card_token text,
  canceled_at timestamptz,
  created_at timestamptz not null default now(),
  check (
    status <> 'active'
    or (current_period_start is not null and current_period_end > current_period_start)
  )
);

comment on column public.billing_subscriptions.status is
  'pending — оплата не прошла ни разу; active — оплачена (истекла, если current_period_end прошёл); canceled — заменена пакетом';

-- Одна незакрытая подписка на тариф: повторное оформление продолжает её.
create unique index billing_subscriptions_open_idx
  on public.billing_subscriptions (organization_id, plan_key)
  where status <> 'canceled';

create table public.billing_subscription_limits (
  subscription_id uuid not null references public.billing_subscriptions (id) on delete cascade,
  module text not null,
  resource public.billing_resource not null,
  -- Действует сейчас.
  quantity int not null check (quantity >= 0),
  -- С продления: уменьшение лимита ждёт следующего периода.
  renewal_quantity int not null check (renewal_quantity >= 0),
  created_at timestamptz not null default now(),
  primary key (subscription_id, module, resource)
);

create table public.billing_invoices (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  subscription_id uuid not null references public.billing_subscriptions (id) on delete cascade,
  kind public.billing_invoice_kind not null,
  status public.billing_invoice_status not null default 'pending',
  amount int not null check (amount > 0),
  -- Лимиты, которые счёт применит после оплаты: [{module, resource, quantity}].
  limits jsonb not null default '[]' check (jsonb_typeof(limits) = 'array'),
  provider text not null check (provider ~ '^[a-z]+$'),
  provider_payment_id text,
  card_pan text,
  period_start timestamptz,
  period_end timestamptz,
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  unique (provider, provider_payment_id)
);

create index billing_invoices_organization_idx
  on public.billing_invoices (organization_id, created_at desc);
create index billing_subscriptions_organization_idx
  on public.billing_subscriptions (organization_id);

-- ============================================================================
-- Тарифы на старте: модуль — 3990 ₸ в месяц. Лимиты условные, меняются SQL-запросом.
-- ============================================================================

insert into public.billing_plans (key, kind, price, sort_order) values
  ('attendance', 'module', 3990, 10),
  ('menu', 'module', 3990, 20);

insert into public.billing_plan_modules (plan_key, module) values
  ('attendance', 'attendance'),
  ('menu', 'menu');

insert into public.billing_plan_limits (plan_key, module, resource, included, max_quantity) values
  ('attendance', 'attendance', 'staff', 20, 200),
  ('attendance', 'attendance', 'qr', 5, 50),
  ('menu', 'menu', 'qr', 20, 200);

-- ============================================================================
-- Расчёты
-- ============================================================================

create function public.billing_unit_price(p_plan public.billing_plans)
returns int
language sql
immutable
set search_path = ''
as $$
  select ceil(p_plan.price * p_plan.addon_percent / 100)::int;
$$;

-- Лимиты подписки из ввода владельца: [{module, resource, quantity}]. Не указан — входит
-- в цену. Вне диапазона тарифа или чужой ключ — invalid_limits.
create function public.billing_normalize_limits(p_plan_key text, p_limits jsonb)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  v_result jsonb;
begin
  if p_limits is null then
    p_limits := '[]';
  end if;
  if jsonb_typeof(p_limits) <> 'array' then
    raise exception 'invalid_limits' using errcode = '22023';
  end if;

  if exists (
    select 1
    from jsonb_array_elements(p_limits) item
    where not exists (
      select 1 from public.billing_plan_limits pl
      where pl.plan_key = p_plan_key
        and pl.module = item ->> 'module'
        and pl.resource::text = item ->> 'resource'
        and jsonb_typeof(item -> 'quantity') = 'number'
        and (item ->> 'quantity')::numeric between pl.included and pl.max_quantity
        and (item ->> 'quantity')::numeric = trunc((item ->> 'quantity')::numeric)
    )
  ) then
    raise exception 'invalid_limits' using errcode = '22023';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'module', pl.module,
    'resource', pl.resource,
    'quantity', coalesce(
      (select max((item ->> 'quantity')::int)
       from jsonb_array_elements(p_limits) item
       where item ->> 'module' = pl.module and item ->> 'resource' = pl.resource::text),
      pl.included)
  ) order by pl.module, pl.resource), '[]')
  into v_result
  from public.billing_plan_limits pl
  where pl.plan_key = p_plan_key;

  return v_result;
end;
$$;

-- Цена периода: тариф плюс единицы сверх включённого.
create function public.billing_period_price(p_plan_key text, p_limits jsonb)
returns int
language sql
stable
set search_path = ''
as $$
  select p.price + public.billing_unit_price(p) * coalesce((
    select sum(greatest((item ->> 'quantity')::int - pl.included, 0))
    from jsonb_array_elements(p_limits) item
    join public.billing_plan_limits pl
      on pl.plan_key = p.key
     and pl.module = item ->> 'module'
     and pl.resource::text = item ->> 'resource'
  ), 0)::int
  from public.billing_plans p
  where p.key = p_plan_key;
$$;

-- ============================================================================
-- Лимиты: сколько можно и сколько занято
-- ============================================================================

-- null — без лимита (у модуля нет тарифа с лимитами).
create function public.billing_limit(
  p_organization_id uuid,
  p_module text,
  p_resource public.billing_resource
)
returns int
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (
      select max(sl.quantity)
      from public.billing_subscription_limits sl
      join public.billing_subscriptions s on s.id = sl.subscription_id
      where s.organization_id = p_organization_id
        and s.status = 'active'
        and s.current_period_end > now()
        and sl.module = p_module
        and sl.resource = p_resource
    ),
    -- Без оплаченной подписки (пробный период) — сколько входит в тариф модуля.
    (
      select min(pl.included)
      from public.billing_plan_limits pl
      join public.billing_plans p on p.key = pl.plan_key
      where p.kind = 'module' and pl.module = p_module and pl.resource = p_resource
    )
  );
$$;

create function public.billing_usage(
  p_organization_id uuid,
  p_module text,
  p_resource public.billing_resource
)
returns int
language sql
stable
security definer
set search_path = ''
as $$
  select case p_resource
    when 'staff' then (
      select count(*)::int from public.staff_accounts
      where organization_id = p_organization_id and module = p_module and is_active
    )
    when 'qr' then (
      select count(*)::int from public.qr_codes
      where organization_id = p_organization_id and module = p_module and is_active
    )
  end;
$$;

-- Новый или включённый сотрудник / QR сверх лимита — limit_reached. Уже существующие
-- записи сверх лимита (лимит уменьшили) не трогаем.
create function public.billing_enforce_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_resource public.billing_resource := tg_argv[0]::public.billing_resource;
  v_limit int;
begin
  if not new.is_active or (tg_op = 'UPDATE' and old.is_active) then
    return new;
  end if;

  -- Две вставки одновременно не должны обе пройти последнее место.
  perform pg_advisory_xact_lock(
    hashtext(new.organization_id::text || ':' || new.module || ':' || v_resource::text)
  );

  v_limit := public.billing_limit(new.organization_id, new.module, v_resource);
  if v_limit is not null
    and public.billing_usage(new.organization_id, new.module, v_resource) >= v_limit
  then
    raise exception 'limit_reached' using errcode = 'P0001';
  end if;

  return new;
end;
$$;

create trigger staff_accounts_billing_limit
  before insert or update of is_active on public.staff_accounts
  for each row execute function public.billing_enforce_limit('staff');

create trigger qr_codes_billing_limit
  before insert or update of is_active on public.qr_codes
  for each row execute function public.billing_enforce_limit('qr');

-- ============================================================================
-- Оформление и изменение подписки (владелец)
-- ============================================================================

-- Счёт на подписку: новую, просроченную или ещё не оплаченную. Возвращает id счёта и сумму.
create function public.billing_checkout(
  p_organization_id uuid,
  p_plan_key text,
  p_limits jsonb,
  p_provider text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_plan public.billing_plans;
  v_subscription public.billing_subscriptions;
  v_limits jsonb;
  v_invoice public.billing_invoices;
begin
  if not public.is_org_member(p_organization_id, array['owner']::public.member_role[]) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  select * into v_plan from public.billing_plans where key = p_plan_key;
  if not found or not v_plan.is_active or exists (
    select 1
    from public.billing_plan_modules pm
    join public.modules m on m.key = pm.module
    where pm.plan_key = p_plan_key and not m.is_available
  ) then
    raise exception 'plan_not_available' using errcode = '22023';
  end if;

  v_limits := public.billing_normalize_limits(p_plan_key, p_limits);

  -- Блокировка организации: два оформления одного тарифа не создадут две подписки.
  perform 1 from public.organizations where id = p_organization_id for update;

  select * into v_subscription
  from public.billing_subscriptions
  where organization_id = p_organization_id and plan_key = p_plan_key and status <> 'canceled'
  for update;

  if found and v_subscription.status = 'active' and v_subscription.current_period_end > now() then
    raise exception 'already_subscribed' using errcode = '23505';
  end if;

  if not found then
    insert into public.billing_subscriptions (organization_id, plan_key)
    values (p_organization_id, p_plan_key)
    returning * into v_subscription;
  end if;

  insert into public.billing_invoices
    (organization_id, subscription_id, kind, amount, limits, provider)
  values
    (p_organization_id, v_subscription.id, 'subscription',
     public.billing_period_price(p_plan_key, v_limits), v_limits, p_provider)
  returning * into v_invoice;

  return jsonb_build_object('invoice_id', v_invoice.id, 'amount', v_invoice.amount);
end;
$$;

-- Новые лимиты действующей подписки. Уменьшение — со следующего продления, без оплаты.
-- Увеличение — счёт на докупку: единицы сверх текущих по полной месячной цене, без
-- пересчёта по дням. invoice_id = null, если платить не за что.
create function public.billing_change_limits(
  p_subscription_id uuid,
  p_limits jsonb,
  p_provider text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_subscription public.billing_subscriptions;
  v_plan public.billing_plans;
  v_limits jsonb;
  v_increase jsonb;
  v_amount int;
  v_invoice public.billing_invoices;
begin
  select * into v_subscription
  from public.billing_subscriptions
  where id = p_subscription_id
  for update;

  if not found
    or not public.is_org_member(v_subscription.organization_id, array['owner']::public.member_role[])
  then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v_subscription.status <> 'active' or v_subscription.current_period_end <= now() then
    raise exception 'subscription_inactive' using errcode = '22023';
  end if;

  select * into v_plan from public.billing_plans where key = v_subscription.plan_key;
  v_limits := public.billing_normalize_limits(v_plan.key, p_limits);

  -- Не больше текущего: сразу в renewal_quantity. Больше — через оплату.
  update public.billing_subscription_limits sl
  set renewal_quantity = (item ->> 'quantity')::int
  from jsonb_array_elements(v_limits) item
  where sl.subscription_id = v_subscription.id
    and sl.module = item ->> 'module'
    and sl.resource::text = item ->> 'resource'
    and (item ->> 'quantity')::int <= sl.quantity;

  select
    coalesce(jsonb_agg(item) filter (where (item ->> 'quantity')::int > coalesce(sl.quantity, 0)), '[]'),
    coalesce(sum((item ->> 'quantity')::int - coalesce(sl.quantity, 0))
      filter (where (item ->> 'quantity')::int > coalesce(sl.quantity, 0)), 0)
      * public.billing_unit_price(v_plan)
  into v_increase, v_amount
  from jsonb_array_elements(v_limits) item
  left join public.billing_subscription_limits sl
    on sl.subscription_id = v_subscription.id
   and sl.module = item ->> 'module'
   and sl.resource::text = item ->> 'resource';

  if v_amount = 0 then
    return jsonb_build_object('invoice_id', null, 'amount', 0);
  end if;

  insert into public.billing_invoices
    (organization_id, subscription_id, kind, amount, limits, provider)
  values
    (v_subscription.organization_id, v_subscription.id, 'addon', v_amount, v_increase, p_provider)
  returning * into v_invoice;

  return jsonb_build_object('invoice_id', v_invoice.id, 'amount', v_invoice.amount);
end;
$$;

-- ============================================================================
-- Подтверждение оплаты (сервер приложения после проверки подписи провайдера)
-- ============================================================================

-- Повторное уведомление по оплаченному счёту ничего не меняет: провайдер повторяет
-- уведомления, пока не получит ответ.
create function public.billing_apply_payment(
  p_secret text,
  p_invoice_id uuid,
  p_success boolean,
  p_provider_payment_id text default null,
  p_card_pan text default null,
  p_card_token text default null
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_expected text;
  v_invoice public.billing_invoices;
  v_subscription public.billing_subscriptions;
  v_plan public.billing_plans;
  v_base timestamptz;
  v_end timestamptz;
begin
  select decrypted_secret into v_expected
  from vault.decrypted_secrets
  where name = 'billing_webhook_secret';
  if coalesce(v_expected, '') = '' or p_secret is distinct from v_expected then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  select * into v_invoice from public.billing_invoices where id = p_invoice_id for update;
  if not found then
    raise exception 'invoice_not_found' using errcode = 'P0002';
  end if;
  if v_invoice.status = 'paid' then
    return 'already_paid';
  end if;

  if not p_success then
    update public.billing_invoices
    set status = 'failed',
        provider_payment_id = coalesce(p_provider_payment_id, provider_payment_id)
    where id = v_invoice.id;
    return 'failed';
  end if;

  select * into v_subscription
  from public.billing_subscriptions where id = v_invoice.subscription_id for update;
  select * into v_plan from public.billing_plans where key = v_subscription.plan_key;

  if v_invoice.kind = 'addon' then
    update public.billing_subscription_limits sl
    set quantity = greatest(sl.quantity, (item ->> 'quantity')::int),
        renewal_quantity = greatest(sl.renewal_quantity, (item ->> 'quantity')::int)
    from jsonb_array_elements(v_invoice.limits) item
    where sl.subscription_id = v_subscription.id
      and sl.module = item ->> 'module'
      and sl.resource::text = item ->> 'resource';
  else
    -- Период идёт с конца текущего: оплаченного или пробного (у тарифа модуля).
    v_base := greatest(
      now(),
      case when v_subscription.status = 'active' then v_subscription.current_period_end end,
      case when v_plan.kind = 'module' then (
        select om.active_until
        from public.org_modules om
        join public.billing_plan_modules pm on pm.module = om.module and pm.plan_key = v_plan.key
        where om.organization_id = v_subscription.organization_id and om.status = 'active'
      ) end
    );
    v_end := v_base + make_interval(months => v_plan.period_months);

    update public.billing_subscriptions
    set status = 'active',
        current_period_start = case
          when status = 'active' and current_period_end > now() then current_period_start
          else v_base
        end,
        current_period_end = v_end,
        card_pan = coalesce(p_card_pan, card_pan),
        card_token = coalesce(p_card_token, card_token)
    where id = v_subscription.id;

    insert into public.billing_subscription_limits
      (subscription_id, module, resource, quantity, renewal_quantity)
    select v_subscription.id, item ->> 'module', (item ->> 'resource')::public.billing_resource,
           (item ->> 'quantity')::int, (item ->> 'quantity')::int
    from jsonb_array_elements(v_invoice.limits) item
    on conflict (subscription_id, module, resource) do update
      set quantity = excluded.quantity, renewal_quantity = excluded.renewal_quantity;

    -- null у active_until — бессрочное подключение (выдано вручную), его не сокращаем.
    insert into public.org_modules (organization_id, module, status, active_until)
    select v_subscription.organization_id, pm.module, 'active', v_end
    from public.billing_plan_modules pm
    where pm.plan_key = v_plan.key
    on conflict (organization_id, module) do update
      set status = 'active',
          active_until = case
            when org_modules.status = 'active' and org_modules.active_until is null then null
            else greatest(org_modules.active_until, excluded.active_until)
          end;

    -- Пакет заменяет подписки на модули, которые в нём есть. Остаток не возвращается.
    if v_plan.kind = 'bundle' then
      update public.billing_subscriptions s
      set status = 'canceled', auto_renew = false, canceled_at = now()
      where s.organization_id = v_subscription.organization_id
        and s.id <> v_subscription.id
        and s.status <> 'canceled'
        and not exists (
          select 1 from public.billing_plan_modules pm
          where pm.plan_key = s.plan_key
            and pm.module not in (
              select module from public.billing_plan_modules where plan_key = v_plan.key
            )
        );
    end if;
  end if;

  update public.billing_invoices
  set status = 'paid',
      paid_at = now(),
      provider_payment_id = coalesce(p_provider_payment_id, provider_payment_id),
      card_pan = coalesce(p_card_pan, card_pan),
      period_start = case when kind = 'addon' then null else v_base end,
      period_end = case when kind = 'addon' then null else v_end end
  where id = v_invoice.id;

  return 'paid';
end;
$$;

-- ============================================================================
-- RLS и права
-- ============================================================================

alter table public.billing_plans enable row level security;
alter table public.billing_plan_modules enable row level security;
alter table public.billing_plan_limits enable row level security;
alter table public.billing_subscriptions enable row level security;
alter table public.billing_subscription_limits enable row level security;
alter table public.billing_invoices enable row level security;

-- Тарифы публичные (лендинг и кабинет), меняются только миграцией или SQL Editor.
revoke all on public.billing_plans, public.billing_plan_modules, public.billing_plan_limits
  from anon, authenticated;
grant select on public.billing_plans, public.billing_plan_modules, public.billing_plan_limits
  to anon, authenticated;

create policy billing_plans_select on public.billing_plans
  for select to anon, authenticated using (true);
create policy billing_plan_modules_select on public.billing_plan_modules
  for select to anon, authenticated using (true);
create policy billing_plan_limits_select on public.billing_plan_limits
  for select to anon, authenticated using (true);

-- Подписки и счета видит владелец. Пишут функции выше; сам владелец меняет только
-- автопродление. Токен карты не читает никто, кроме функций.
revoke all on public.billing_subscriptions, public.billing_subscription_limits,
  public.billing_invoices from anon, authenticated;
grant select (
  id, organization_id, plan_key, status, auto_renew, current_period_start, current_period_end,
  card_pan, canceled_at, created_at
) on public.billing_subscriptions to authenticated;
grant update (auto_renew) on public.billing_subscriptions to authenticated;
grant select on public.billing_subscription_limits, public.billing_invoices to authenticated;

create policy billing_subscriptions_select on public.billing_subscriptions
  for select to authenticated
  using (public.is_org_member(organization_id, array['owner']::public.member_role[]));
create policy billing_subscriptions_update on public.billing_subscriptions
  for update to authenticated
  using (public.is_org_member(organization_id, array['owner']::public.member_role[]))
  with check (public.is_org_member(organization_id, array['owner']::public.member_role[]));

create policy billing_subscription_limits_select on public.billing_subscription_limits
  for select to authenticated
  using (exists (
    select 1 from public.billing_subscriptions s
    where s.id = subscription_id
      and public.is_org_member(s.organization_id, array['owner']::public.member_role[])
  ));

create policy billing_invoices_select on public.billing_invoices
  for select to authenticated
  using (public.is_org_member(organization_id, array['owner']::public.member_role[]));

revoke execute on function public.billing_unit_price(public.billing_plans) from public, anon;
revoke execute on function public.billing_normalize_limits(text, jsonb) from public, anon;
revoke execute on function public.billing_period_price(text, jsonb) from public, anon;
-- Лимит и занятость считает только триггер: чужие счётчики владельцу не нужны.
revoke execute on function public.billing_limit(uuid, text, public.billing_resource) from public, anon, authenticated;
revoke execute on function public.billing_usage(uuid, text, public.billing_resource) from public, anon, authenticated;
revoke execute on function public.billing_enforce_limit() from public, anon, authenticated;
revoke execute on function public.billing_checkout(uuid, text, jsonb, text) from public, anon;
revoke execute on function public.billing_change_limits(uuid, jsonb, text) from public, anon;
revoke execute on function public.billing_apply_payment(text, uuid, boolean, text, text, text)
  from public;

grant execute on function public.billing_checkout(uuid, text, jsonb, text) to authenticated;
grant execute on function public.billing_change_limits(uuid, jsonb, text) to authenticated;
-- Уведомление провайдера приходит без сессии: защищает секрет, а не роль.
grant execute on function public.billing_apply_payment(text, uuid, boolean, text, text, text)
  to anon, authenticated;

commit;
