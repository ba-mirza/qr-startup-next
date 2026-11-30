"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { getSupabase } from "@/shared/api/supabase/client";
import { queryCacheConfig } from "@/shared/config/query-cache";
import type { ModuleKey } from "@/shared/config/site";

import type { StaffAccount, StaffCreateInput } from "../model/types";
import { staffApi } from "./staff";
import { staffQueryKeys } from "./staff.keys";

export const useStaffAccountsQuery = (organizationId: string, module: ModuleKey) =>
  useQuery({
    queryKey: staffQueryKeys.forModule(organizationId, module),
    queryFn: () => staffApi.listForModule(getSupabase(), organizationId, module),
    enabled: Boolean(organizationId),
    ...queryCacheConfig.dashboard,
  });

const useInvalidateStaff = (organizationId: string, module: ModuleKey) => {
  const queryClient = useQueryClient();
  return () =>
    queryClient.invalidateQueries({ queryKey: staffQueryKeys.forModule(organizationId, module) });
};

export const useCreateStaffMutation = (organizationId: string, module: ModuleKey) => {
  const invalidate = useInvalidateStaff(organizationId, module);
  return useMutation({
    mutationFn: (input: Omit<StaffCreateInput, "organizationId" | "module">) =>
      staffApi.create(getSupabase(), { ...input, organizationId, module }),
    onSuccess: invalidate,
  });
};

export const useResetStaffSecretMutation = (organizationId: string, module: ModuleKey) => {
  const invalidate = useInvalidateStaff(organizationId, module);
  return useMutation({
    mutationFn: (account: StaffAccount) => staffApi.resetSecret(getSupabase(), account),
    onSuccess: invalidate,
  });
};

export const useUnlockStaffMutation = (organizationId: string, module: ModuleKey) => {
  const invalidate = useInvalidateStaff(organizationId, module);
  return useMutation({
    mutationFn: (id: string) => staffApi.unlock(getSupabase(), id),
    onSuccess: invalidate,
  });
};

export const useSetStaffActiveMutation = (organizationId: string, module: ModuleKey) => {
  const invalidate = useInvalidateStaff(organizationId, module);
  return useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      staffApi.setActive(getSupabase(), id, isActive),
    onSuccess: invalidate,
  });
};

export const useStaffSignInMutation = () =>
  useMutation({
    mutationFn: (input: { organizationSlug: string; login: string; secret: string }) =>
      staffApi.signIn(getSupabase(), input),
  });

export const useStaffSignOutMutation = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => staffApi.signOut(getSupabase()),
    onSuccess: () => queryClient.clear(),
  });
};
