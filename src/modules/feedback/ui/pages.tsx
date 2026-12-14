import "server-only";

import { dehydrate, HydrationBoundary } from "@tanstack/react-query";

import { createServerSupabase } from "@/shared/api/supabase/server";
import type { ModulePageProps, ModulePublicPageProps } from "@/shared/lib/module-contract";
import { getServerQueryClient } from "@/shared/lib/query-client";

import { feedbackApi } from "../api/feedback";
import { feedbackKeys } from "../api/feedback.keys";
import { DEFAULT_RESPONSES_FILTER, DEFAULT_STATS_FILTER } from "../model/filters";
import FeedbackPublic from "./FeedbackPublic";
import FeedbackQuestions from "./FeedbackQuestions";
import FeedbackResponses from "./FeedbackResponses";
import FeedbackStats from "./FeedbackStats";

// Серверные обёртки страниц: данные с теми же ключами, что у хуков, затем HydrationBoundary.

export const FeedbackStatsPage = async (props: ModulePageProps) => {
  const cache = getServerQueryClient();
  const client = await createServerSupabase();
  const org = props.organization.id;
  await cache.prefetchQuery({
    queryKey: feedbackKeys.stats(org, DEFAULT_STATS_FILTER),
    queryFn: () => feedbackApi.stats(client, org, DEFAULT_STATS_FILTER),
  });
  return (
    <HydrationBoundary state={dehydrate(cache)}>
      <FeedbackStats {...props} />
    </HydrationBoundary>
  );
};

export const FeedbackResponsesPage = async (props: ModulePageProps) => {
  const cache = getServerQueryClient();
  const client = await createServerSupabase();
  const org = props.organization.id;
  await Promise.all([
    cache.prefetchQuery({
      queryKey: feedbackKeys.questions(org),
      queryFn: () => feedbackApi.questions(client, org),
    }),
    cache.prefetchInfiniteQuery({
      queryKey: feedbackKeys.responses(org, DEFAULT_RESPONSES_FILTER),
      queryFn: ({ pageParam }) =>
        feedbackApi.responses(client, org, DEFAULT_RESPONSES_FILTER, pageParam),
      initialPageParam: 0,
    }),
  ]);
  return (
    <HydrationBoundary state={dehydrate(cache)}>
      <FeedbackResponses {...props} />
    </HydrationBoundary>
  );
};

export const FeedbackQuestionsPage = async (props: ModulePageProps) => {
  const cache = getServerQueryClient();
  const client = await createServerSupabase();
  const org = props.organization.id;
  await cache.prefetchQuery({
    queryKey: feedbackKeys.questions(org),
    queryFn: () => feedbackApi.questions(client, org),
  });
  return (
    <HydrationBoundary state={dehydrate(cache)}>
      <FeedbackQuestions {...props} />
    </HydrationBoundary>
  );
};

export const FeedbackPublicPage = async (props: ModulePublicPageProps) => {
  const cache = getServerQueryClient();
  const client = await createServerSupabase();
  await cache.prefetchQuery({
    queryKey: feedbackKeys.survey(props.token),
    queryFn: () => feedbackApi.open(client, props.token),
  });
  return (
    <HydrationBoundary state={dehydrate(cache)}>
      <FeedbackPublic key={props.token} {...props} />
    </HydrationBoundary>
  );
};
