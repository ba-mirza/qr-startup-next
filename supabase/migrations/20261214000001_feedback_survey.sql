-- Модуль «Фидбэк»: опрос гостей по QR.
-- Владелец составляет вопросы (оценка 1–5, выбор варианта, свободный ответ), гость
-- анонимно отвечает по QR точки, владелец смотрит статистику и ответы.
--
-- Запись вопросов — только через feedback_save_questions (вопрос и его варианты
-- меняются вместе), ответы гостей — только через feedback_submit.
-- Вопросы и варианты не удаляются: на них ссылаются ответы, поэтому is_active = false.

begin;

create table public.feedback_questions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations on delete cascade,
  kind text not null check (kind in ('rating', 'choice', 'text')),
  title text not null check (char_length(btrim(title)) between 1 and 200),
  is_required boolean not null default true,
  position int not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (organization_id, id)
);
create index feedback_questions_order on public.feedback_questions (organization_id, position);

create table public.feedback_options (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  question_id uuid not null,
  label text not null check (char_length(btrim(label)) between 1 and 100),
  position int not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (question_id, id),
  foreign key (organization_id, question_id)
    references public.feedback_questions (organization_id, id) on delete cascade
);
create index feedback_options_question on public.feedback_options (organization_id, question_id, position);

create table public.feedback_responses (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations on delete cascade,
  point_id uuid not null,
  qr_code_id uuid not null references public.qr_codes,
  -- sha256 от случайного id устройства гостя: ограничение частоты без хранения самого id.
  device_hash text not null check (device_hash ~ '^[0-9a-f]{64}$'),
  is_resolved boolean not null default false,
  created_at timestamptz not null default now(),
  unique (organization_id, id),
  foreign key (point_id, organization_id) references public.points (id, organization_id)
);
create index feedback_responses_recent on public.feedback_responses (organization_id, created_at desc);
create index feedback_responses_device on public.feedback_responses (point_id, device_hash, created_at desc);
create index feedback_responses_qr on public.feedback_responses (qr_code_id, created_at desc);

-- Вопросы и варианты владелец не удаляет (нет права delete), поэтому каскад от них
-- срабатывает только при удалении организации: иначе её удаление упирается в ответы.
create table public.feedback_answers (
  organization_id uuid not null,
  response_id uuid not null,
  question_id uuid not null,
  option_id uuid,
  rating smallint check (rating between 1 and 5),
  comment text check (char_length(comment) between 1 and 1000),
  created_at timestamptz not null default now(),
  primary key (response_id, question_id),
  check (num_nonnulls(option_id, rating, comment) = 1),
  foreign key (organization_id, response_id)
    references public.feedback_responses (organization_id, id) on delete cascade,
  foreign key (organization_id, question_id)
    references public.feedback_questions (organization_id, id) on delete cascade,
  -- Вариант принадлежит именно этому вопросу.
  foreign key (question_id, option_id)
    references public.feedback_options (question_id, id) on delete cascade
);
create index feedback_answers_question on public.feedback_answers (question_id);

revoke all on public.feedback_questions, public.feedback_options,
  public.feedback_responses, public.feedback_answers from public, anon, authenticated;
grant select, update (is_active) on public.feedback_questions to authenticated;
grant select on public.feedback_options to authenticated;
grant select, update (is_resolved) on public.feedback_responses to authenticated;
grant select on public.feedback_answers to authenticated;

alter table public.feedback_questions enable row level security;
create policy feedback_questions_select on public.feedback_questions for select to authenticated
  using (public.is_org_member(organization_id, array['owner']::public.member_role[]) and public.has_module(organization_id, 'feedback'));
create policy feedback_questions_update on public.feedback_questions for update to authenticated
  using (public.is_org_member(organization_id, array['owner']::public.member_role[]) and public.has_module(organization_id, 'feedback'))
  with check (public.is_org_member(organization_id, array['owner']::public.member_role[]) and public.has_module(organization_id, 'feedback'));

alter table public.feedback_options enable row level security;
create policy feedback_options_select on public.feedback_options for select to authenticated
  using (public.is_org_member(organization_id, array['owner']::public.member_role[]) and public.has_module(organization_id, 'feedback'));

alter table public.feedback_responses enable row level security;
create policy feedback_responses_select on public.feedback_responses for select to authenticated
  using (public.is_org_member(organization_id, array['owner']::public.member_role[]) and public.has_module(organization_id, 'feedback'));
