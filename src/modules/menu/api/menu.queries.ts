"use client";
import { useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { getSupabase } from "@/shared/api/supabase";
import { queryCacheConfig } from "@/shared/config/query-cache";
import { menuApi, type EditorAction } from "./menu";
import type { ImportRow } from "../model/import-menu";
import { menuKeys } from "./menu.keys";

export const useCatalog = (org: string) =>
  useQuery({
    queryKey: menuKeys.catalog(org),
    queryFn: () => menuApi.catalog(getSupabase(), org),
    ...queryCacheConfig.dashboard,
  });

const useRefreshCatalog = (org: string) => {
  const cache = useQueryClient();
  return () =>
    Promise.all([
      cache.invalidateQueries({ queryKey: menuKeys.catalog(org) }),
      cache.invalidateQueries({ queryKey: menuKeys.public() }),
    ]);
};
export const useEdit = (org: string) => {
  const onSuccess = useRefreshCatalog(org);
  return useMutation({
    mutationFn: (action: EditorAction) => menuApi.edit(getSupabase(), org, action),
    onSuccess,
  });
};
export const useMenuImport = (org: string) => {
  const onSuccess = useRefreshCatalog(org);
  return useMutation({
    mutationFn: (rows: ImportRow[]) => menuApi.importItems(getSupabase(), org, rows),
    onSuccess,
  });
};
export const useCalls = (org: string) => {
  const cache = useQueryClient();
  useEffect(() => {
    const client = getSupabase();
    const refresh = () => {
      void cache.invalidateQueries({ queryKey: menuKeys.calls(org) });
    };
    const channel = client
      .channel(`menu:calls:${org}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "menu_waiter_calls",
          filter: `organization_id=eq.${org}`,
        },
        refresh,
      )
      .subscribe((status) => {
        if (status === "SUBSCRIBED") refresh();
      });
    return () => {
      void client.removeChannel(channel);
    };
  }, [org, cache]);
  return useQuery({
    queryKey: menuKeys.calls(org),
    queryFn: () => menuApi.calls(getSupabase(), org),
    refetchInterval: 30_000,
    ...queryCacheConfig.live,
  });
};
export const useClose = (org: string) => {
  const cache = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => menuApi.close(getSupabase(), org, id),
    onSuccess: () => cache.invalidateQueries({ queryKey: menuKeys.calls(org) }),
  });
};
export const usePublicMenu = (token: string) =>
  useQuery({
    queryKey: menuKeys.public(token),
    queryFn: () => menuApi.open(getSupabase(), token),
    refetchOnWindowFocus: true,
    ...queryCacheConfig.live,
  });
export const useCallWaiter = (token: string) =>
  useMutation({ mutationFn: () => menuApi.call(getSupabase(), token) });
