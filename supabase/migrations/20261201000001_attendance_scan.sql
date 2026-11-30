-- Посещаемость: смены сотрудников по скану QR точки.
--
-- Сотрудник (вход персонала ядра, current_staff_id) сканирует QR точки с purpose
-- 'check_in': первый скан открывает смену, следующий закрывает. Повторный скан в окне
-- repeat_scan_minutes ничего не меняет. Забытая смена закрывается с флагом auto_closed
-- временем границы auto_close_time (часовой пояс организации): при следующем скане
-- сотрудника, при открытии журнала владельцем и при открытии экрана сотрудника.

-- ============================================================================
-- Таблицы
-- ============================================================================

create table public.attendance_settings (
  organization_id uuid primary key references public.organizations (id) on delete cascade,
  -- Время, в которое закрывается забытая смена. Для ночных смен — например, 06:00.
  auto_close_time time not null default '00:00',
  -- Окно, в котором повторный скан не закрывает и не открывает смену.
  repeat_scan_minutes int not null default 5 check (repeat_scan_minutes between 0 and 120),
  created_at timestamptz not null default now()
);

create table public.attendance_shifts (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  -- Доступы не удаляются (is_active = false), поэтому история остаётся.
  staff_account_id uuid not null references public.staff_accounts (id),
  check_in_at timestamptz not null default now(),
  check_in_point_id uuid not null,
  check_out_at timestamptz,
  check_out_point_id uuid,
  -- Смену закрыла система, а не скан сотрудника.
  auto_closed boolean not null default false,
  created_at timestamptz not null default now(),
  constraint attendance_shifts_check_in_point_fkey
    foreign key (check_in_point_id, organization_id) references public.points (id, organization_id),
  constraint attendance_shifts_check_out_point_fkey
    foreign key (check_out_point_id, organization_id) references public.points (id, organization_id),
  constraint attendance_shifts_out_after_in check (check_out_at is null or check_out_at >= check_in_at),
  constraint attendance_shifts_auto_closed_has_out check (not auto_closed or check_out_at is not null)
);

-- У сотрудника одна открытая смена.
create unique index attendance_shifts_one_open_idx
  on public.attendance_shifts (staff_account_id) where check_out_at is null;
create index attendance_shifts_org_check_in_idx
  on public.attendance_shifts (organization_id, check_in_at desc);
create index attendance_shifts_staff_check_in_idx
  on public.attendance_shifts (staff_account_id, check_in_at desc);

-- ============================================================================
-- RLS и права на таблицы
-- ============================================================================

alter table public.attendance_settings enable row level security;
alter table public.attendance_shifts enable row level security;

revoke all on public.attendance_settings from anon, authenticated;
grant select on public.attendance_settings to authenticated;
grant insert (organization_id, auto_close_time, repeat_scan_minutes) on public.attendance_settings to authenticated;
grant update (auto_close_time, repeat_scan_minutes) on public.attendance_settings to authenticated;

create policy attendance_settings_select on public.attendance_settings
  for select to authenticated
  using (
    public.is_org_member(organization_id, array['owner']::public.member_role[])
    and public.has_module(organization_id, 'attendance')
  );

create policy attendance_settings_insert on public.attendance_settings
  for insert to authenticated
  with check (
    public.is_org_member(organization_id, array['owner']::public.member_role[])
    and public.has_module(organization_id, 'attendance')
  );

create policy attendance_settings_update on public.attendance_settings
  for update to authenticated
  using (
    public.is_org_member(organization_id, array['owner']::public.member_role[])
    and public.has_module(organization_id, 'attendance')
  )
  with check (
    public.is_org_member(organization_id, array['owner']::public.member_role[])
    and public.has_module(organization_id, 'attendance')
  );

-- Смены пишут только функции ниже: прямой записи нет ни у кого.
revoke all on public.attendance_shifts from anon, authenticated;
grant select on public.attendance_shifts to authenticated;

create policy attendance_shifts_select on public.attendance_shifts
  for select to authenticated
  using (
    public.has_module(organization_id, 'attendance')
    and (
      public.is_org_member(organization_id, array['owner']::public.member_role[])
      or staff_account_id = public.current_staff_id(organization_id, 'attendance')
    )
  );

-- ============================================================================
-- Автозакрытие
-- ============================================================================

