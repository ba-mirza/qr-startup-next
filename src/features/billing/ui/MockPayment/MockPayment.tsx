"use client";

import { Alert, Button, Group, Stack, Text, Title } from "@mantine/core";
import { useMutation } from "@tanstack/react-query";
import { useTranslations } from "next-intl";

import { BillingError } from "@/entities/billing";
import { useFormatMoney } from "@/shared/lib/format";

import { completeMockPayment } from "../../api/actions";

type Props = { invoiceId: string; amount: number; description: string; processed: boolean };

// Тестовая оплата вместо страницы Freedom Pay: деньги не списываются.
const MockPayment = ({ invoiceId, amount, description, processed }: Props) => {
  const t = useTranslations("billing.mock");
  const tErrors = useTranslations("billing.errors");
  const formatMoney = useFormatMoney();

  const complete = useMutation({
    mutationFn: async (success: boolean) => {
      const result = await completeMockPayment({ invoiceId, success });
      if (!result.ok) throw new BillingError(result.error);
      if (result.url) window.location.assign(result.url);
    },
  });

  const errorKey = complete.error instanceof BillingError ? complete.error.key : "unknown";
  const busy = complete.isPending || complete.isSuccess;

  return (
    <Stack gap="lg">
      <div>
        <Title order={1} size="h3" mb={4}>
          {t("title")}
        </Title>
        <Text c="dimmed" size="sm">
          {t("text")}
        </Text>
      </div>
      <Stack gap={4}>
        <Text size="sm" c="dimmed">
          {description}
        </Text>
        <Text fw={700} size="xl">
          {formatMoney(amount)}
        </Text>
      </Stack>
      {complete.isError && <Alert color="red">{tErrors(errorKey)}</Alert>}
      {processed ? (
        <Alert color="gray">{t("processed")}</Alert>
      ) : (
        <Group grow>
          <Button
            size="md"
            variant="default"
            disabled={busy}
            loading={busy && complete.variables === false}
            onClick={() => complete.mutate(false)}
          >
            {t("decline")}
          </Button>
          <Button
            size="md"
            disabled={busy}
            loading={busy && complete.variables === true}
            onClick={() => complete.mutate(true)}
          >
            {t("pay")}
          </Button>
        </Group>
      )}
    </Stack>
  );
};

export default MockPayment;
