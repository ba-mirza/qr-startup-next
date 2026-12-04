begin;

create table public.menu_categories (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 100),
  created_at timestamptz not null default now(),
  unique (organization_id, id)
);
create unique index menu_categories_name on public.menu_categories (organization_id, lower(btrim(name)));

create table public.menu_items (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations on delete cascade,
  category_id uuid not null,
  name text not null check (char_length(btrim(name)) between 1 and 100),
  price numeric(12,2) not null check (price >= 0 and price <> 'NaN'),
  is_available boolean not null default true,
  created_at timestamptz not null default now(),
  foreign key (organization_id, category_id) references public.menu_categories (organization_id, id) on delete restrict
);
create index menu_items_category on public.menu_items (organization_id, category_id);

create table public.menu_waiter_calls (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations on delete cascade,
  qr_code_id uuid not null references public.qr_codes on delete restrict,
  point_id uuid not null,
  point_name text not null,
  table_label text,
  is_open boolean not null default true,
  created_at timestamptz not null default now(),
  foreign key (point_id, organization_id) references public.points (id, organization_id) on delete restrict
);
create unique index menu_one_open_call on public.menu_waiter_calls (qr_code_id) where is_open;
create index menu_call_queue on public.menu_waiter_calls (organization_id, created_at) where is_open;
create index menu_recent_call on public.menu_waiter_calls (qr_code_id, created_at desc);

revoke all on public.menu_categories, public.menu_items, public.menu_waiter_calls from public, anon, authenticated;
grant select, delete, insert (organization_id, name), update (name) on public.menu_categories to authenticated;
grant select, delete, insert (organization_id, category_id, name, price, is_available),
  update (category_id, name, price, is_available) on public.menu_items to authenticated;
grant select, update (is_open) on public.menu_waiter_calls to authenticated;

alter table public.menu_categories enable row level security;
create policy menu_categories_select on public.menu_categories for select to authenticated
  using (public.is_org_member(organization_id, array['owner']::public.member_role[]) and public.has_module(organization_id, 'menu'));
create policy menu_categories_insert on public.menu_categories for insert to authenticated
  with check (public.is_org_member(organization_id, array['owner']::public.member_role[]) and public.has_module(organization_id, 'menu'));
create policy menu_categories_update on public.menu_categories for update to authenticated
  using (public.is_org_member(organization_id, array['owner']::public.member_role[]) and public.has_module(organization_id, 'menu'))
  with check (public.is_org_member(organization_id, array['owner']::public.member_role[]) and public.has_module(organization_id, 'menu'));
create policy menu_categories_delete on public.menu_categories for delete to authenticated
  using (public.is_org_member(organization_id, array['owner']::public.member_role[]) and public.has_module(organization_id, 'menu'));

alter table public.menu_items enable row level security;
create policy menu_items_select on public.menu_items for select to authenticated
  using (public.is_org_member(organization_id, array['owner']::public.member_role[]) and public.has_module(organization_id, 'menu'));
create policy menu_items_insert on public.menu_items for insert to authenticated
  with check (public.is_org_member(organization_id, array['owner']::public.member_role[]) and public.has_module(organization_id, 'menu'));
create policy menu_items_update on public.menu_items for update to authenticated
  using (public.is_org_member(organization_id, array['owner']::public.member_role[]) and public.has_module(organization_id, 'menu'))
  with check (public.is_org_member(organization_id, array['owner']::public.member_role[]) and public.has_module(organization_id, 'menu'));
create policy menu_items_delete on public.menu_items for delete to authenticated
  using (public.is_org_member(organization_id, array['owner']::public.member_role[]) and public.has_module(organization_id, 'menu'));

alter table public.menu_waiter_calls enable row level security;
create policy menu_waiter_calls_select on public.menu_waiter_calls for select to authenticated
  using (public.is_org_member(organization_id, array['owner']::public.member_role[]) and public.has_module(organization_id, 'menu'));
create policy menu_waiter_calls_update on public.menu_waiter_calls for update to authenticated
  using (public.is_org_member(organization_id, array['owner']::public.member_role[]) and public.has_module(organization_id, 'menu'))
  with check (public.is_org_member(organization_id, array['owner']::public.member_role[]) and public.has_module(organization_id, 'menu') and not is_open);

-- Только внутренний вызов: наружу не отдаём строку ядра с токеном и id организации.
create function public.menu_table_qr(p_token text) returns public.qr_codes
language plpgsql stable security definer set search_path = '' as $$
declare q public.qr_codes;
begin
  if public.resolve_qr(p_token) <> '{"module":"menu","purpose":"table"}'::jsonb then
    raise exception 'qr_not_found' using errcode = 'P0002';
  end if;
  select * into q from public.qr_codes where token = p_token and point_id is not null;
  if not found then raise exception 'qr_not_found' using errcode = 'P0002'; end if;
  return q;
end $$;
revoke execute on function public.menu_table_qr(text) from public, anon, authenticated;

create function public.menu_open_menu(p_token text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare q public.qr_codes := public.menu_table_qr(p_token);
begin
  return jsonb_build_object(
    'point', (select name from public.points where id = q.point_id),
    'table', q.label,
    'categories', coalesce((
      select jsonb_agg(jsonb_build_object('name', c.name, 'items', dishes.items) order by c.name, c.id)
      from public.menu_categories c
      cross join lateral (
        select jsonb_agg(jsonb_build_object('name', i.name, 'price', i.price) order by i.name, i.id) as items
        from public.menu_items i where i.category_id = c.id and i.organization_id = q.organization_id and i.is_available
      ) dishes
      where c.organization_id = q.organization_id and dishes.items is not null
    ), '[]'::jsonb)
  );
end $$;

create function public.menu_call_waiter(p_token text) returns void
language plpgsql security definer set search_path = '' as $$
declare q public.qr_codes := public.menu_table_qr(p_token);
begin
  -- Один вызов на стол, даже если кнопку одновременно нажали разные гости.
  perform pg_advisory_xact_lock(hashtextextended(q.id::text, 0));
  if exists (select from public.menu_waiter_calls where qr_code_id = q.id and is_open) then return; end if;
  if exists (select from public.menu_waiter_calls where qr_code_id = q.id and created_at > now() - interval '1 minute') then
    raise exception 'call_too_soon';
  end if;
  insert into public.menu_waiter_calls (organization_id, qr_code_id, point_id, point_name, table_label)
  select q.organization_id, q.id, p.id, p.name, q.label from public.points p where p.id = q.point_id;
end $$;

revoke execute on function public.menu_open_menu(text), public.menu_call_waiter(text) from public, anon;
grant execute on function public.menu_open_menu(text), public.menu_call_waiter(text) to anon, authenticated;
alter publication supabase_realtime add table public.menu_waiter_calls;
commit;
