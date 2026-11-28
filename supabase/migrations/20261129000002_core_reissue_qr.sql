-- Перевыпуск QR: старый выключается, новый с тем же назначением выпускается одной
-- транзакцией. Нужен для QR «один на точку» (отметка сотрудников), когда распечатку
-- потеряли или сфотографировали.
--
-- security invoker: права проверяет RLS вызывающего. Чужой QR не обновится (qr_not_found),
-- новый не выпустится без подключённого модуля (политика qr_codes_insert).

create function public.reissue_qr(p_qr_id uuid)
returns public.qr_codes
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_old public.qr_codes;
  v_new public.qr_codes;
begin
  update public.qr_codes
  set is_active = false
  where id = p_qr_id
  returning * into v_old;

  if not found then
    raise exception 'qr_not_found' using errcode = 'P0002';
  end if;

  insert into public.qr_codes (organization_id, point_id, module, purpose, label)
  values (v_old.organization_id, v_old.point_id, v_old.module, v_old.purpose, v_old.label)
  returning * into v_new;

  return v_new;
end;
$$;

revoke execute on function public.reissue_qr(uuid) from public, anon;
grant execute on function public.reissue_qr(uuid) to authenticated;
