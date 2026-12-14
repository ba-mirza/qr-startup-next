import { z } from "zod";

import { FEEDBACK_LIMITS, QuestionKind } from "./keys";
import type { FeedbackSurveyQuestion } from "./types";

// Ответ гостя на один вопрос: rating — 0, пока звёзды не выбраны.
export type SurveyAnswerValue = { rating: number; optionId: string; comment: string };
export type SurveyValues = { answers: Record<string, SurveyAnswerValue> };

export const emptySurveyAnswer: SurveyAnswerValue = { rating: 0, optionId: "", comment: "" };

const answerField = {
  [QuestionKind.Rating]: "rating",
  [QuestionKind.Choice]: "optionId",
  [QuestionKind.Text]: "comment",
} as const satisfies Record<FeedbackSurveyQuestion["kind"], keyof SurveyAnswerValue>;

const isAnswered = (kind: FeedbackSurveyQuestion["kind"], value: SurveyAnswerValue) =>
  kind === QuestionKind.Rating
    ? value.rating > 0
    : kind === QuestionKind.Choice
      ? value.optionId !== ""
      : value.comment.trim() !== "";

// Схема зависит от вопросов: обязательность и тип приходят из опроса владельца.
export const buildSurveySchema = (questions: FeedbackSurveyQuestion[]) =>
  z.object({
    answers: z
      .record(
        z.string(),
        z.object({
          rating: z.number().int().min(0).max(5),
          optionId: z.string(),
          comment: z.string().max(FEEDBACK_LIMITS.commentMax, "comment"),
        }),
      )
      .superRefine((answers, ctx) => {
        questions.forEach((question) => {
          const value = answers[question.id] ?? emptySurveyAnswer;
          if (question.required && !isAnswered(question.kind, value)) {
            // Ошибка на самом поле: React Hook Form снимает её, как только гость ответит.
            ctx.addIssue({
              code: "custom",
              path: [question.id, answerField[question.kind]],
              message: "required",
            });
          }
        });
        if (!questions.some((q) => isAnswered(q.kind, answers[q.id] ?? emptySurveyAnswer))) {
          ctx.addIssue({ code: "custom", path: [], message: "empty" });
        }
      }),
  });

export type SurveyAnswerInput =
  | { questionId: string; rating: number }
  | { questionId: string; optionId: string }
  | { questionId: string; comment: string };

// Ответы для feedback_submit: только заполненные.
export const toAnswerInputs = (
  questions: FeedbackSurveyQuestion[],
  values: SurveyValues,
): SurveyAnswerInput[] =>
  questions.flatMap((question): SurveyAnswerInput[] => {
    const value = values.answers[question.id] ?? emptySurveyAnswer;
    if (!isAnswered(question.kind, value)) return [];
    if (question.kind === QuestionKind.Rating) {
      return [{ questionId: question.id, rating: value.rating }];
    }
    if (question.kind === QuestionKind.Choice) {
      return [{ questionId: question.id, optionId: value.optionId }];
    }
    return [{ questionId: question.id, comment: value.comment.trim() }];
  });
