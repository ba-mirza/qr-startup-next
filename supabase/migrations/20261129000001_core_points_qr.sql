-- Точки и QR в кабинете:
-- 1. Подпись QR (label), чтобы различать QR одной точки: «Стол 5», «Вход».
-- 2. Владелец меняет у QR только is_active и label; token всегда генерирует база.
-- 3. QR модуля с истёкшей подпиской можно выключить: has_module проверяется только при выпуске.

alter table public.qr_codes
  add column label text check (label is null or char_length(label) between 1 and 60);

comment on column public.qr_codes.label is 'Подпись QR для владельца и на печати, например «Стол 5»';

revoke insert, update on public.qr_codes from authenticated;
grant insert (organization_id, point_id, module, purpose, label, expires_at)
  on public.qr_codes to authenticated;
grant update (is_active, label) on public.qr_codes to authenticated;

drop policy qr_codes_update on public.qr_codes;
create policy qr_codes_update on public.qr_codes
  for update to authenticated
  using (public.is_org_member(organization_id, array['owner']::public.member_role[]))
  with check (public.is_org_member(organization_id, array['owner']::public.member_role[]));