create policy feedback_responses_update on public.feedback_responses for update to authenticated
  using (public.is_org_member(organization_id, array['owner']::public.member_role[]) and public.has_module(organization_id, 'feedback'))
  with check (public.is_org_member(organization_id, array['owner']::public.member_role[]) and public.has_module(organization_id, 'feedback'));

alter table public.feedback_answers enable row level security;
create policy feedback_answers_select on public.feedback_answers for select to authenticated
  using (public.is_org_member(organization_id, array['owner']::public.member_role[]) and public.has_module(organization_id, 'feedback'));

-- ============================================================================
-- Владелец
-- ============================================================================

create function public.feedback_assert_owner(p_organization_id uuid) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_org_member(p_organization_id, array['owner']::public.member_role[]) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if not public.has_module(p_organization_id, 'feedback') then
    raise exception 'module_inactive' using errcode = 'P0001';
  end if;
end $$;
revoke execute on function public.feedback_assert_owner(uuid) from public, anon, authenticated;

-- Создать или изменить вопросы вместе с вариантами одной транзакцией.
-- p_questions: [{ id?, kind, title, required, options?: [{ id?, label }] }].
-- Новый вопрос встаёт в конец. Тип вопроса после создания не меняется: на него ссылаются ответы.
-- Варианты, которых нет в списке, выключаются; порядок вариантов — порядок в списке.
create function public.feedback_save_questions(p_organization_id uuid, p_questions jsonb)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  q jsonb;
  o jsonb;
  v_id uuid;
  v_kind text;
  v_title text;
  v_required boolean;
  v_option_id uuid;
  v_label text;
  v_kept uuid[];
  v_labels text[];
  v_position int;
begin
  perform public.feedback_assert_owner(p_organization_id);
  if jsonb_typeof(p_questions) is distinct from 'array'
    or jsonb_array_length(p_questions) not between 1 and 20 then
    raise exception 'invalid_input' using errcode = '22023';
  end if;
  -- Сохранения одной организации по очереди: лимит вопросов и порядок без гонок.
  perform pg_advisory_xact_lock(hashtextextended('feedback_questions:' || p_organization_id::text, 0));

  for q in select value from jsonb_array_elements(p_questions) loop
    if jsonb_typeof(q) is distinct from 'object' then
      raise exception 'invalid_input' using errcode = '22023';
    end if;
    v_kind := q->>'kind';
    v_title := btrim(coalesce(q->>'title', ''));
    v_required := coalesce((q->>'required')::boolean, true);
    if v_kind is null or v_kind not in ('rating', 'choice', 'text')
      or char_length(v_title) not between 1 and 200 then
      raise exception 'invalid_input' using errcode = '22023';
    end if;

    if v_kind = 'choice' then
      if jsonb_typeof(q->'options') is distinct from 'array'
        or jsonb_array_length(q->'options') not between 2 and 10 then
        raise exception 'invalid_options' using errcode = '22023';
      end if;
      select array_agg(lower(btrim(coalesce(value->>'label', '')))) into v_labels
      from jsonb_array_elements(q->'options');
      if exists (select from unnest(v_labels) l where char_length(l) not between 1 and 100)
        or (select count(distinct l) from unnest(v_labels) l) <> cardinality(v_labels) then
        raise exception 'invalid_options' using errcode = '22023';
      end if;
    end if;

    if q ? 'id' and q->>'id' is not null then
      v_id := (q->>'id')::uuid;
      update public.feedback_questions
      set title = v_title, is_required = v_required
      where id = v_id and organization_id = p_organization_id and kind = v_kind;
      if not found then
        raise exception 'question_not_found' using errcode = 'P0002';
      end if;
    else
      if (select count(*) from public.feedback_questions
          where organization_id = p_organization_id and is_active) >= 10 then
        raise exception 'too_many_questions' using errcode = 'P0001';
      end if;
      insert into public.feedback_questions (organization_id, kind, title, is_required, position)
      values (
        p_organization_id, v_kind, v_title, v_required,
        coalesce((select max(position) + 1 from public.feedback_questions
                  where organization_id = p_organization_id), 0)
      )
      returning id into v_id;
    end if;

    if v_kind = 'choice' then
      v_kept := array[]::uuid[];
      v_position := 0;
      for o in select value from jsonb_array_elements(q->'options') loop
        v_label := btrim(o->>'label');
        if o ? 'id' and o->>'id' is not null then
          update public.feedback_options
          set label = v_label, position = v_position, is_active = true
          where id = (o->>'id')::uuid and question_id = v_id
          returning id into v_option_id;
          if v_option_id is null then
            raise exception 'question_not_found' using errcode = 'P0002';
          end if;
        else
          insert into public.feedback_options (organization_id, question_id, label, position)
          values (p_organization_id, v_id, v_label, v_position)
          returning id into v_option_id;
        end if;
        v_kept := v_kept || v_option_id;
        v_position := v_position + 1;
        v_option_id := null;
      end loop;
      update public.feedback_options
      set is_active = false
      where question_id = v_id and is_active and id <> all (v_kept);
    end if;
  end loop;
