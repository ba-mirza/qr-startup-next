"use client";

import { Alert, Button, Divider, Group, Modal, Stack, Text } from "@mantine/core";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useForm, useWatch } from "react-hook-form";

import {
  addonPrice,
  BillingError,
  limitKey,
  periodPrice,
  usePlanTitle,
  type Plan,
  type Subscription,
} from "@/entities/billing";
import { useFormatMoney } from "@/shared/lib/format";

import { changeLimits } from "../../api/actions";
import { limitsSchema, type LimitsValues } from "../../model/limits.schema";
import LimitFields from "../LimitFields";

type Props = {
  slug: string;
  plan: Plan;
  subscription: Subscription;
  onClose: () => void;
  // Платить не пришлось: уменьшение сохранено до продления.
  onSaved: () => void;
};

// Больше — доплата за полный месяц сразу, подписка не меняется. Меньше — с продления.
const ChangeLimitsModal = ({ slug, plan, subscription, onClose, onSaved }: Props) => {
  const t = useTranslations("billing");
  const planTitle = usePlanTitle();
  const formatMoney = useFormatMoney();

  const current = Object.fromEntries(
    subscription.limits.map((limit) => [limitKey(limit), limit.quantity]),
  );
  const renewal = Object.fromEntries(
    subscription.limits.map((limit) => [limitKey(limit), limit.renewalQuantity]),
  );

  const { control, handleSubmit } = useForm<LimitsValues>({
    resolver: zodResolver(limitsSchema),
    defaultValues: {
      quantities: Object.fromEntries(
        plan.limits.map((limit) => [limitKey(limit), renewal[limitKey(limit)] ?? limit.included]),
      ),
    },
  });
  const quantities = useWatch({ control, name: "quantities" });
  const payNow = addonPrice(plan, current, quantities);
  const currentPrice = periodPrice(plan, renewal);
  const nextPrice = periodPrice(plan, quantities);

  const save = useMutation({
    mutationFn: async (values: LimitsValues) => {
      const result = await changeLimits({
        subscriptionId: subscription.id,
        slug,
        planKey: plan.key,
        limits: plan.limits.map((limit) => ({
          module: limit.module,
          resource: limit.resource,
          quantity: values.quantities[limitKey(limit)] ?? limit.included,
        })),
      });
      if (!result.ok) throw new BillingError(result.error);
      return result.url;
    },
    onSuccess: (url) => {
      if (url) window.location.assign(url);
      else onSaved();
    },
  });

  const errorKey = save.error instanceof BillingError ? save.error.key : "unknown";

  return (
    <Modal opened onClose={onClose} title={t("limits.title", { plan: planTitle(plan) })} centered>
      <form onSubmit={handleSubmit((values) => save.mutate(values))} noValidate>
        <Stack gap="md">
          {save.isError && <Alert color="red">{t(`errors.${errorKey}`)}</Alert>}
          <Text size="sm" c="dimmed">
            {t("limits.hint", { price: formatMoney(plan.unitPrice) })}
          </Text>
          <LimitFields plan={plan} control={control} quantities={quantities} />
          <Divider />
          <Group justify="space-between">
            <Text fw={500}>{t("limits.payNow")}</Text>
            <Text fw={700} size="lg">
              {formatMoney(payNow)}
            </Text>
          </Group>
          {nextPrice !== currentPrice && (
            <Alert color="yellow">
              {t("limits.nextPrice", {
                price: formatMoney(nextPrice),
                current: formatMoney(currentPrice),
              })}
            </Alert>
          )}
          <Button
            type="submit"
            size="md"
            fullWidth
            loading={save.isPending || (save.isSuccess && save.data !== null)}
          >
            {payNow > 0 ? t("limits.pay", { price: formatMoney(payNow) }) : t("limits.save")}
          </Button>
        </Stack>
      </form>
    </Modal>
  );
};

export default ChangeLimitsModal;
