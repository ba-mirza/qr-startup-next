"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { getSupabase } from "@/shared/api/supabase/client";
import { queryCacheConfig } from "@/shared/config/query-cache";

import type { QrIssueInput } from "../model/types";
import { qrApi } from "./qr";
import { qrQueryKeys } from "./qr.keys";

export const useOrganizationQrCodesQuery = (organizationId: string) =>
  useQuery({
    queryKey: qrQueryKeys.forOrganization(organizationId),
    queryFn: () => qrApi.listForOrganization(getSupabase(), organizationId),
    enabled: Boolean(organizationId),
    ...queryCacheConfig.dashboard,
  });

const useInvalidateQrCodes = (organizationId: string) => {
  const queryClient = useQueryClient();
  return () =>
    queryClient.invalidateQueries({ queryKey: qrQueryKeys.forOrganization(organizationId) });
};

export const useIssueQrMutation = (organizationId: string) => {
  const invalidate = useInvalidateQrCodes(organizationId);
  return useMutation({
    mutationFn: (input: QrIssueInput) => qrApi.issue(getSupabase(), organizationId, input),
    onSuccess: invalidate,
  });
};

export const useReissueQrMutation = (organizationId: string) => {
  const invalidate = useInvalidateQrCodes(organizationId);
  return useMutation({
    mutationFn: (id: string) => qrApi.reissue(getSupabase(), id),
    onSuccess: invalidate,
  });
};

export const useSetQrActiveMutation = (organizationId: string) => {
  const invalidate = useInvalidateQrCodes(organizationId);
  return useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      qrApi.setActive(getSupabase(), id, isActive),
    onSuccess: invalidate,
  });
};