end $$;

-- Порядок активных вопросов: p_ids — все активные вопросы организации в новом порядке.
create function public.feedback_reorder_questions(p_organization_id uuid, p_ids uuid[])
returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.feedback_assert_owner(p_organization_id);
  perform pg_advisory_xact_lock(hashtextextended('feedback_questions:' || p_organization_id::text, 0));
  if p_ids is null
    or cardinality(p_ids) <> (select count(distinct x) from unnest(p_ids) x)
    or (select array_agg(id order by id) from public.feedback_questions
        where organization_id = p_organization_id and is_active)
      is distinct from (select array_agg(x order by x) from unnest(p_ids) x) then
    raise exception 'invalid_input' using errcode = '22023';
  end if;
  update public.feedback_questions q
  set position = ids.ord
  from unnest(p_ids) with ordinality as ids(id, ord)
  where q.id = ids.id and q.organization_id = p_organization_id;
end $$;

-- Статистика за последние p_days дней, включая сегодня (дни — в часовом поясе организации,
-- null — за всё время), с фильтром по точке и QR. Сравнение — по точкам, QR или дням (p_group).
-- В сравнении у вопроса с выбором считается доля первого варианта: владелец ставит
-- первым целевой ответ («Да», «Всё нашли»).
create function public.feedback_stats(
  p_organization_id uuid,
  p_days int default null,
  p_point_id uuid default null,
  p_qr_code_id uuid default null,
  p_group text default 'point'
)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_timezone text;
  v_from timestamptz;
  v_result jsonb;
