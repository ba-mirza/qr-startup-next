-- Посещаемость, премиум: селфи при приходе и проверка геолокации.
--
-- Обе функции включает владелец в attendance_settings (пока без оплаты, с плашкой
-- «Премиум»). Когда хотя бы одна включена, attendance_scan без нужных данных не отмечает,
-- а отвечает error = 'requirements': что собрать (селфи, координаты) и куда загрузить фото.
-- Страница скана собирает данные в браузере и вызывает attendance_scan повторно.
--
-- Геолокация: без координат скан не проводится. Вне радиуса точки отметка проходит с
-- меткой far: GPS в помещении ошибается, блокировка мешала бы честным сотрудникам.
-- Селфи: файл в закрытом bucket attendance-selfies, путь <org>/<staff>/<uuid>.jpg.
-- Видит только владелец. Срок хранения — 90 дней (удаление — отдельной задачей).

-- ============================================================================
-- Настройки и смены
-- ============================================================================

alter table public.attendance_settings
  add column selfie_on_check_in boolean not null default false,
  add column geo_required boolean not null default false,
  add column geo_radius_m int not null default 150 check (geo_radius_m between 50 and 1000);

grant insert (selfie_on_check_in, geo_required, geo_radius_m) on public.attendance_settings to authenticated;
grant update (selfie_on_check_in, geo_required, geo_radius_m) on public.attendance_settings to authenticated;

-- ok — в радиусе точки; far — дальше; no_point_location — у точки нет координат.
create type public.attendance_geo_status as enum ('ok', 'far', 'no_point_location');

alter table public.attendance_shifts
  add column check_in_selfie_path text,
  add column check_in_lat double precision check (check_in_lat between -90 and 90),
  add column check_in_lng double precision check (check_in_lng between -180 and 180),
  add column check_in_accuracy_m int check (check_in_accuracy_m >= 0),
  add column check_in_distance_m int check (check_in_distance_m >= 0),
  add column check_in_geo_status public.attendance_geo_status,
  add column check_out_lat double precision check (check_out_lat between -90 and 90),
  add column check_out_lng double precision check (check_out_lng between -180 and 180),
  add column check_out_accuracy_m int check (check_out_accuracy_m >= 0),
  add column check_out_distance_m int check (check_out_distance_m >= 0),
  add column check_out_geo_status public.attendance_geo_status,
  add constraint attendance_shifts_check_in_geo_pair check ((check_in_lat is null) = (check_in_lng is null)),
  add constraint attendance_shifts_check_out_geo_pair check ((check_out_lat is null) = (check_out_lng is null));

-- Одно фото — одна смена: чужое или старое селфи повторно не подставить.
create unique index attendance_shifts_selfie_idx
  on public.attendance_shifts (check_in_selfie_path) where check_in_selfie_path is not null;

-- ============================================================================
-- Согласие сотрудника на селфи
-- ============================================================================

