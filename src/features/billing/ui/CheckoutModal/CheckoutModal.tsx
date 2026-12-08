"use client";

import { Alert, Button, Divider, Group, Modal, Stack, Text } from "@mantine/core";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useForm, useWatch } from "react-hook-form";

import { BillingError, limitKey, periodPrice, usePlanTitle, type Plan } from "@/entities/billing";
import { PlanKind } from "@/shared/config/billing";
import { useFormatMoney } from "@/shared/lib/format";

import { startCheckout } from "../../api/actions";
import { limitsSchema, type LimitsValues } from "../../model/limits.schema";
import LimitFields from "../LimitFields";

type Props = {
  organizationId: string;
  slug: string;
  plan: Plan;
  // Тарифы, которые пакет заменит: оплаченные дни по ним не возвращаются.
  replaces: Plan[];
  onClose: () => void;
};

const CheckoutModal = ({ organizationId, slug, plan, replaces, onClose }: Props) => {
  const t = useTranslations("billing");
  const planTitle = usePlanTitle();
  const formatMoney = useFormatMoney();
  const { control, handleSubmit } = useForm<LimitsValues>({
    resolver: zodResolver(limitsSchema),
    defaultValues: {
      quantities: Object.fromEntries(plan.limits.map((limit) => [limitKey(limit), limit.included])),
    },
  });
  const quantities = useWatch({ control, name: "quantities" });

  const checkout = useMutation({
    mutationFn: async (values: LimitsValues) => {
      const result = await startCheckout({
        organizationId,
        slug,
        planKey: plan.key,
        limits: plan.limits.map((limit) => ({
          module: limit.module,
          resource: limit.resource,
          quantity: values.quantities[limitKey(limit)] ?? limit.included,
        })),
      });
      if (!result.ok) throw new BillingError(result.error);
      if (result.url) window.location.assign(result.url);
      return result;
    },
  });

  const errorKey = checkout.error instanceof BillingError ? checkout.error.key : "unknown";

  return (
    <Modal opened onClose={onClose} title={t("checkout.title", { plan: planTitle(plan) })} centered>
      <form onSubmit={handleSubmit((values) => checkout.mutate(values))} noValidate>
        <Stack gap="md">
          {checkout.isError && (
<Alert color="red">{t(`errors.${errorKey}`)}</Alert>
          )}
          {plan.limits.length > 0 && (
            <>
              <Text size="sm" c="dimmed">
                {t("checkout.limitsHint", { price: formatMoney(plan.unitPrice) })}
              </Text>
              <LimitFields plan={plan} control={control} quantities={quantities} />
            </>
          )}
          {plan.kind === PlanKind.Bundle && replaces.length > 0 && (
            <Alert color="yellow">
              {t("checkout.bundleReplaces", { plans: replaces.map(planTitle).join(", ") })}
            </Alert>
          )}
          <Divider />
          <Group justify="space-between">
            <Text fw={500}>{t("checkout.total")}</Text>
            <Text fw={700} size="lg">
              {formatMoney(periodPrice(plan, quantities))}
            </Text>
          </Group>
          <Text size="xs" c="dimmed">
            {t("checkout.autoRenew")}
          </Text>
          <Button type="submit" size="md" fullWidth loading={checkout.isPending || checkout.isSuccess}>
            {t("checkout.pay")}
          </Button>
        </Stack>
      </form>
    </Modal>
  );
};

export default CheckoutModal;