begin
  perform public.feedback_assert_owner(p_organization_id);
  if p_group is null or p_group not in ('point', 'qr', 'day')
    or p_days not between 1 and 366 then
    raise exception 'invalid_input' using errcode = '22023';
  end if;
  select timezone into v_timezone from public.organizations where id = p_organization_id;
  if p_days is not null then
    v_from := ((now() at time zone v_timezone)::date - (p_days - 1))::timestamp at time zone v_timezone;
  end if;

  with r as (
    select r.id, r.point_id, r.qr_code_id, (r.created_at at time zone v_timezone)::date as day
    from public.feedback_responses r
    where r.organization_id = p_organization_id
      and (v_from is null or r.created_at >= v_from)
      and (p_point_id is null or r.point_id = p_point_id)
      and (p_qr_code_id is null or r.qr_code_id = p_qr_code_id)
  ),
  x as (
    select a.* from public.feedback_answers a join r on r.id = a.response_id
  ),
  g as (
    select
      case p_group when 'point' then r.point_id::text when 'qr' then r.qr_code_id::text else r.day::text end as key,
      r.id
    from r
  ),
  first_options as (
    select distinct on (o.question_id) o.question_id, o.id
    from public.feedback_options o
    where o.organization_id = p_organization_id and o.is_active
    order by o.question_id, o.position, o.id
  ),
  -- По каждой группе и вопросу: value — среднее (оценка) или доля первого варианта (выбор),
  -- answered — на сколько ответов опирается value.
  m as (
    select g.key, x.question_id, count(*) as answered,
      case q.kind
        when 'rating' then round(avg(x.rating), 2)
        when 'choice' then round(count(*) filter (where x.option_id = f.id)::numeric / count(*), 4)
      end as value
    from g
    join x on x.response_id = g.id
    join public.feedback_questions q on q.id = x.question_id
    left join first_options f on f.question_id = q.id
    group by g.key, x.question_id, q.kind, f.id
  )
  select jsonb_build_object(
    'timezone', v_timezone,
    'responses', (select count(*) from r),
    -- Активные вопросы и выключенные, на которые есть ответы за период.
    'questions', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', q.id,
        'kind', q.kind,
        'title', q.title,
        'is_active', q.is_active,
        'answered', st.answered,
        'average', st.average,
        'ratings', case when q.kind = 'rating' then (
          select jsonb_agg(jsonb_build_object(
            'value', v,
            'count', (select count(*) from x where x.question_id = q.id and x.rating = v)
          ) order by v desc)
          from generate_series(1, 5) v
        ) end,
        'options', case when q.kind = 'choice' then (
          select jsonb_agg(jsonb_build_object(
            'id', o.id, 'label', o.label, 'is_active', o.is_active, 'count', oc.count
          ) order by o.is_active desc, o.position, o.id)
          from public.feedback_options o
          cross join lateral (select count(*) as count from x where x.option_id = o.id) oc
          where o.question_id = q.id and (o.is_active or oc.count > 0)
        ) end
      ) order by q.is_active desc, q.position, q.created_at), '[]'::jsonb)
      from public.feedback_questions q
      cross join lateral (
        select count(*) as answered, round(avg(x.rating), 2) as average
        from x where x.question_id = q.id
      ) st
      where q.organization_id = p_organization_id and (q.is_active or st.answered > 0)
    ),
    'rows', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'key', gg.key,
        'title', case p_group
          when 'point' then (select name from public.points where id = gg.key::uuid)
          when 'qr' then (select label from public.qr_codes where id = gg.key::uuid)
          else gg.key end,
        'subtitle', case when p_group = 'qr' then (
          select p.name from public.qr_codes c join public.points p on p.id = c.point_id
          where c.id = gg.key::uuid
        ) end,
        'responses', gg.responses,
        'metrics', coalesce((
          select jsonb_object_agg(m.question_id, jsonb_build_object('value', m.value, 'answered', m.answered))
          from m where m.key = gg.key
        ), '{}'::jsonb)
      ) order by case when p_group = 'day' then gg.key end desc, gg.responses desc, gg.key), '[]'::jsonb)
      from (select key, count(*) as responses from g group by key) gg
    )
  )
  into v_result;

  return v_result;
end $$;

-- ============================================================================
-- Гость
-- ============================================================================

-- Только внутренний вызов: наружу не отдаём строку ядра с токеном и id организации.
create function public.feedback_survey_qr(p_token text) returns public.qr_codes
language plpgsql stable security definer set search_path = '' as $$
declare
  q public.qr_codes;
  resolved jsonb := public.resolve_qr(p_token);
begin
  if resolved->>'module' is distinct from 'feedback'
    or resolved->>'purpose' is distinct from 'review' then
    raise exception 'qr_not_found' using errcode = 'P0002';
  end if;
  select * into q from public.qr_codes where token = p_token and point_id is not null;
  if not found then raise exception 'qr_not_found' using errcode = 'P0002'; end if;
  return q;
end $$;
revoke execute on function public.feedback_survey_qr(text) from public, anon, authenticated;

-- Вопросы опроса для гостя. Вопрос с выбором без активных вариантов не показываем.
create function public.feedback_open(p_token text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare q public.qr_codes := public.feedback_survey_qr(p_token);
begin
  return jsonb_build_object(
    'organization', (select name from public.organizations where id = q.organization_id),
    'point', (select name from public.points where id = q.point_id),
    'label', q.label,
    'questions', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', fq.id,
        'kind', fq.kind,
        'title', fq.title,
        'required', fq.is_required,
        'options', coalesce(opts.items, '[]'::jsonb)
      ) order by fq.position, fq.created_at)
      from public.feedback_questions fq
      left join lateral (
        select jsonb_agg(jsonb_build_object('id', o.id, 'label', o.label) order by o.position, o.id) as items
        from public.feedback_options o
        where o.question_id = fq.id and o.is_active
      ) opts on true
      where fq.organization_id = q.organization_id and fq.is_active
        and (fq.kind <> 'choice' or opts.items is not null)
    ), '[]'::jsonb)
  );
end $$;

-- Ответ гостя. p_device — случайный id устройства из браузера, p_answers —
-- [{ question_id, option_id? | rating? | comment? }]. Пустой комментарий — нет ответа.
-- С одного устройства — один ответ на точку за 6 часов, на один QR — не больше 30 за 10 минут.
create function public.feedback_submit(p_token text, p_device text, p_answers jsonb)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  q public.qr_codes := public.feedback_survey_qr(p_token);
  v_hash text;
  v_response uuid;
  a jsonb;
  v_question public.feedback_questions;
  v_option uuid;
  v_rating int;
  v_comment text;
  v_answered uuid[] := array[]::uuid[];