create table public.attendance_selfie_consents (
  staff_account_id uuid primary key references public.staff_accounts (id),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  consented_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

alter table public.attendance_selfie_consents enable row level security;

-- Пишет только attendance_give_selfie_consent.
revoke all on public.attendance_selfie_consents from anon, authenticated;
grant select on public.attendance_selfie_consents to authenticated;

create policy attendance_selfie_consents_select on public.attendance_selfie_consents
  for select to authenticated
  using (
    public.has_module(organization_id, 'attendance')
    and (
      public.is_org_member(organization_id, array['owner']::public.member_role[])
      or staff_account_id = public.current_staff_id(organization_id, 'attendance')
    )
  );

create function public.attendance_give_selfie_consent(p_organization_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_staff_id uuid := public.current_staff_id(p_organization_id, 'attendance');
begin
  if v_staff_id is null then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  insert into public.attendance_selfie_consents (staff_account_id, organization_id)
  values (v_staff_id, p_organization_id)
  on conflict (staff_account_id) do nothing;
end;
$$;

-- ============================================================================
-- Хранилище селфи
-- ============================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('attendance-selfies', 'attendance-selfies', false, 1048576, array['image/jpeg'])
on conflict (id) do nothing;

-- Путь <org>/<staff>/<uuid>.jpg. Разбор без исключений: кривой путь — просто false.
create function public.attendance_selfie_path_parts(p_name text)
returns uuid[]
language plpgsql
immutable
set search_path = ''
as $$
declare
  c_uuid constant text := '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';
  v_parts text[] := string_to_array(p_name, '/');
begin
  if coalesce(array_length(v_parts, 1), 0) <> 3
    or v_parts[1] !~ c_uuid
    or v_parts[2] !~ c_uuid
    or v_parts[3] !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$'
  then
    return null;
  end if;
  return array[v_parts[1]::uuid, v_parts[2]::uuid];
end;
$$;

-- Загружает сотрудник — только в папку своей организации и своего доступа.
create function public.attendance_selfie_writable(p_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    public.current_staff_id(parts[1], 'attendance') = parts[2],
    false
  )
  from (select public.attendance_selfie_path_parts(p_name) as parts) p;
$$;

-- Смотрит владелец организации при подключённом модуле.
create function public.attendance_selfie_readable(p_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    public.is_org_member(parts[1], array['owner']::public.member_role[])
      and public.has_module(parts[1], 'attendance'),
    false
  )
  from (select public.attendance_selfie_path_parts(p_name) as parts) p;
$$;

create policy attendance_selfies_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'attendance-selfies' and public.attendance_selfie_writable(name));

create policy attendance_selfies_select on storage.objects
  for select to authenticated
  using (bucket_id = 'attendance-selfies' and public.attendance_selfie_readable(name));

-- ============================================================================
-- Скан
-- ============================================================================

-- Расстояние по большому кругу, метры.
create function public.attendance_distance_m(
  p_lat1 double precision, p_lng1 double precision,
  p_lat2 double precision, p_lng2 double precision
)
returns int
language sql
immutable
set search_path = ''
as $$
  select round(2 * 6371000 * asin(sqrt(
    power(sin(radians(p_lat2 - p_lat1) / 2), 2)
    + cos(radians(p_lat1)) * cos(radians(p_lat2)) * power(sin(radians(p_lng2 - p_lng1) / 2), 2)
  )))::int;
$$;

drop function public.attendance_scan(text);

-- action: check_in | check_out | already_in | already_out.
-- error: qr_invalid | module_inactive | not_signed_in | requirements | location_invalid | selfie_invalid.
create function public.attendance_scan(
  p_token text,
  p_selfie_path text default null,
  p_lat double precision default null,
  p_lng double precision default null,
  p_accuracy_m double precision default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_qr public.qr_codes;
  v_org public.organizations;
  v_point public.points;
  v_staff_id uuid;
  v_staff_name text;
  v_settings public.attendance_settings;
  v_repeat interval;
  v_open public.attendance_shifts;
  v_last public.attendance_shifts;
  v_action text;
  v_needs_selfie boolean;
  v_consent boolean;
  v_distance int;
  v_geo public.attendance_geo_status;
  v_accuracy int;
  v_parts uuid[];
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
  select * into v_point from public.points where id = v_qr.point_id;
  select * into v_settings from public.attendance_settings where organization_id = v_org.id;
  v_repeat := make_interval(mins => coalesce(v_settings.repeat_scan_minutes, 5));

  perform public.attendance_close_stale(v_org.id, v_staff_id);

  v_base := jsonb_build_object(
    'ok', true,
    'staff_name', v_staff_name,
    'point_name', v_point.name,
    'timezone', v_org.timezone
  );

  -- Что сделает скан. Повтор в окне защиты ничего не требует и ничего не меняет.
  select * into v_open from public.attendance_shifts
  where staff_account_id = v_staff_id and check_out_at is null;

  if found then
    if now() - v_open.check_in_at < v_repeat then
      return v_base || jsonb_build_object('action', 'already_in', 'check_in_at', v_open.check_in_at);
    end if;
    v_action := 'check_out';
  else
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
    v_action := 'check_in';
  end if;

  -- Премиум: чего не хватает — отдаём списком, страница соберёт и повторит.
  v_needs_selfie := v_action = 'check_in' and coalesce(v_settings.selfie_on_check_in, false);
  if (v_needs_selfie and p_selfie_path is null)
    or (coalesce(v_settings.geo_required, false) and (p_lat is null or p_lng is null))
  then
    v_consent := exists (
      select 1 from public.attendance_selfie_consents where staff_account_id = v_staff_id
    );
    return jsonb_build_object(
      'ok', false,
      'error', 'requirements',
      'action', v_action,
      'selfie', v_needs_selfie,
      'selfie_consent', v_consent,
      'location', coalesce(v_settings.geo_required, false),
      'organization_id', v_org.id,
      'staff_account_id', v_staff_id
    );
  end if;

  if v_needs_selfie then
    v_parts := public.attendance_selfie_path_parts(p_selfie_path);
    if v_parts is null
      or v_parts[1] <> v_org.id
      or v_parts[2] <> v_staff_id
      or not exists (
        select 1 from public.attendance_selfie_consents where staff_account_id = v_staff_id
      )
      or not exists (
        select 1 from storage.objects o
        where o.bucket_id = 'attendance-selfies'
          and o.name = p_selfie_path
          and o.owner_id = (select auth.uid())::text
      )
      or exists (
        select 1 from public.attendance_shifts where check_in_selfie_path = p_selfie_path
      )
    then
      return jsonb_build_object('ok', false, 'error', 'selfie_invalid');
    end if;
  end if;

  -- Координаты пишем, даже если проверка выключена, но браузер их прислал.
  if p_lat is not null and p_lng is not null then
    if p_lat not between -90 and 90 or p_lng not between -180 and 180
      or (p_accuracy_m is not null and p_accuracy_m < 0)
    then
      return jsonb_build_object('ok', false, 'error', 'location_invalid');
    end if;
    v_accuracy := round(p_accuracy_m)::int;
    if v_point.latitude is null then
      v_geo := 'no_point_location';
    else
      v_distance := public.attendance_distance_m(v_point.latitude, v_point.longitude, p_lat, p_lng);
      -- Погрешность GPS (до 100 м) идёт в пользу сотрудника.
      v_geo := case
        when v_distance <= coalesce(v_settings.geo_radius_m, 150) + least(coalesce(v_accuracy, 0), 100)
          then 'ok'
        else 'far'
      end;
    end if;
  end if;

  v_base := v_base || jsonb_build_object('geo_status', v_geo, 'distance_m', v_distance);

  if v_action = 'check_out' then
    update public.attendance_shifts
    set
      check_out_at = now(),
      check_out_point_id = v_qr.point_id,
      check_out_lat = p_lat,
      check_out_lng = p_lng,
      check_out_accuracy_m = v_accuracy,
      check_out_distance_m = v_distance,
      check_out_geo_status = v_geo
    where id = v_open.id
    returning * into v_open;

    return v_base || jsonb_build_object(
      'action', 'check_out',
      'check_in_at', v_open.check_in_at,
      'check_out_at', v_open.check_out_at
    );
  end if;

  insert into public.attendance_shifts (
    organization_id, staff_account_id, check_in_point_id, check_in_selfie_path,
    check_in_lat, check_in_lng, check_in_accuracy_m, check_in_distance_m, check_in_geo_status
  )
  values (
    v_org.id, v_staff_id, v_qr.point_id, case when v_needs_selfie then p_selfie_path end,
    p_lat, p_lng, v_accuracy, v_distance, v_geo
  )
  returning * into v_open;

  return v_base || jsonb_build_object('action', 'check_in', 'check_in_at', v_open.check_in_at);
end;
$$;

-- ============================================================================
-- Журнал: селфи и геолокация
-- ============================================================================

create or replace function public.attendance_journal(p_organization_id uuid, p_day date default null)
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
    'auto_closed', s.auto_closed,
    'check_in_selfie_path', s.check_in_selfie_path,
    'check_in_geo_status', s.check_in_geo_status,
    'check_in_distance_m', s.check_in_distance_m,
    'check_out_geo_status', s.check_out_geo_status,
    'check_out_distance_m', s.check_out_distance_m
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

-- ============================================================================
-- Права на функции
-- ============================================================================

revoke execute on function public.attendance_give_selfie_consent(uuid) from public, anon;
revoke execute on function public.attendance_selfie_path_parts(text) from public, anon;
revoke execute on function public.attendance_selfie_writable(text) from public, anon;
revoke execute on function public.attendance_selfie_readable(text) from public, anon;
revoke execute on function public.attendance_distance_m(double precision, double precision, double precision, double precision) from public, anon, authenticated;
revoke execute on function public.attendance_scan(text, text, double precision, double precision, double precision) from public;

grant execute on function public.attendance_give_selfie_consent(uuid) to authenticated;
-- Политики storage.objects вызывают их от имени пользователя.
grant execute on function public.attendance_selfie_path_parts(text) to authenticated;
grant execute on function public.attendance_selfie_writable(text) to authenticated;
grant execute on function public.attendance_selfie_readable(text) to authenticated;
-- anon: человек без сессии сканирует QR и получает not_signed_in со ссылкой на вход.
grant execute on function public.attendance_scan(text, text, double precision, double precision, double precision) to anon, authenticated;
