"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { getSupabase } from "@/shared/api/supabase/client";
import { queryCacheConfig } from "@/shared/config/query-cache";

import type { PointInput } from "../model/types";
import { pointApi } from "./point";
import { pointQueryKeys } from "./point.keys";

export const useOrganizationPointsQuery = (organizationId: string) =>
  useQuery({
    queryKey: pointQueryKeys.forOrganization(organizationId),
    queryFn: () => pointApi.listForOrganization(getSupabase(), organizationId),
    enabled: Boolean(organizationId),
    ...queryCacheConfig.dashboard,
  });

const useInvalidatePoints = (organizationId: string) => {
  const queryClient = useQueryClient();
  return () =>
    queryClient.invalidateQueries({ queryKey: pointQueryKeys.forOrganization(organizationId) });
};

export const useCreatePointMutation = (organizationId: string) => {
  const invalidate = useInvalidatePoints(organizationId);
  return useMutation({
    mutationFn: (input: PointInput) => pointApi.create(getSupabase(), organizationId, input),
    onSuccess: invalidate,
  });
};

export const useUpdatePointMutation = (organizationId: string) => {
  const invalidate = useInvalidatePoints(organizationId);
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: PointInput }) =>
      pointApi.update(getSupabase(), id, input),
    onSuccess: invalidate,
  });
};

export const useSetPointActiveMutation = (organizationId: string) => {
  const invalidate = useInvalidatePoints(organizationId);
  return useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      pointApi.setActive(getSupabase(), id, isActive),
    onSuccess: invalidate,
  });
};
