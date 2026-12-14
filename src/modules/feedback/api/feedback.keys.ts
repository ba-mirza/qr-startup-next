import type { FeedbackResponsesFilter, FeedbackStatsFilter } from "../model/types";

export const feedbackKeys = {
  all: (org: string) => ["feedback", org] as const,
  questions: (org: string) => ["feedback", org, "questions"] as const,
  stats: (org: string, filter?: FeedbackStatsFilter) =>
    filter ? (["feedback", org, "stats", filter] as const) : (["feedback", org, "stats"] as const),
  responses: (org: string, filter?: FeedbackResponsesFilter) =>
    filter
      ? (["feedback", org, "responses", filter] as const)
      : (["feedback", org, "responses"] as const),
  survey: (token?: string) =>
    token ? (["feedback", "survey", token] as const) : (["feedback", "survey"] as const),
};
