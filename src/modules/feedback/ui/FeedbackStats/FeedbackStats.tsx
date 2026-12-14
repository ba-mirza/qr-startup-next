"use client";

import {
  Alert,
  Badge,
  Button,
  Card,
  Group,
  Loader,
  Progress,
  Select,
  SimpleGrid,
  Stack,
  Text,
  Title,
} from "@mantine/core";
import { useFormatter, useTranslations } from "next-intl";
import { useState } from "react";

import type { ModulePageProps } from "@/shared/lib/module-contract";
import LinkButton from "@/shared/ui/LinkButton";

import { useFeedbackStatsQuery } from "../../api/feedback.queries";
import { DEFAULT_STATS_FILTER } from "../../model/filters";
import { AVERAGE_FORMAT } from "../../model/format";
import { FeedbackSegment, QuestionKind, StatsPeriod } from "../../model/keys";
import type { FeedbackStatsFilter, FeedbackStatsQuestion } from "../../model/types";
import CompareTable from "../CompareTable";
import SourceFilter from "../SourceFilter";
import styles from "./FeedbackStats.module.sass";

const periods = Object.values(StatsPeriod);

// Главная модуля: распределение ответов по каждому вопросу и сравнение точек, QR, дней.
const FeedbackStats = ({ organization }: ModulePageProps) => {
  const t = useTranslations("feedback");
  const format = useFormatter();
  const [filter, setFilter] = useState<FeedbackStatsFilter>(DEFAULT_STATS_FILTER);
  const stats = useFeedbackStatsQuery(organization.id, filter);
  const update = (patch: Partial<FeedbackStatsFilter>) => setFilter({ ...filter, ...patch });

  const percent = (part: number, total: number) =>
    format.number(total ? part / total : 0, { style: "percent", maximumFractionDigits: 0 });

  const summary = (question: FeedbackStatsQuestion) => {
    if (question.kind === QuestionKind.Text) {
      return (
        <Stack gap="xs" align="flex-start">
          <Text c="dimmed">{t("stats.comments", { count: question.answered })}</Text>
          {question.answered > 0 && (
            <LinkButton
              href={`/dashboard/${organization.slug}/feedback/${FeedbackSegment.Responses}`}
              variant="subtle"
              size="compact-sm"
            >
              {t("stats.readComments")}
            </LinkButton>
          )}
        </Stack>
      );
    }
    const rows =
      question.kind === QuestionKind.Rating
        ? question.ratings.map((item) => ({
            key: String(item.value),
            label: t("stats.stars", { value: item.value }),
            count: item.count,
            muted: false,
          }))
        : question.options.map((option) => ({
            key: option.id,
            label: option.isActive
              ? option.label
              : `${option.label} (${t("stats.archivedOption")})`,
            count: option.count,
            muted: !option.isActive,
          }));
    return (
      <Stack gap="xs">
        {question.kind === QuestionKind.Rating && question.average !== null && (
          <Group gap="xs" align="baseline">
            <Text className={styles.stats__average}>
              {format.number(question.average, AVERAGE_FORMAT)}
            </Text>
            <Text c="dimmed" size="sm">
              {t("stats.average")}
            </Text>
          </Group>
        )}
        {rows.map((row) => (
          <div key={row.key}>
            <Group justify="space-between" gap="xs" wrap="nowrap">
              <Text size="sm" c={row.muted ? "dimmed" : undefined} className={styles.stats__label}>
                {row.label}
              </Text>
              <Text size="sm" className={styles.stats__number}>
                {row.count} · {percent(row.count, question.answered)}
              </Text>
            </Group>
            <Progress
              value={question.answered ? (row.count / question.answered) * 100 : 0}
              size="sm"
              aria-hidden
            />
          </div>
        ))}
      </Stack>
    );
  };

  return (
    <Stack gap="lg">
      <SimpleGrid cols={{ base: 1, xs: 3 }} spacing="sm">
        <Select
          label={t("filters.period")}
          data={periods.map((period) => ({
            value: period,
            label: t(`filters.periods.${period}`),
          }))}
          value={filter.period}
          onChange={(next) => {
            const period = periods.find((item) => item === next);
            if (period) update({ period });
          }}
          allowDeselect={false}
        />
        <SourceFilter
          organizationId={organization.id}
          pointId={filter.pointId}
          qrCodeId={filter.qrCodeId}
          onChange={update}
        />
      </SimpleGrid>

      {stats.isPending ? (
        <Loader />
      ) : stats.isError ? (
        <Alert color="red">
          {t("stats.error")}{" "}
          <Button variant="subtle" size="compact-sm" onClick={() => stats.refetch()}>
            {t("retry")}
          </Button>
        </Alert>
      ) : !stats.data.questions.length ? (
        <Card withBorder>
          <Stack align="flex-start">
            <Text>{t("stats.noQuestions")}</Text>
            <LinkButton
              href={`/dashboard/${organization.slug}/feedback/${FeedbackSegment.Questions}`}
            >
              {t("stats.setup")}
            </LinkButton>
          </Stack>
        </Card>
      ) : (
        <Stack gap="lg" className={stats.isPlaceholderData ? styles["stats--stale"] : undefined}>
          <Text fw={600}>{t("stats.total", { count: stats.data.responses })}</Text>
          {!stats.data.responses ? (
            <Text c="dimmed">{t("stats.empty")}</Text>
          ) : (
            <>
              <SimpleGrid cols={{ base: 1, sm: 2, lg: 3 }} spacing="md">
                {stats.data.questions.map((question) => (
                  <Card key={question.id} withBorder>
                    <Stack gap="sm">
                      <div>
                        <Title order={2} size="h5" className={styles.stats__title}>
                          {question.title}
                        </Title>
                        <Group gap="xs">
                          <Text size="xs" c="dimmed">
                            {t("stats.answered", { count: question.answered })}
                          </Text>
                          {!question.isActive && (
                            <Badge size="xs" color="gray" variant="light">
                              {t("stats.archived")}
                            </Badge>
                          )}
                        </Group>
                      </div>
                      {summary(question)}
                    </Stack>
                  </Card>
                ))}
              </SimpleGrid>
              <CompareTable
                stats={stats.data}
                group={filter.group}
                onGroupChange={(group) => update({ group })}
              />
            </>
          )}
        </Stack>
      )}
    </Stack>
  );
};

export default FeedbackStats;
