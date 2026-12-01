import type { ComponentType } from "react";

import type { QrPerPoint } from "@/shared/config/qr";
import type { ModuleKey } from "@/shared/config/site";
import type { StaffSecretKind } from "@/shared/config/staff";

// Контракт между ядром и модулем. Модуль описывает себя объектом ModuleDefinition в
// src/modules/<module>/index.ts, ядро (src/app) подключает его через реестр src/modules.

export type ModuleOrganization = { id: string; slug: string; name: string };

// Страница модуля в кабинете: /dashboard/[orgSlug]/[module]/[segment]/...rest.
// Модуль уже проверен как подключённый; права на данные всё равно проверяет RLS.
export type ModulePageProps = { organization: ModuleOrganization; rest: string[] };

// Публичная страница по QR: /q/[token]. QR проверен resolve_qr(): активен, не истёк,
// модуль подключён. Данные модуль получает своей RPC по тому же token.
export type ModulePublicPageProps = { token: string; purpose: string };

// Экран персонала после входа: /s/[orgSlug]/[module]. Вход уже проверен (staff_me):
// доступ активен, модуль подключён. Данные — RPC модуля через current_staff_id().
export type ModuleStaffPageProps = {
  staff: {
    id: string;
    name: string;
    organization: { id: string; slug: string; name: string };
    point: { id: string; name: string } | null;
  };
};

// Персонал модуля: владелец создаёт доступы в кабинете, человек входит на /s/[orgSlug].
export type ModuleStaffDefinition = {
  // Сотрудник — пароль, касса — PIN (короче, удобно перевыпускать при смене кассира).
  secret: StaffSecretKind;
  // Доступ привязан к точке (касса) или работает на любой (сотрудник).
  needsPoint: boolean;
  page: ComponentType<ModuleStaffPageProps>;
};

export type QrPurposeDefinition<Purpose extends string = string> = {
  purpose: Purpose;
  perPoint: QrPerPoint;
};

// Главная модуля: /dashboard/[orgSlug]/[module] без сегмента. Есть у каждого модуля.
export const HOME_SEGMENT = "home";
export type HomeSegment = typeof HOME_SEGMENT;

// Segment и Purpose — ключи из справочников модуля (as const), а не произвольные строки:
// опечатка в nav, pages или qrPurposes — ошибка компиляции.
export type ModuleDefinition<Segment extends string = string, Purpose extends string = string> = {
  key: ModuleKey;
  // Разделы модуля — вкладки в шапке модуля в кабинете. Подпись вкладки берётся из
  // messages/<locale>/<module>.json → nav.<segment>.
  nav: readonly (HomeSegment | Segment)[];
  // Страница на каждый раздел, главная обязательна.
  pages: Record<HomeSegment | Segment, ComponentType<ModulePageProps>>;
  // Виды QR модуля (qr_codes.purpose), которые владелец выпускает на экране «Точки».
  // Подпись — из messages/<locale>/<module>.json → qr.<purpose>.
  qrPurposes: readonly QrPurposeDefinition<Purpose>[];
  // Персонал модуля, если модуль с ним работает.
  staff?: ModuleStaffDefinition;
  // Гостевая страница по QR, если модуль работает с анонимами.
  publicPage?: ComponentType<ModulePublicPageProps>;
};
