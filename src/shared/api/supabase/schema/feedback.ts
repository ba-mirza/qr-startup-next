// Модуль «feedback»: таблицы feedback_* и функции feedback_* из миграций *_feedback_*.sql.
// Формат — как у `supabase gen types` (см. schema/core.ts).

export type FeedbackEnums = Record<never, never>;

type QuestionKindJson = "rating" | "choice" | "text";

type QuestionRow = {
  id: string;
  organization_id: string;
  kind: QuestionKindJson;
  title: string;
  is_required: boolean;
  position: number;
  is_active: boolean;
  created_at: string;
};
type OptionRow = {
  id: string;
  organization_id: string;
  question_id: string;
  label: string;
  position: number;
  is_active: boolean;
  created_at: string;
};
type ResponseRow = {
  id: string;
  organization_id: string;
  point_id: string;
  qr_code_id: string;
  device_hash: string;
  is_resolved: boolean;
  created_at: string;
};
type AnswerRow = {
  organization_id: string;
  response_id: string;
  question_id: string;
  option_id: string | null;
  rating: number | null;
  comment: string | null;
  created_at: string;
};

// Запись только через RPC: Insert недоступен роли authenticated, тип нужен для полноты.
export type FeedbackTables = {
  feedback_questions: {
    Row: QuestionRow;
    Insert: Omit<QuestionRow, "id" | "created_at" | "is_required" | "position" | "is_active"> &
      Partial<Pick<QuestionRow, "id" | "created_at" | "is_required" | "position" | "is_active">>;
    Update: { is_active?: boolean };
    Relationships: [
      {
        foreignKeyName: "feedback_questions_organization_id_fkey";
        columns: ["organization_id"];
        isOneToOne: false;
        referencedRelation: "organizations";
        referencedColumns: ["id"];
      },
    ];
  };
  feedback_options: {
    Row: OptionRow;
    Insert: Omit<OptionRow, "id" | "created_at" | "position" | "is_active"> &
      Partial<Pick<OptionRow, "id" | "created_at" | "position" | "is_active">>;
    Update: Record<never, never>;
    Relationships: [
      {
        foreignKeyName: "feedback_options_organization_id_question_id_fkey";
        columns: ["organization_id", "question_id"];
        isOneToOne: false;
        referencedRelation: "feedback_questions";
        referencedColumns: ["organization_id", "id"];
      },
    ];
  };
  feedback_responses: {
    Row: ResponseRow;
    Insert: Omit<ResponseRow, "id" | "created_at" | "is_resolved"> &
      Partial<Pick<ResponseRow, "id" | "created_at" | "is_resolved">>;
    Update: { is_resolved?: boolean };
    Relationships: [
      {
        foreignKeyName: "feedback_responses_organization_id_fkey";
        columns: ["organization_id"];
        isOneToOne: false;
        referencedRelation: "organizations";
        referencedColumns: ["id"];
      },
      {
        foreignKeyName: "feedback_responses_point_id_organization_id_fkey";
        columns: ["point_id", "organization_id"];
        isOneToOne: false;
        referencedRelation: "points";
        referencedColumns: ["id", "organization_id"];
      },
      {
        foreignKeyName: "feedback_responses_qr_code_id_fkey";
        columns: ["qr_code_id"];
        isOneToOne: false;
        referencedRelation: "qr_codes";
        referencedColumns: ["id"];
      },
    ];
  };
  feedback_answers: {
    Row: AnswerRow;
    Insert: Omit<AnswerRow, "created_at" | "option_id" | "rating" | "comment"> &
      Partial<Pick<AnswerRow, "created_at" | "option_id" | "rating" | "comment">>;
    Update: Record<never, never>;
    Relationships: [
      {
        foreignKeyName: "feedback_answers_organization_id_response_id_fkey";
        columns: ["organization_id", "response_id"];
        isOneToOne: false;
        referencedRelation: "feedback_responses";
        referencedColumns: ["organization_id", "id"];
      },
      {
        foreignKeyName: "feedback_answers_organization_id_question_id_fkey";
        columns: ["organization_id", "question_id"];
        isOneToOne: false;
        referencedRelation: "feedback_questions";
        referencedColumns: ["organization_id", "id"];
      },
      {
        foreignKeyName: "feedback_answers_question_id_option_id_fkey";
        columns: ["question_id", "option_id"];
        isOneToOne: false;
        referencedRelation: "feedback_options";
        referencedColumns: ["question_id", "id"];
      },
    ];
  };
};

export type FeedbackQuestionInputJson = {
  id?: string;
  kind: QuestionKindJson;
  title: string;
  required: boolean;
  options?: { id?: string; label: string }[];
};

export type FeedbackAnswerInputJson = {
  question_id: string;
  option_id?: string;
  rating?: number;
  comment?: string;
};

export type FeedbackStatsJson = {
  timezone: string;
  responses: number;
  questions: {
    id: string;
    kind: QuestionKindJson;
    title: string;
    is_active: boolean;
    answered: number;
    average: number | null;
    ratings: { value: number; count: number }[] | null;
    options: { id: string; label: string; is_active: boolean; count: number }[] | null;
  }[];
  rows: {
    key: string;
    title: string | null;
    subtitle: string | null;
    responses: number;
    metrics: Record<string, { value: number | null; answered: number }>;
  }[];
};

export type FeedbackSurveyJson = {
  organization: string;
  point: string;
  label: string | null;
  questions: {
    id: string;
    kind: QuestionKindJson;
    title: string;
    required: boolean;
    options: { id: string; label: string }[];
  }[];
};

export type FeedbackFunctions = {
  feedback_save_questions: {
    Args: { p_organization_id: string; p_questions: FeedbackQuestionInputJson[] };
    Returns: undefined;
  };
  feedback_reorder_questions: {
    Args: { p_organization_id: string; p_ids: string[] };
    Returns: undefined;
  };
  feedback_stats: {
    Args: {
      p_organization_id: string;
      p_days?: number | null;
      p_point_id?: string | null;
      p_qr_code_id?: string | null;
      p_group?: string;
    };
    Returns: FeedbackStatsJson;
  };
  feedback_open: { Args: { p_token: string }; Returns: FeedbackSurveyJson };
  feedback_submit: {
    Args: { p_token: string; p_device: string; p_answers: FeedbackAnswerInputJson[] };
    Returns: undefined;
  };
};
