import { notFound } from "next/navigation";
import type { ReactNode } from "react";

import { moduleApi, moduleQueryKeys } from "@/entities/module";
import { organizationApi, organizationQueryKeys } from "@/entities/organization";
import { moduleRegistry } from "@/modules";
import { createServerSupabase } from "@/shared/api/supabase/server";
import { isModuleKey } from "@/shared/config/module-keys";
import { getServerQueryClient } from "@/shared/lib/query-client";
import ModuleTabs from "@/widgets/ModuleTabs";

import { buildModuleTabs } from "../module-texts";

type Props = { children: ReactNode; params: Promise<{ orgSlug: string; module: string }> };

// Шапка модуля с вкладками. Закрытому или не готовому модулю вкладки не нужны:
// страница покажет ModuleLocked.
const ModuleLayout = async ({ children, params }: Props) => {
  const { orgSlug, module } = await params;
  if (!isModuleKey(module)) notFound();

  // Тот же QueryClient, что в layout организации (cache() на запрос): без новых запросов.
  const client = await createServerSupabase();
  const queryClient = getServerQueryClient();
  const organization = await queryClient.fetchQuery({
    queryKey: organizationQueryKeys.bySlug(orgSlug),
    queryFn: () => organizationApi.getBySlug(client, orgSlug),
  });
  if (!organization) notFound();
  const modules = await queryClient.fetchQuery({
    queryKey: moduleQueryKeys.forOrganization(organization.id),
    queryFn: () => moduleApi.listForOrganization(client, organization.id),
  });

  const isOpen = modules.find((item) => item.key === module)?.isActive && moduleRegistry[module];
  if (!isOpen) return children;

  return (
    <>
      <ModuleTabs slug={orgSlug} module={module} tabs={await buildModuleTabs(module)} />
      {children}
    </>
  );
};

export default ModuleLayout;
