"use client";

import {
  Alert,
  Badge,
  Button,
  Card,
  Group,
  Loader,
  Rating,
  SimpleGrid,
  Stack,
  Switch,
  Text,
} from "@mantine/core";

import { Check, RotateCcw } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useState } from "react";

import { cn } from "@/shared/lib/cn";
import type { ModulePageProps } from "@/shared/lib/module-contract";

import { feedbackErrorKey } from "../../api/feedback";
import {
  useFeedbackQuestionsQuery,
  useFeedbackResponsesQuery,
  useSetResolvedMutation,
} from "../../api/feedback.queries";
import { DEFAULT_RESPONSES_FILTER } from "../../model/filters";
import { LOW_RATING } from "../../model/format";
import { QuestionKind } from "../../model/keys";
import type {
  FeedbackAnswer,
  FeedbackQuestion,
  FeedbackResponse,
  FeedbackResponsesFilter,
} from "../../model/types";
import SourceFilter from "../SourceFilter";
import styles from "./FeedbackResponses.module.sass";

// Лента ответов гостей, новые сверху. Владелец отмечает ответ обработанным.
const FeedbackResponses = ({ organization }: ModulePageProps) => {
  const t = useTranslations("feedback");
  const format = useFormatter();
  const [filter, setFilter] = useState<FeedbackResponsesFilter>(DEFAULT_RESPONSES_FILTER);
  const questions = useFeedbackQuestionsQuery(organization.id);
  const responses = useFeedbackResponsesQuery(organization.id, filter);
  const resolve = useSetResolvedMutation(organization.id);

  const byId = new Map((questions.data ?? []).map((question) => [question.id, question]));
  // Порядок ответов — порядок вопросов в опросе.
  const order = (answer: FeedbackAnswer) =>
    (questions.data ?? []).findIndex((question) => question.id === answer.questionId);

  const answerValue = (question: FeedbackQuestion | undefined, answer: FeedbackAnswer) => {
    if (question?.kind === QuestionKind.Rating && answer.rating !== null) {
      return <Rating value={answer.rating} readOnly size="sm" />;
    }
    if (answer.optionId) {
      const option = question?.options.find((item) => item.id === answer.optionId);
      return <Text size="sm">{option?.label ?? t("responses.removedOption")}</Text>;
    }
    return (
      <Text size="sm" className={styles.responses__comment}>
        {answer.comment ?? t("responses.noAnswer")}
      </Text>
    );
  };

  const card = (response: FeedbackResponse) => (
    <Card
      key={response.id}
      withBorder
      className={cn(
        response.isResolved && styles["responses__card--resolved"],
        response.answers.some((answer) => answer.rating !== null && answer.rating <= LOW_RATING) &&
          styles["responses__card--low"],
      )}
    >
      <Stack gap="sm">
        <Group justify="space-between" align="flex-start" gap="xs">
          <div>
            <Text size="sm" fw={600}>
              {[response.pointName, response.qrLabel].filter(Boolean).join(" · ")}
            </Text>
            <Text size="xs" c="dimmed">
              {format.dateTime(new Date(response.createdAt), {
                day: "numeric",
                month: "long",
                hour: "2-digit",
                minute: "2-digit",
              })}
            </Text>
          </div>
          {response.isResolved && (
            <Badge color="green" variant="light">
              {t("responses.resolved")}
            </Badge>
          )}
        </Group>
        <Stack gap="xs">
          {[...response.answers]
            .sort((a, b) => order(a) - order(b))
            .map((answer) => {
              const question = byId.get(answer.questionId);
              return (
                <div key={answer.questionId}>
                  <Text size="xs" c="dimmed">
                    {question?.title}
                  </Text>
                  {answerValue(question, answer)}
                </div>
              );
            })}
        </Stack>
        <Group justify="flex-end">
          <Button
            size="xs"
            variant={response.isResolved ? "subtle" : "light"}
            leftSection={response.isResolved ? <RotateCcw size={14} /> : <Check size={14} />}
            loading={resolve.isPending && resolve.variables?.id === response.id}
            onClick={() => resolve.mutate({ id: response.id, isResolved: !response.isResolved })}
          >
            {response.isResolved ? t("responses.unresolve") : t("responses.resolve")}
          </Button>
        </Group>
      </Stack>
    </Card>
  );

  const items = responses.data?.pages.flatMap((page) => page.items) ?? [];
  const filtered = filter.pointId !== null || filter.qrCodeId !== null || filter.unresolvedOnly;

  return (
    <Stack gap="lg">
      <SimpleGrid cols={{ base: 1, xs: 3 }} spacing="sm">
        <SourceFilter
          organizationId={organization.id}
          pointId={filter.pointId}
          qrCodeId={filter.qrCodeId}
          onChange={(value) => setFilter({ ...filter, ...value })}
        />
        <Switch
          className={styles.responses__switch}
          label={t("filters.unresolvedOnly")}
          checked={filter.unresolvedOnly}
          onChange={(event) =>
            setFilter({ ...filter, unresolvedOnly: event.currentTarget.checked })
          }
        />
      </SimpleGrid>

      {resolve.isError && (
        <Alert color="red">{t(`errors.${feedbackErrorKey(resolve.error)}`)}</Alert>
      )}

      {responses.isPending || questions.isPending ? (
        <Loader />
      ) : responses.isError || questions.isError ? (
        <Alert color="red">
          {t("responses.error")}{" "}
          <Button
            variant="subtle"
            size="compact-sm"
            onClick={() => {
              void responses.refetch();
              void questions.refetch();
            }}
          >
            {t("retry")}
          </Button>
        </Alert>
      ) : !items.length ? (
        <Text c="dimmed">{filtered ? t("responses.emptyFiltered") : t("responses.empty")}</Text>
      ) : (
        <Stack gap="md">
          {items.map(card)}
          {responses.hasNextPage && (
            <Button
              variant="default"
              loading={responses.isFetchingNextPage}
              onClick={() => responses.fetchNextPage()}
            >
              {t("responses.more")}
            </Button>
          )}
        </Stack>
      )}
    </Stack>
  );
};

export default FeedbackResponses;
