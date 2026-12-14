import { HOME_SEGMENT } from "@/shared/lib/module-contract";
import type { ValueOf } from "@/shared/lib/types";

// Разделы модуля в кабинете: /dashboard/[orgSlug]/feedback/<segment>.
export const FeedbackSegment = {
  Home: HOME_SEGMENT,
  Responses: "responses",
  Questions: "questions",
} as const;

export type FeedbackSegment = ValueOf<typeof FeedbackSegment>;

// Виды QR модуля (qr_codes.purpose).
export const FeedbackQrPurpose = {
  Review: "review",
} as const;

export type FeedbackQrPurpose = ValueOf<typeof FeedbackQrPurpose>;

// Тип вопроса (feedback_questions.kind).
export const QuestionKind = {
  Rating: "rating",
  Choice: "choice",
  Text: "text",
} as const;

export type QuestionKind = ValueOf<typeof QuestionKind>;

// Разрез сравнения в статистике (p_group в feedback_stats).
export const StatsGroup = {
  Point: "point",
  Qr: "qr",
  Day: "day",
} as const;

export type StatsGroup = ValueOf<typeof StatsGroup>;

// Период статистики: последние N дней, включая сегодня; All — за всё время.
export const StatsPeriod = {
  Week: "7",
  Month: "30",
  Quarter: "90",
  All: "all",
} as const;

export type StatsPeriod = ValueOf<typeof StatsPeriod>;

// Ограничения — те же, что в миграции.
export const FEEDBACK_LIMITS = {
  questions: 10,
  titleMax: 200,
  optionsMin: 2,
  optionsMax: 10,
  optionMax: 100,
  commentMax: 1000,
} as const;
