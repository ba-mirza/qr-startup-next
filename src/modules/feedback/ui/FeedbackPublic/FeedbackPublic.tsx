"use client";

import {
  Alert,
  Button,
  Card,
  Container,
  Group,
  Loader,
  Radio,
  Rating,
  Stack,
  Text,
  Textarea,
  Title,
} from "@mantine/core";
import { zodResolver } from "@hookform/resolvers/zod";
import { CircleCheck } from "lucide-react";
import { useTranslations } from "next-intl";
import { Controller, useForm } from "react-hook-form";

import type { ModulePublicPageProps } from "@/shared/lib/module-contract";

import { feedbackErrorKey } from "../../api/feedback";
import { useFeedbackSurveyQuery, useSubmitFeedbackMutation } from "../../api/feedback.queries";
import { getFeedbackDeviceId } from "../../model/device";
import { FEEDBACK_LIMITS, QuestionKind } from "../../model/keys";
import {
  buildSurveySchema,
  emptySurveyAnswer,
  toAnswerInputs,
  type SurveyValues,
} from "../../model/survey.schema";
import type { FeedbackSurvey } from "../../model/types";
import styles from "./FeedbackPublic.module.sass";

type FieldErrorKey = "required" | "comment";

const SurveyForm = ({ token, survey }: { token: string; survey: FeedbackSurvey }) => {
  const t = useTranslations("feedback");
  const submit = useSubmitFeedbackMutation(token);
  const {
    control,
    handleSubmit,
    formState: { isSubmitted, isValid },
  } = useForm<SurveyValues>({
    resolver: zodResolver(buildSurveySchema(survey.questions)),
    defaultValues: {
      answers: Object.fromEntries(
        survey.questions.map((question) => [question.id, emptySurveyAnswer]),
      ),
    },
  });

  if (submit.isSuccess || feedbackErrorKey(submit.error) === "alreadySent") {
    return (
      <Stack align="center" gap="sm" py="xl" className={styles.survey__done} role="status">
        <CircleCheck size={48} className={styles.survey__doneIcon} />
        <Title order={1} size="h2">
          {t("public.thanks")}
        </Title>
        <Text c="dimmed">
          {submit.isSuccess ? t("public.thanksText") : t("errors.alreadySent")}
        </Text>
      </Stack>
    );
  }

  // Ошибку поля читаем из fieldState его Controller, а не из formState.errors: RHF
  // меняет errors на месте, и с React Compiler подсказка не исчезала после ответа.
  const answerError = (message?: string) =>
    message ? t(`errors.${message as FieldErrorKey}`) : undefined;

  return (
    <form
      noValidate
      onSubmit={handleSubmit((values) =>
        submit.mutate({
          device: getFeedbackDeviceId(),
          answers: toAnswerInputs(survey.questions, values),
        }),
      )}
    >
      <Stack gap="md">
        {survey.questions.map((question, index) => (
          <Card key={question.id} withBorder>
            <Stack gap="sm">
              <Text fw={600} className={styles.survey__question} id={`q-${question.id}`}>
                {index + 1}. {question.title}
                {question.required && (
                  <Text span c="brand.6" aria-label={t("public.required")}>
                    {" *"}
                  </Text>
                )}
              </Text>
              {question.kind === QuestionKind.Rating && (
                <Controller
                  control={control}
                  name={`answers.${question.id}.rating`}
                  render={({ field, fieldState }) => (
                    <>
                      <Group justify="center">
                        <Rating
                          size="xl"
                          value={field.value}
                          onChange={field.onChange}
                          aria-labelledby={`q-${question.id}`}
                        />
                      </Group>
                      {fieldState.error && (
                        <Text size="sm" c="red" role="alert">
                          {answerError(fieldState.error.message)}
                        </Text>
                      )}
                    </>
                  )}
                />
              )}
              {question.kind === QuestionKind.Choice && (
                <Controller
                  control={control}
                  name={`answers.${question.id}.optionId`}
                  render={({ field, fieldState }) => (
                    <Radio.Group
                      error={answerError(fieldState.error?.message)}
                      value={field.value || null}
                      onChange={field.onChange}
                      aria-labelledby={`q-${question.id}`}
                    >
                      <Stack gap="xs">
                        {question.options.map((option) => (
                          <Radio.Card
                            key={option.id}
                            value={option.id}
                            aria-label={option.label}
                            className={styles.survey__option}
                          >
                            <Group wrap="nowrap" gap="sm">
                              <Radio.Indicator />
                              <Text className={styles.survey__optionLabel}>{option.label}</Text>
                            </Group>
                          </Radio.Card>
                        ))}
                      </Stack>
                    </Radio.Group>
                  )}
                />
              )}
              {question.kind === QuestionKind.Text && (
                <Controller
                  control={control}
                  name={`answers.${question.id}.comment`}
                  render={({ field, fieldState }) => (
                    <Textarea
                      error={answerError(fieldState.error?.message)}
                      value={field.value}
                      onChange={(event) => field.onChange(event.currentTarget.value)}
                      onBlur={field.onBlur}
                      placeholder={t("public.commentPlaceholder")}
                      maxLength={FEEDBACK_LIMITS.commentMax}
                      autosize
                      minRows={3}
                      aria-labelledby={`q-${question.id}`}
                    />
                  )}
                />
              )}
            </Stack>
          </Card>
        ))}
        <Text size="xs" c="dimmed" ta="center">
          {t("public.anonymous")}
        </Text>
        <Stack gap="xs" className={styles.survey__submit}>
          {isSubmitted && !isValid && (
            <Alert color="red">
              {survey.questions.some((question) => question.required)
                ? t("errors.requiredMissing")
                : t("errors.empty")}
            </Alert>
          )}
          {submit.isError && (
            <Alert color="red">{t(`errors.${feedbackErrorKey(submit.error)}`)}</Alert>
          )}
          <Button type="submit" size="lg" fullWidth loading={submit.isPending}>
            {t("public.submit")}
          </Button>
        </Stack>
      </Stack>
    </form>
  );
};

// Гостевая страница по QR: опрос владельца, ответ анонимный.
const FeedbackPublic = ({ token }: ModulePublicPageProps) => {
  const t = useTranslations("feedback");
  const survey = useFeedbackSurveyQuery(token);

  return (
    <Container size="xs" py="lg" className={styles.survey}>
      {survey.isPending ? (
        <Loader />
      ) : survey.isError ? (
        <Alert color="red">
          {t(`errors.${feedbackErrorKey(survey.error)}`)}{" "}
          <Button variant="subtle" size="compact-sm" onClick={() => survey.refetch()}>
            {t("retry")}
          </Button>
        </Alert>
      ) : (
        <Stack gap="lg">
          <div>
            <Text c="dimmed" size="sm">
              {[survey.data.organization, survey.data.point, survey.data.label]
                .filter(Boolean)
                .join(" · ")}
            </Text>
            <Title order={1}>{t("public.title")}</Title>
          </div>
          {survey.data.questions.length ? (
            <SurveyForm token={token} survey={survey.data} />
          ) : (
            <Text c="dimmed">{t("public.noQuestions")}</Text>
          )}
        </Stack>
      )}
    </Container>
  );
};

export default FeedbackPublic;
