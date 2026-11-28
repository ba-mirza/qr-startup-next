import "server-only";

import { getMessages } from "next-intl/server";

import type { QrPurposeOption } from "@/entities/qr";
import { moduleRegistry } from "@/modules";
import type { ModuleKey } from "@/shared/config/site";
import type { ModuleNav } from "@/widgets/DashboardShell";

// Ядро не знает модулей: что модуль показывает в меню и какие QR выпускает, src/app берёт
// из реестра, а подписи — из messages/<locale>/<module>.json.
type ModuleTexts = { nav?: Record<string, string>; qr?: Record<string, string> };

const getModuleTexts = async (): Promise<Partial<Record<ModuleKey, ModuleTexts>>> => getMessages();

export const buildModuleNav = async (): Promise<ModuleNav> => {
  const texts = await getModuleTexts();
  const nav: ModuleNav = {};
  for (const definition of Object.values(moduleRegistry)) {
    const labels = texts[definition.key]?.nav ?? {};
    nav[definition.key] = definition.nav.map((segment) => ({
      segment,
      label: labels[segment] ?? segment,
    }));
  }
  return nav;
};

export const buildQrPurposes = async (): Promise<QrPurposeOption[]> => {
  const texts = await getModuleTexts();
  return Object.values(moduleRegistry).flatMap((definition) =>
    definition.qrPurposes.map(({ purpose, perPoint }) => ({
      module: definition.key,
      purpose,
      perPoint,
      label: texts[definition.key]?.qr?.[purpose] ?? purpose,
    })),
  );
};
