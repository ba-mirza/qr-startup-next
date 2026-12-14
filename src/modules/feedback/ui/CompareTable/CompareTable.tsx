"use client";

import { Card, Group, SegmentedControl, Stack, Table, Text, Title } from "@mantine/core";
import { useFormatter, useTranslations } from "next-intl";

import { QuestionKind, StatsGroup } from "../../model/keys";
import type { FeedbackStats } from "../../model/types";
import { AVERAGE_FORMAT } from "../../model/format";
import styles from "./CompareTable.module.sass";

type Props = {
  stats: FeedbackStats;
  group: StatsGroup;
  onGroupChange: (group: StatsGroup) => void;
};

const groups = Object.values(StatsGroup);

// Сравнение по точкам, QR или дням: для оценки — среднее, для выбора — доля первого варианта.
const CompareTable = ({ stats, group, onGroupChange }: Props) => {
  const t = useTranslations("feedback.stats");
  const format = useFormatter();
  const columns = stats.questions.filter((question) => question.kind !== QuestionKind.Text);

  const rowTitle = (title: string | null, key: string) => {
    if (stats.group !== StatsGroup.Day) return title || "—";
    return format.dateTime(new Date(`${key}T12:00:00Z`), {
      day: "numeric",
      month: "short",
      weekday: "short",
      timeZone: "UTC",
    });
  };

  return (
    <Card withBorder>
      <Stack gap="sm">
        <Group justify="space-between" gap="sm">
          <Title order={2} size="h4">
            {t("compare")}
          </Title>
          <SegmentedControl
            size="xs"
            data={groups.map((value) => ({ value, label: t(`groups.${value}`) }))}
            value={group}
            onChange={(next) => {
              const value = groups.find((item) => item === next);
              if (value) onGroupChange(value);
            }}
          />
        </Group>
        <Text size="xs" c="dimmed">
          {t("compareHint")}
        </Text>
        <Table.ScrollContainer minWidth={480}>
          <Table striped highlightOnHover>
            <Table.Thead>
              <Table.Tr>
                <Table.Th>{t(`columns.${stats.group}`)}</Table.Th>
                <Table.Th className={styles.compare__number}>{t("columns.responses")}</Table.Th>
                {columns.map((question) => (
                  <Table.Th key={question.id} className={styles.compare__question}>
                    {question.title}
                  </Table.Th>
                ))}
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {stats.rows.map((row) => (
                <Table.Tr key={row.key}>
                  <Table.Td>
                    <Text size="sm" className={styles.compare__title}>
                      {rowTitle(row.title, row.key)}
                    </Text>
                    {row.subtitle && (
                      <Text size="xs" c="dimmed">
                        {row.subtitle}
                      </Text>
                    )}
                  </Table.Td>
                  <Table.Td className={styles.compare__number}>{row.responses}</Table.Td>
                  {columns.map((question) => {
                    const metric = row.metrics[question.id];
                    if (!metric || metric.value === null) {
                      return (
                        <Table.Td key={question.id} className={styles.compare__number}>
                          —
                        </Table.Td>
                      );
                    }
                    return (
                      <Table.Td key={question.id} className={styles.compare__number}>
                        <Text size="sm">
                          {question.kind === QuestionKind.Rating
                            ? format.number(metric.value, AVERAGE_FORMAT)
                            : format.number(metric.value, {
                                style: "percent",
                                maximumFractionDigits: 0,
                              })}
                        </Text>
                        <Text size="xs" c="dimmed">
                          {question.kind === QuestionKind.Rating
                            ? t("answered", { count: metric.answered })
                            : t("of", {
                                part: Math.round(metric.value * metric.answered),
                                total: metric.answered,
                              })}
                        </Text>
                      </Table.Td>
                    );
                  })}
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </Table.ScrollContainer>
      </Stack>
    </Card>
  );
};

export default CompareTable;
