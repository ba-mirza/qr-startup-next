import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { notFound } from "next/navigation";
import { setRequestLocale } from "next-intl/server";
import type { ReactNode } from "react";

import { moduleApi, moduleQueryKeys } from "@/entities/module";
import { organizationApi, organizationQueryKeys } from "@/entities/organization";
import { toLocale } from "@/i18n/locale";
import { createServerSupabase } from "@/shared/api/supabase/server";
import { getServerQueryClient } from "@/shared/lib/query-client";
import DashboardShell from "@/widgets/DashboardShell";

import { buildModuleNav } from "./module-texts";

type Props = { children: ReactNode; params: Promise<{ locale: string; orgSlug: string }> };

const OrganizationLayout = async ({ children, params }: Props) => {
  const { locale, orgSlug } = await params;
  setRequestLocale(toLocale(locale));

  const client = await createServerSupabase();
  const queryClient = getServerQueryClient();

  // RLS отдаёт организацию только её участникам: чужой slug → 404.
  const organization = await queryClient.fetchQuery({
    queryKey: organizationQueryKeys.bySlug(orgSlug),
    queryFn: () => organizationApi.getBySlug(client, orgSlug),
  });
  if (!organization) notFound();

  // Email берём из JWT (getClaims проверяет его локально): лишний запрос в Supabase Auth
  // на каждый рендер кабинета не нужен.
  const [claims] = await Promise.all([
    client.auth.getClaims(),
    queryClient.prefetchQuery({
      queryKey: moduleQueryKeys.forOrganization(organization.id),
      queryFn: () => moduleApi.listForOrganization(client, organization.id),
    }),
  ]);
  const email = claims.data?.claims.email ?? null;

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <DashboardShell slug={orgSlug} email={email} moduleNav={await buildModuleNav()}>
        {children}
      </DashboardShell>
    </HydrationBoundary>
  );
};

export default OrganizationLayout;
