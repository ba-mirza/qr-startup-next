"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { getSupabase } from "@/shared/api/supabase/client";
import { queryCacheConfig } from "@/shared/config/query-cache";

import { billingApi } from "./billing";
import { billingQueryKeys } from "./billing.keys";

export const useBillingPlansQuery = () =>
  useQuery({
    queryKey: billingQueryKeys.plans(),
    queryFn: () => billingApi.plans(getSupabase()),
    ...queryCacheConfig.staticData,
  });

export const useSubscriptionsQuery = (organizationId: string) =>
  useQuery({
    queryKey: billingQueryKeys.subscriptions(organizationId),
    queryFn: () => billingApi.subscriptions(getSupabase(), organizationId),
    enabled: Boolean(organizationId),
    ...queryCacheConfig.dashboard,
  });

export const useInvoicesQuery = (organizationId: string) =>
  useQuery({
    queryKey: billingQueryKeys.invoices(organizationId),
    queryFn: () => billingApi.invoices(getSupabase(), organizationId),
    enabled: Boolean(organizationId),
    ...queryCacheConfig.dashboard,
  });

export const useSetAutoRenewMutation = (organizationId: string) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ subscriptionId, autoRenew }: { subscriptionId: string; autoRenew: boolean }) =>
      billingApi.setAutoRenew(getSupabase(), subscriptionId, autoRenew),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: billingQueryKeys.subscriptions(organizationId) }),
  });
};
