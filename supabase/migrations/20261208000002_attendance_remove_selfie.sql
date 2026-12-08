-- Посещаемость: селфи при приходе убрано (решение 2026-12-08).
--
-- Фича требовала хранилища фото, согласия на биометрию и фонового удаления по сроку.
-- Биометрию позже сделаем отдельным сервисом, без Supabase. Геолокация остаётся.
--
-- Перед применением владелец удаляет файлы и сам bucket attendance-selfies в Dashboard →
-- Storage: SQL-запросом файлы Storage не удалить (Supabase запрещает DELETE из
-- storage.objects, а файл остался бы в бакете).
--
-- Удаляются: настройка selfie_on_check_in, путь к фото в сменах, таблица согласий,
-- политики и функции bucket. attendance_scan пересоздаётся без параметра p_selfie_path,
-- attendance_journal — без пути к фото.

begin;

-- Политики зависят от функций разбора пути — сначала они.
drop policy if exists attendance_selfies_insert on storage.objects;
drop policy if exists attendance_selfies_select on storage.objects;

drop function public.attendance_scan(text, text, double precision, double precision, double precision);
drop function public.attendance_selfie_writable(text);
drop function public.attendance_selfie_readable(text);
drop function public.attendance_selfie_path_parts(text);
drop function public.attendance_give_selfie_consent(uuid);

drop table public.attendance_selfie_consents;

-- Вместе с колонками уходят индекс attendance_shifts_selfie_idx и column-level grants.
alter table public.attendance_shifts drop column check_in_selfie_path;
alter table public.attendance_settings drop column selfie_on_check_in;

-- ============================================================================
-- Скан без селфи
-- ============================================================================

-- action: check_in | check_out | already_in | already_out.
-- error: qr_invalid | module_inactive | not_signed_in | requirements | location_invalid.
create function public.attendance_scan(
  p_token text,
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
  v_distance int;
  v_geo public.attendance_geo_status;
  v_accuracy int;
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

  -- Премиум: без координат скан не проводится — страница запросит геолокацию и повторит.
  if coalesce(v_settings.geo_required, false) and (p_lat is null or p_lng is null) then
    return jsonb_build_object(
      'ok', false,
      'error', 'requirements',
      'action', v_action,
      'location', true
    );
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
    organization_id, staff_account_id, check_in_point_id,
    check_in_lat, check_in_lng, check_in_accuracy_m, check_in_distance_m, check_in_geo_status
  )
  values (
    v_org.id, v_staff_id, v_qr.point_id,
    p_lat, p_lng, v_accuracy, v_distance, v_geo
  )
  returning * into v_open;

  return v_base || jsonb_build_object('action', 'check_in', 'check_in_at', v_open.check_in_at);
end;
$$;

-- ============================================================================
-- Журнал без фото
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
-- Права
-- ============================================================================

revoke execute on function public.attendance_scan(text, double precision, double precision, double precision) from public;
-- anon: человек без сессии сканирует QR и получает not_signed_in со ссылкой на вход.
grant execute on function public.attendance_scan(text, double precision, double precision, double precision) to anon, authenticated;

commit;
