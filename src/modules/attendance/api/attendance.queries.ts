"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { getSupabase } from "@/shared/api/supabase/client";
import { queryCacheConfig } from "@/shared/config/query-cache";

import type { AttendanceSettings } from "../model/types";
import { attendanceApi } from "./attendance";
import { attendanceQueryKeys } from "./attendance.keys";

// Журнал живой: пока страница открыта, обновляется раз в минуту.
export const useAttendanceJournalQuery = (organizationId: string, day: string | null) =>
  useQuery({
    queryKey: attendanceQueryKeys.journal(organizationId, day),
    queryFn: () => attendanceApi.journal(getSupabase(), organizationId, day),
    placeholderData: keepPreviousData,
    refetchInterval: 60_000,
    ...queryCacheConfig.live,
  });

// Ссылки на фото живут дольше кэша справочников (см. SELFIE_URL_TTL), поэтому не истекают на экране.
export const useSelfieUrlsQuery = (paths: string[]) =>
  useQuery({
    queryKey: attendanceQueryKeys.selfies(paths),
    queryFn: () => attendanceApi.selfieUrls(getSupabase(), paths),
    enabled: paths.length > 0,
    ...queryCacheConfig.staticData,
  });

export const useAttendanceSettingsQuery = (organizationId: string) =>
  useQuery({
    queryKey: attendanceQueryKeys.settings(organizationId),
    queryFn: () => attendanceApi.settings(getSupabase(), organizationId),
    ...queryCacheConfig.dashboard,
  });

export const useSaveAttendanceSettingsMutation = (organizationId: string) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (settings: AttendanceSettings) =>
      attendanceApi.saveSettings(getSupabase(), organizationId, settings),
    // Время автозакрытия меняет журнал: сбрасываем и его.
    onSuccess: () => queryClient.invalidateQueries({ queryKey: attendanceQueryKeys.root }),
  });
};
