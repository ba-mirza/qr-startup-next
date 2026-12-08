import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { notFound } from "next/navigation";

import { billingApi, billingQueryKeys } from "@/entities/billing";
import { organizationApi, organizationQueryKeys } from "@/entities/organization";
import { createServerSupabase } from "@/shared/api/supabase/server";
import { PaymentReturn } from "@/shared/config/billing";
import { getBillingConfig } from "@/shared/config/billing-env";
import { getServerQueryClient } from "@/shared/lib/query-client";
import BillingBoard from "@/widgets/BillingBoard";

type Props = {
  params: Promise<{ orgSlug: string }>;
  searchParams: Promise<{ payment?: string }>;
};

const toPaymentReturn = (value: string | undefined): PaymentReturn | null =>
  value === PaymentReturn.Success || value === PaymentReturn.Failed ? value : null;

const BillingPage = async ({ params, searchParams }: Props) => {
  const [{ orgSlug }, { payment }] = await Promise.all([params, searchParams]);
  const client = await createServerSupabase();
  const queryClient = getServerQueryClient();

  const organization = await queryClient.fetchQuery({
    queryKey: organizationQueryKeys.bySlug(orgSlug),
    queryFn: () => organizationApi.getBySlug(client, orgSlug),
  });
  if (!organization) notFound();

  await Promise.all([
    queryClient.prefetchQuery({
      queryKey: billingQueryKeys.plans(),
      queryFn: () => billingApi.plans(client),
    }),
    queryClient.prefetchQuery({
      queryKey: billingQueryKeys.subscriptions(organization.id),
      queryFn: () => billingApi.subscriptions(client, organization.id),
    }),
  ]);

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <BillingBoard
        slug={orgSlug}
        payment={toPaymentReturn(payment)}
        enabled={getBillingConfig() !== null}
      />
    </HydrationBoundary>
  );
};

export default BillingPage;
