"use client";

import {
  keepPreviousData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";

import { getSupabase } from "@/shared/api/supabase";
import { queryCacheConfig } from "@/shared/config/query-cache";

import type { QuestionValues } from "../model/question.schema";
import type { SurveyAnswerInput } from "../model/survey.schema";
import type { FeedbackResponsesFilter, FeedbackStatsFilter } from "../model/types";
import { feedbackApi } from "./feedback";
import { feedbackKeys } from "./feedback.keys";

export const useFeedbackQuestionsQuery = (org: string) =>
  useQuery({
    queryKey: feedbackKeys.questions(org),
    queryFn: () => feedbackApi.questions(getSupabase(), org),
    ...queryCacheConfig.dashboard,
  });

// Опрос поменялся: обновить вопросы, статистику, ленту и уже открытые гостевые страницы.
const useInvalidateSurvey = (org: string) => {
  const cache = useQueryClient();
  return () =>
    Promise.all([
      cache.invalidateQueries({ queryKey: feedbackKeys.all(org) }),
      cache.invalidateQueries({ queryKey: feedbackKeys.survey() }),
    ]);
};

export const useSaveQuestionsMutation = (org: string) => {
  const invalidate = useInvalidateSurvey(org);
  return useMutation({
    mutationFn: (questions: (QuestionValues & { id?: string })[]) =>
      feedbackApi.saveQuestions(getSupabase(), org, questions),
    onSuccess: invalidate,
  });
};

export const useReorderQuestionsMutation = (org: string) => {
  const invalidate = useInvalidateSurvey(org);
  return useMutation({
    mutationFn: (ids: string[]) => feedbackApi.reorderQuestions(getSupabase(), org, ids),
    onSuccess: invalidate,
  });
};

export const useSetQuestionActiveMutation = (org: string) => {
  const invalidate = useInvalidateSurvey(org);
  return useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      feedbackApi.setQuestionActive(getSupabase(), org, id, isActive),
    onSuccess: invalidate,
  });
};

export const useFeedbackStatsQuery = (org: string, filter: FeedbackStatsFilter) =>
  useQuery({
    queryKey: feedbackKeys.stats(org, filter),
    queryFn: () => feedbackApi.stats(getSupabase(), org, filter),
    placeholderData: keepPreviousData,
    ...queryCacheConfig.dashboard,
  });

export const useFeedbackResponsesQuery = (org: string, filter: FeedbackResponsesFilter) =>
  useInfiniteQuery({
    queryKey: feedbackKeys.responses(org, filter),
    queryFn: ({ pageParam }) => feedbackApi.responses(getSupabase(), org, filter, pageParam),
    initialPageParam: 0,
    getNextPageParam: (last) => last.nextPage,
    ...queryCacheConfig.dashboard,
  });

export const useSetResolvedMutation = (org: string) => {
  const cache = useQueryClient();
  return useMutation({
    mutationFn: ({ id, isResolved }: { id: string; isResolved: boolean }) =>
      feedbackApi.setResolved(getSupabase(), org, id, isResolved),
    onSuccess: () => cache.invalidateQueries({ queryKey: feedbackKeys.responses(org) }),
  });
};

export const useFeedbackSurveyQuery = (token: string) =>
  useQuery({
    queryKey: feedbackKeys.survey(token),
    queryFn: () => feedbackApi.open(getSupabase(), token),
    ...queryCacheConfig.live,
  });

export const useSubmitFeedbackMutation = (token: string) =>
  useMutation({
    mutationFn: ({ device, answers }: { device: string; answers: SurveyAnswerInput[] }) =>
      feedbackApi.submit(getSupabase(), token, device, answers),
  });
