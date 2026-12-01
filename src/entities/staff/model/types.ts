import type { ModuleKey } from "@/shared/config/site";
import type { StaffSecretKind } from "@/shared/config/staff";

// Доступ персонала к модулю: сотрудник, кассир. Пароль или PIN генерирует система.
export type StaffAccount = {
  id: string;
  organizationId: string;
  module: ModuleKey;
  pointId: string | null;
  name: string;
  login: string;
  secretKind: StaffSecretKind;
  // null — без ограничения устройств (ограничение — функция подписки).
  deviceLimit: number | null;
  lockedUntil: string | null;
  isActive: boolean;
  createdAt: string;
};

export type StaffCreateInput = {
  organizationId: string;
  module: ModuleKey;
  name: string;
  login: string;
  secretKind: StaffSecretKind;
  pointId: string | null;
};

// Секрет открытым текстом приходит один раз: при создании или сбросе.
export type StaffCredentials = { id: string; login: string; secret: string };

// Кто вошёл в текущей сессии персонала.
export type StaffMe = {
  id: string;
  name: string;
  module: ModuleKey;
  organization: { id: string; slug: string; name: string };
  point: { id: string; name: string } | null;
};
