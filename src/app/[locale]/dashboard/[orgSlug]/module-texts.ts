import "server-only";

import { getMessages } from "next-intl/server";

import type { QrPurposeOption } from "@/entities/qr";
import { moduleRegistry } from "@/modules";
import type { ModuleKey } from "@/shared/config/site";
import type { ModuleTab } from "@/widgets/ModuleTabs";

// Ядро не знает модулей: что модуль показывает в меню и какие QR выпускает, src/app берёт
// из реестра, а подписи — из messages/<locale>/<module>.json.
type ModuleTexts = { nav?: Record<string, string>; qr?: Record<string, string> };

const getModuleTexts = async (): Promise<Partial<Record<ModuleKey, ModuleTexts>>> => getMessages();

// Вкладки модуля в кабинете: сегменты из ModuleDefinition.nav, подписи — nav.<segment>.
export const buildModuleTabs = async (module: ModuleKey): Promise<ModuleTab[]> => {
  const definition = moduleRegistry[module];
  if (!definition) return [];
  const labels = (await getModuleTexts())[module]?.nav ?? {};
  return definition.nav.map((segment) => ({ segment, label: labels[segment] ?? segment }));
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