-- Ближайший момент p_close_time (по часам p_timezone) строго после p_check_in.
create function public.attendance_close_boundary(
  p_check_in timestamptz,
  p_timezone text,
  p_close_time time
)
returns timestamptz
language plpgsql
stable
set search_path = ''
as $$
declare
  v_local timestamp := p_check_in at time zone p_timezone;
  v_candidate timestamp := v_local::date + p_close_time;
begin
  if v_candidate <= v_local then
    v_candidate := v_candidate + interval '1 day';
  end if;
  return v_candidate at time zone p_timezone;
end;
$$;

-- Закрывает забытые смены организации (или одного сотрудника) временем границы.
create function public.attendance_close_stale(
  p_organization_id uuid,
  p_staff_account_id uuid default null
)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.attendance_shifts s
  set
    check_out_at = public.attendance_close_boundary(s.check_in_at, o.timezone, coalesce(st.auto_close_time, '00:00')),
    auto_closed = true
  from public.organizations o
  left join public.attendance_settings st on st.organization_id = o.id
  where o.id = p_organization_id
    and s.organization_id = o.id
    and s.check_out_at is null
    and (p_staff_account_id is null or s.staff_account_id = p_staff_account_id)
    and public.attendance_close_boundary(s.check_in_at, o.timezone, coalesce(st.auto_close_time, '00:00')) <= now();
$$;

-- ============================================================================
-- Скан
-- ============================================================================

-- Результат — jsonb со статусом: страница скана показывает его без исключений.
-- action: check_in | check_out | already_in | already_out.
create function public.attendance_scan(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_qr public.qr_codes;
  v_org public.organizations;
  v_staff_id uuid;
  v_staff_name text;
  v_point_name text;
  v_repeat interval;
  v_open public.attendance_shifts;
  v_last public.attendance_shifts;
  v_base jsonb;
begin
  if p_token is null or p_token !~ '^[0-9a-f]{32}$' then
    return jsonb_build_object('ok', false, 'error', 'qr_invalid');
  end if;

  select q.* into v_qr
  from public.qr_codes q
  join public.points p on p.id = q.point_id and p.is_active
  where q.token = p_token
    and q.is_active
    and (q.expires_at is null or q.expires_at > now())
    and q.module = 'attendance'
    and q.purpose = 'check_in';
  if not found then
    return jsonb_build_object('ok', false, 'error', 'qr_invalid');
  end if;

  select * into v_org from public.organizations where id = v_qr.organization_id;

  if not public.has_module(v_org.id, 'attendance') then
    return jsonb_build_object('ok', false, 'error', 'module_inactive');
  end if;

  v_staff_id := public.current_staff_id(v_org.id, 'attendance');
  if v_staff_id is null then
    -- slug и так публичный (ссылка входа персонала): нужен, чтобы отправить на вход.
    return jsonb_build_object('ok', false, 'error', 'not_signed_in', 'organization_slug', v_org.slug);
  end if;

  -- Два скана одновременно (двойное открытие страницы) обрабатываются по очереди.
  select name into v_staff_name from public.staff_accounts where id = v_staff_id for update;
  select name into v_point_name from public.points where id = v_qr.point_id;
  select make_interval(mins => coalesce(
    (select repeat_scan_minutes from public.attendance_settings where organization_id = v_org.id), 5
  )) into v_repeat;

  perform public.attendance_close_stale(v_org.id, v_staff_id);

  v_base := jsonb_build_object(
    'ok', true,
    'staff_name', v_staff_name,
    'point_name', v_point_name,
    'timezone', v_org.timezone
  );

  select * into v_open from public.attendance_shifts
  where staff_account_id = v_staff_id and check_out_at is null;

  if found then
    if now() - v_open.check_in_at < v_repeat then
      return v_base || jsonb_build_object('action', 'already_in', 'check_in_at', v_open.check_in_at);
    end if;

    update public.attendance_shifts
    set check_out_at = now(), check_out_point_id = v_qr.point_id
    where id = v_open.id
    returning * into v_open;

    return v_base || jsonb_build_object(
      'action', 'check_out',
      'check_in_at', v_open.check_in_at,
      'check_out_at', v_open.check_out_at
    );
  end if;

  -- Двойной скан на выходе не должен открыть новую смену.
  select * into v_last from public.attendance_shifts
  where staff_account_id = v_staff_id and not auto_closed
  order by check_out_at desc nulls last
  limit 1;
  if found and v_last.check_out_at is not null and now() - v_last.check_out_at < v_repeat then
    return v_base || jsonb_build_object(
      'action', 'already_out',
      'check_in_at', v_last.check_in_at,
      'check_out_at', v_last.check_out_at
    );
  end if;

  insert into public.attendance_shifts (organization_id, staff_account_id, check_in_point_id)
  values (v_org.id, v_staff_id, v_qr.point_id)
  returning * into v_open;

  return v_base || jsonb_build_object('action', 'check_in', 'check_in_at', v_open.check_in_at);
end;
$$;

-- ============================================================================
-- Чтение: журнал владельца и экран сотрудника
-- ============================================================================

-- Смены, пересекающие день p_day (по умолчанию сегодня) в часовом поясе организации.
create function public.attendance_journal(p_organization_id uuid, p_day date default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_timezone text;
  v_day date;
  v_from timestamptz;
  v_to timestamptz;
  v_shifts jsonb;
begin
  if not public.is_org_member(p_organization_id, array['owner']::public.member_role[]) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if not public.has_module(p_organization_id, 'attendance') then
    raise exception 'module_inactive' using errcode = 'P0001';
  end if;

  perform public.attendance_close_stale(p_organization_id);

  select timezone into v_timezone from public.organizations where id = p_organization_id;
  v_day := coalesce(p_day, (now() at time zone v_timezone)::date);
  v_from := v_day::timestamp at time zone v_timezone;
  v_to := (v_day + 1)::timestamp at time zone v_timezone;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', s.id,
    'staff_account_id', s.staff_account_id,
    'staff_name', a.name,
    'check_in_at', s.check_in_at,
    'check_in_point_name', pi.name,
    'check_out_at', s.check_out_at,
    'check_out_point_name', po.name,
    'auto_closed', s.auto_closed
  ) order by s.check_in_at desc), '[]'::jsonb)
  into v_shifts
  from public.attendance_shifts s
  join public.staff_accounts a on a.id = s.staff_account_id
  join public.points pi on pi.id = s.check_in_point_id
  left join public.points po on po.id = s.check_out_point_id
  where s.organization_id = p_organization_id
    and s.check_in_at < v_to
    and (s.check_out_at is null or s.check_out_at >= v_from);

  return jsonb_build_object(
    'day', v_day,
    'today', (now() at time zone v_timezone)::date,
    'timezone', v_timezone,
    'shifts', v_shifts
  );