begin
  if p_device is null or char_length(p_device) not between 16 and 128
    or jsonb_typeof(p_answers) is distinct from 'array'
    or jsonb_array_length(p_answers) > 20 then
    raise exception 'invalid_input' using errcode = '22023';
  end if;
  v_hash := encode(extensions.digest(p_device, 'sha256'), 'hex');

  -- Ответы с одного QR по очереди: проверки частоты без гонок.
  perform pg_advisory_xact_lock(hashtextextended('feedback_qr:' || q.id::text, 0));
  if exists (
    select from public.feedback_responses
    where point_id = q.point_id and device_hash = v_hash and created_at > now() - interval '6 hours'
  ) then
    raise exception 'already_sent' using errcode = 'P0001';
  end if;
  if (select count(*) from public.feedback_responses
      where qr_code_id = q.id and created_at > now() - interval '10 minutes') >= 30 then
    raise exception 'too_many' using errcode = 'P0001';
  end if;

  insert into public.feedback_responses (organization_id, point_id, qr_code_id, device_hash)
  values (q.organization_id, q.point_id, q.id, v_hash)
  returning id into v_response;

  for a in select value from jsonb_array_elements(p_answers) loop
    if jsonb_typeof(a) is distinct from 'object' then
      raise exception 'invalid_input' using errcode = '22023';
    end if;
    begin
      select * into v_question from public.feedback_questions
      where id = (a->>'question_id')::uuid and organization_id = q.organization_id and is_active;
    exception when invalid_text_representation then
      raise exception 'invalid_input' using errcode = '22023';
    end;
    if not found or v_question.id = any (v_answered) then
      raise exception 'invalid_input' using errcode = '22023';
    end if;

    v_option := null;
    v_rating := null;
    v_comment := null;
    case v_question.kind
      when 'rating' then
        if jsonb_typeof(a->'rating') is distinct from 'number'
          or (a->>'rating')::numeric not in (1, 2, 3, 4, 5) then
          raise exception 'invalid_input' using errcode = '22023';
        end if;
        v_rating := (a->>'rating')::int;
      when 'choice' then
        select o.id into v_option from public.feedback_options o
        where o.question_id = v_question.id and o.is_active and o.id::text = a->>'option_id';
        if v_option is null then
          raise exception 'invalid_input' using errcode = '22023';
        end if;
      else
        v_comment := nullif(btrim(coalesce(a->>'comment', '')), '');
        if v_comment is null then continue; end if;
        if char_length(v_comment) > 1000 then
          raise exception 'invalid_input' using errcode = '22023';
        end if;
    end case;

    insert into public.feedback_answers (organization_id, response_id, question_id, option_id, rating, comment)
    values (q.organization_id, v_response, v_question.id, v_option, v_rating, v_comment);
    v_answered := v_answered || v_question.id;
  end loop;

  if cardinality(v_answered) = 0 then
    raise exception 'invalid_input' using errcode = '22023';
  end if;
  -- Обязательный вопрос с выбором без вариантов гость не видит (feedback_open), его не требуем.
  if exists (
    select from public.feedback_questions fq
    where fq.organization_id = q.organization_id and fq.is_active and fq.is_required
      and fq.id <> all (v_answered)
      and (fq.kind <> 'choice' or exists (
        select from public.feedback_options o where o.question_id = fq.id and o.is_active))
  ) then
    raise exception 'required_missing' using errcode = 'P0001';
  end if;
end $$;

revoke execute on function
  public.feedback_save_questions(uuid, jsonb),
  public.feedback_reorder_questions(uuid, uuid[]),
  public.feedback_stats(uuid, int, uuid, uuid, text),
  public.feedback_open(text),
  public.feedback_submit(text, text, jsonb)
from public, anon;
grant execute on function
  public.feedback_save_questions(uuid, jsonb),
  public.feedback_reorder_questions(uuid, uuid[]),
  public.feedback_stats(uuid, int, uuid, uuid, text)
to authenticated;
grant execute on function public.feedback_open(text), public.feedback_submit(text, text, jsonb)
  to anon, authenticated;

commit;
