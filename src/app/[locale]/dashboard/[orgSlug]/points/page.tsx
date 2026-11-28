import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { notFound } from "next/navigation";

import { organizationApi, organizationQueryKeys } from "@/entities/organization";
import { pointApi, pointQueryKeys } from "@/entities/point";
import { qrApi, qrQueryKeys } from "@/entities/qr";
import { createServerSupabase } from "@/shared/api/supabase/server";
import { getServerQueryClient } from "@/shared/lib/query-client";
import PointsBoard from "@/widgets/PointsBoard";

import { buildQrPurposes } from "../module-texts";

type Props = { params: Promise<{ orgSlug: string }> };

const PointsPage = async ({ params }: Props) => {
  const { orgSlug } = await params;
  const client = await createServerSupabase();
  const queryClient = getServerQueryClient();

  const organization = await queryClient.fetchQuery({
    queryKey: organizationQueryKeys.bySlug(orgSlug),
    queryFn: () => organizationApi.getBySlug(client, orgSlug),
  });
  if (!organization) notFound();

  await Promise.all([
    queryClient.prefetchQuery({
      queryKey: pointQueryKeys.forOrganization(organization.id),
      queryFn: () => pointApi.listForOrganization(client, organization.id),
    }),
    queryClient.prefetchQuery({
      queryKey: qrQueryKeys.forOrganization(organization.id),
      queryFn: () => qrApi.listForOrganization(client, organization.id),
    }),
  ]);

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <PointsBoard slug={orgSlug} qrPurposes={await buildQrPurposes()} />
    </HydrationBoundary>
  );
};

export default PointsPage;