end;
$$;

-- Экран сотрудника: открытая смена и последние закрытые.
create function public.attendance_my_shifts(p_organization_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_staff_id uuid := public.current_staff_id(p_organization_id, 'attendance');
  v_shifts jsonb;
begin
  if v_staff_id is null then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  perform public.attendance_close_stale(p_organization_id, v_staff_id);

  select coalesce(jsonb_agg(row order by (row ->> 'check_in_at') desc), '[]'::jsonb)
  into v_shifts
  from (
    select jsonb_build_object(
      'id', s.id,
      'check_in_at', s.check_in_at,
      'check_in_point_name', pi.name,
      'check_out_at', s.check_out_at,
      'check_out_point_name', po.name,
      'auto_closed', s.auto_closed
    ) as row
    from public.attendance_shifts s
    join public.points pi on pi.id = s.check_in_point_id
    left join public.points po on po.id = s.check_out_point_id
    where s.staff_account_id = v_staff_id
    order by s.check_in_at desc
    limit 10
  ) recent;

  return jsonb_build_object(
    'timezone', (select timezone from public.organizations where id = p_organization_id),
    'shifts', v_shifts
  );
end;
$$;

-- ============================================================================
-- Права на функции
-- ============================================================================

revoke execute on function public.attendance_close_boundary(timestamptz, text, time) from public, anon, authenticated;
revoke execute on function public.attendance_close_stale(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.attendance_scan(text) from public, anon;
revoke execute on function public.attendance_journal(uuid, date) from public, anon;
revoke execute on function public.attendance_my_shifts(uuid) from public, anon;

-- anon: человек без сессии сканирует QR и получает not_signed_in со ссылкой на вход.
grant execute on function public.attendance_scan(text) to anon, authenticated;
grant execute on function public.attendance_journal(uuid, date) to authenticated;
grant execute on function public.attendance_my_shifts(uuid) to authenticated;
