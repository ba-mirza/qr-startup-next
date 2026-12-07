import "server-only";
import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { createServerSupabase } from "@/shared/api/supabase/server";
import { getServerQueryClient } from "@/shared/lib/query-client";
import type { ModulePageProps, ModulePublicPageProps } from "@/shared/lib/module-contract";
import { menuApi } from "../api/menu";
import { menuKeys } from "../api/menu.keys";
import MenuHome from "./MenuHome";
import MenuCalls from "./MenuCalls";
import MenuPublic from "./MenuPublic";

export const MenuCatalogPage = async (props: ModulePageProps) => {
  const cache = getServerQueryClient();
  const org = props.organization.id;
  const client = await createServerSupabase();
  await cache.prefetchQuery({
    queryKey: menuKeys.catalog(org),
    queryFn: () => menuApi.catalog(client, org),
  });
  return (
    <HydrationBoundary state={dehydrate(cache)}>
      <MenuHome {...props} />
    </HydrationBoundary>
  );
};
export const MenuCallsPage = async (props: ModulePageProps) => {
  const cache = getServerQueryClient();
  const org = props.organization.id;
  const client = await createServerSupabase();
  await cache.prefetchQuery({
    queryKey: menuKeys.calls(org),
    queryFn: () => menuApi.calls(client, org),
  });
  return (
    <HydrationBoundary state={dehydrate(cache)}>
      <MenuCalls {...props} />
    </HydrationBoundary>
  );
};
export const MenuPublicPage = async (props: ModulePublicPageProps) => {
  const cache = getServerQueryClient();
  const client = await createServerSupabase();
  await cache.prefetchQuery({
    queryKey: menuKeys.public(props.token),
    queryFn: () => menuApi.open(client, props.token),
  });
  return (
    <HydrationBoundary state={dehydrate(cache)}>
      <MenuPublic key={props.token} {...props} />
    </HydrationBoundary>
  );
};
