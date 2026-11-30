import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { setRequestLocale } from "next-intl/server";

import { staffApi } from "@/entities/staff";
import { redirect } from "@/i18n/navigation";
import { toLocale } from "@/i18n/locale";
import { moduleRegistry } from "@/modules";
import { createServerSupabase } from "@/shared/api/supabase/server";
import { isModuleKey } from "@/shared/config/module-keys";
import StaffShell from "@/widgets/StaffShell";

type Props = { params: Promise<{ locale: string; orgSlug: string; module: string }> };

export const metadata: Metadata = { robots: { index: false, follow: false } };

// Экран персонала модуля. staff_me() уже проверил: доступ активен, модуль подключён.
const StaffModulePage = async ({ params }: Props) => {
  const { locale: rawLocale, orgSlug, module } = await params;
  const locale = toLocale(rawLocale);
  setRequestLocale(locale);
  if (!isModuleKey(module)) notFound();

  const me = await staffApi.me(await createServerSupabase());
  if (!me || me.organization.slug !== orgSlug || me.module !== module) {
    redirect({ href: `/s/${orgSlug}`, locale });
    return null;
  }

  const StaffPage = moduleRegistry[module]?.staff?.page;
  if (!StaffPage) notFound();

  return (
    <StaffShell staff={me}>
      <StaffPage
        staff={{ id: me.id, name: me.name, organization: me.organization, point: me.point }}
      />
    </StaffShell>
  );
};

export default StaffModulePage;
