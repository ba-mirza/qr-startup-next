import type { Supabase } from "@/shared/api/supabase";

import { QuestionKind, StatsPeriod } from "../model/keys";
import type { QuestionValues } from "../model/question.schema";
import type { SurveyAnswerInput } from "../model/survey.schema";
import type {
  FeedbackQuestion,
  FeedbackResponse,
  FeedbackResponsesFilter,
  FeedbackStats,
  FeedbackStatsFilter,
  FeedbackSurvey,
} from "../model/types";

export type FeedbackErrorKey =
  | "forbidden"
  | "moduleInactive"
  | "unavailable"
  | "invalidOptions"
  | "tooManyQuestions"
  | "questionNotFound"
  | "alreadySent"
  | "tooMany"
  | "requiredMissing"
  | "invalidInput"
  | "unknown";

export class FeedbackError extends Error {
  constructor(readonly key: FeedbackErrorKey) {
    super(key);
  }
}

// Коды исключений RPC (snake_case) → ключи feedback.errors.*.
const RPC_ERRORS: Record<string, FeedbackErrorKey> = {
  forbidden: "forbidden",
  module_inactive: "moduleInactive",
  qr_not_found: "unavailable",
  invalid_options: "invalidOptions",
  too_many_questions: "tooManyQuestions",
  question_not_found: "questionNotFound",
  already_sent: "alreadySent",
  too_many: "tooMany",
  required_missing: "requiredMissing",
  invalid_input: "invalidInput",
};

const check = (error: { code: string; message: string } | null) => {
  if (!error) return;
  const key = RPC_ERRORS[error.message];
  if (key) throw new FeedbackError(key);
  if (error.code === "42501" || error.code === "PGRST116") throw new FeedbackError("forbidden");
  throw new FeedbackError("unknown");
};

export const feedbackErrorKey = (error: Error | null): FeedbackErrorKey =>
  error instanceof FeedbackError ? error.key : "unknown";

const RESPONSES_PAGE = 20;

export const feedbackApi = {
  // Все вопросы с вариантами, включая выключенные: они нужны, чтобы подписать старые ответы.
  questions: async (client: Supabase, organizationId: string): Promise<FeedbackQuestion[]> => {
    const { data, error } = await client
      .from("feedback_questions")
      .select("id,kind,title,is_required,is_active,feedback_options(id,label,is_active,position)")
      .eq("organization_id", organizationId)
      .order("position")
      .order("created_at")
      .order("position", { referencedTable: "feedback_options" });
    check(error);
    return (data ?? []).map((row) => ({
      id: row.id,
      kind: row.kind,
      title: row.title,
      isRequired: row.is_required,
      isActive: row.is_active,
      options: row.feedback_options.map((option) => ({
        id: option.id,
        label: option.label,
        isActive: option.is_active,
      })),
    }));
  },

  saveQuestions: async (
    client: Supabase,
    organizationId: string,
    questions: (QuestionValues & { id?: string })[],
  ) =>
    check(
      (
        await client.rpc("feedback_save_questions", {
          p_organization_id: organizationId,
          p_questions: questions.map((question) => ({
            id: question.id,
            kind: question.kind,
            title: question.title.trim(),
            required: question.isRequired,
            options:
              question.kind === QuestionKind.Choice
                ? question.options.map((option) => ({ id: option.id, label: option.label.trim() }))
                : undefined,
          })),
        })
      ).error,
    ),

  reorderQuestions: async (client: Supabase, organizationId: string, ids: string[]) =>
    check(
      (
        await client.rpc("feedback_reorder_questions", {
          p_organization_id: organizationId,
          p_ids: ids,
        })
      ).error,
    ),

  // Выключенный вопрос пропадает из опроса, ответы на него остаются в статистике.
  setQuestionActive: async (
    client: Supabase,
    organizationId: string,
    id: string,
    isActive: boolean,
  ) =>
    check(
      (
        await client
          .from("feedback_questions")
          .update({ is_active: isActive })
          .eq("organization_id", organizationId)
          .eq("id", id)
          .select("id")
          .single()
      ).error,
    ),

  stats: async (
    client: Supabase,
    organizationId: string,
    filter: FeedbackStatsFilter,
  ): Promise<FeedbackStats> => {
    const { data, error } = await client.rpc("feedback_stats", {
      p_organization_id: organizationId,
      p_days: filter.period === StatsPeriod.All ? null : Number(filter.period),
      p_point_id: filter.pointId,
      p_qr_code_id: filter.qrCodeId,
      p_group: filter.group,
    });
    check(error);
    if (!data) throw new FeedbackError("unknown");
    return {
      group: filter.group,
      timezone: data.timezone,
      responses: data.responses,
      questions: data.questions.map((question) => ({
        id: question.id,
        kind: question.kind,
        title: question.title,
        isActive: question.is_active,
        answered: question.answered,
        average: question.average,
        ratings: question.ratings ?? [],
        options: (question.options ?? []).map((option) => ({
          id: option.id,
          label: option.label,
          isActive: option.is_active,
          count: option.count,
        })),
      })),
      rows: data.rows,
    };
  },

  // Лента ответов, новые сверху, страницами по RESPONSES_PAGE.
  responses: async (
    client: Supabase,
    organizationId: string,
    filter: FeedbackResponsesFilter,
    page: number,
  ): Promise<{ items: FeedbackResponse[]; nextPage: number | null }> => {
    let query = client
      .from("feedback_responses")
      .select(
        "id,created_at,is_resolved,points(name),qr_codes(label),feedback_answers(question_id,option_id,rating,comment)",
      )
      .eq("organization_id", organizationId)
      .order("created_at", { ascending: false })
      .range(page * RESPONSES_PAGE, page * RESPONSES_PAGE + RESPONSES_PAGE - 1);
    if (filter.pointId) query = query.eq("point_id", filter.pointId);
    if (filter.qrCodeId) query = query.eq("qr_code_id", filter.qrCodeId);
    if (filter.unresolvedOnly) query = query.eq("is_resolved", false);
    const { data, error } = await query;
    check(error);
    const items = (data ?? []).map((row) => ({
      id: row.id,
      createdAt: row.created_at,
      isResolved: row.is_resolved,
      pointName: row.points?.name ?? "",
      qrLabel: row.qr_codes?.label ?? null,
      answers: row.feedback_answers.map((answer) => ({
        questionId: answer.question_id,
        optionId: answer.option_id,
        rating: answer.rating,
        comment: answer.comment,
      })),
    }));
    return { items, nextPage: items.length === RESPONSES_PAGE ? page + 1 : null };
  },

  setResolved: async (client: Supabase, organizationId: string, id: string, isResolved: boolean) =>
    check(
      (
        await client
          .from("feedback_responses")
          .update({ is_resolved: isResolved })
          .eq("organization_id", organizationId)
          .eq("id", id)
          .select("id")
          .single()
      ).error,
    ),

  open: async (client: Supabase, token: string): Promise<FeedbackSurvey> => {
    const { data, error } = await client.rpc("feedback_open", { p_token: token });
    check(error);
    if (!data) throw new FeedbackError("unavailable");
    return data;
  },

  submit: async (client: Supabase, token: string, device: string, answers: SurveyAnswerInput[]) =>
    check(
      (
        await client.rpc("feedback_submit", {
          p_token: token,
          p_device: device,
          p_answers: answers.map((answer) => ({
            question_id: answer.questionId,
            option_id: "optionId" in answer ? answer.optionId : undefined,
            rating: "rating" in answer ? answer.rating : undefined,
            comment: "comment" in answer ? answer.comment : undefined,
          })),
        })
      ).error,
    ),
};
