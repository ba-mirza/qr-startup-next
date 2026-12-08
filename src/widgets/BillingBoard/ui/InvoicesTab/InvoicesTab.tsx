"use client";

import { Badge, Card, Group, Stack, Text } from "@mantine/core";
import { useTranslations } from "next-intl";

import { useBillingPlansQuery, useInvoicesQuery, usePlanTitle } from "@/entities/billing";
import { InvoiceStatus } from "@/shared/config/billing";
import { useFormatDate, useFormatMoney } from "@/shared/lib/format";

const STATUS_COLOR = {
  [InvoiceStatus.Paid]: "green",
  [InvoiceStatus.Failed]: "red",
  [InvoiceStatus.Pending]: "gray",
} as const;

// История оплат: список карточек, а не таблица — читается на 360px.
const InvoicesTab = ({ organizationId }: { organizationId: string }) => {
  const t = useTranslations("billing.invoices");
  const planTitle = usePlanTitle();
  const formatMoney = useFormatMoney();
  const formatDate = useFormatDate();
  const { data: plans = [] } = useBillingPlansQuery();
  const { data: invoices = [], isPending } = useInvoicesQuery(organizationId);

  if (!isPending && invoices.length === 0) return <Text c="dimmed">{t("empty")}</Text>;

  return (
    <Stack gap="xs">
      {invoices.map((invoice) => {
        const plan = plans.find((item) => item.key === invoice.planKey);
        return (
          <Card key={invoice.id} withBorder radius="md" padding="md">
            <Group justify="space-between" align="flex-start" wrap="nowrap" gap="sm">
              <Stack gap={2} miw={0}>
                <Text fw={600} truncate>
                  {t(`kinds.${invoice.kind}`)}
                  {plan && ` · ${planTitle(plan)}`}
                </Text>
                <Text size="sm" c="dimmed">
                  {formatDate(invoice.paidAt ?? invoice.createdAt)}
                  {invoice.periodStart &&
                    invoice.periodEnd &&
                    ` · ${t("period", {
                      from: formatDate(invoice.periodStart),
                      to: formatDate(invoice.periodEnd),
                    })}`}
                </Text>
                {invoice.cardPan && (
                  <Text size="xs" c="dimmed">
                    {invoice.cardPan}
                  </Text>
                )}
              </Stack>
              <Stack gap={4} align="flex-end">
                <Text fw={700}>{formatMoney(invoice.amount)}</Text>
                <Badge color={STATUS_COLOR[invoice.status]} variant="light">
                  {t(`statuses.${invoice.status}`)}
                </Badge>
              </Stack>
            </Group>
          </Card>
        );
      })}
    </Stack>
  );
};

export default InvoicesTab;
