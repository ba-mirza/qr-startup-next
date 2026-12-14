import type { QuestionKind, StatsGroup, StatsPeriod } from "./keys";

export type FeedbackOption = { id: string; label: string; isActive: boolean };

export type FeedbackQuestion = {
  id: string;
  kind: QuestionKind;
  title: string;
  isRequired: boolean;
  isActive: boolean;
  options: FeedbackOption[];
};

export type FeedbackStatsFilter = {
  period: StatsPeriod;
  pointId: string | null;
  qrCodeId: string | null;
  group: StatsGroup;
};

export type FeedbackStatsQuestion = {
  id: string;
  kind: QuestionKind;
  title: string;
  isActive: boolean;
  answered: number;
  average: number | null;
  ratings: { value: number; count: number }[];
  options: { id: string; label: string; isActive: boolean; count: number }[];
};

export type FeedbackStatsRow = {
  key: string;
  title: string | null;
  subtitle: string | null;
  responses: number;
  metrics: Record<string, { value: number | null; answered: number }>;
};

export type FeedbackStats = {
  // Разрез, по которому посчитаны rows: пока грузится новый, на экране ещё старые строки.
  group: StatsGroup;
  timezone: string;
  responses: number;
  questions: FeedbackStatsQuestion[];
  rows: FeedbackStatsRow[];
};

export type FeedbackResponsesFilter = {
  pointId: string | null;
  qrCodeId: string | null;
  unresolvedOnly: boolean;
};

export type FeedbackAnswer = {
  questionId: string;
  optionId: string | null;
  rating: number | null;
  comment: string | null;
};

export type FeedbackResponse = {
  id: string;
  createdAt: string;
  isResolved: boolean;
  pointName: string;
  qrLabel: string | null;
  answers: FeedbackAnswer[];
};

export type FeedbackSurvey = {
  organization: string;
  point: string;
  label: string | null;
  questions: {
    id: string;
    kind: QuestionKind;
    title: string;
    required: boolean;
    options: { id: string; label: string }[];
  }[];
};

export type FeedbackSurveyQuestion = FeedbackSurvey["questions"][number];
