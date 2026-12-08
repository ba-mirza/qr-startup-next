import { useTranslations } from "next-intl";

import type { Plan } from "../model/types";

// Название тарифа — названия его модулей: «Посещаемость», «Посещаемость + Меню».
export const usePlanTitle = () => {
  const t = useTranslations("landing.modules");
  return (plan: Pick<Plan, "modules">) =>
    plan.modules.map((module) => t(`${module}.title`)).join(" + ");
};
