"use client";

import { Badge, Button, Card, Group, Modal, Stack, Text } from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useState } from "react";

import {
  billingQueryKeys,
  isCurrentPeriod,
  limitKey,
  periodPrice,
  useBillingPlansQuery,
  usePlanTitle,
  useSetAutoRenewMutation,
  useSubscriptionsQuery,
  type Plan,
  type Subscription,
} from "@/entities/billing";
import { ChangeLimitsModal, CheckoutModal } from "@/features/billing";
import { useFormatDate, useFormatMoney } from "@/shared/lib/format";

type Props = { organizationId: string; slug: string; enabled: boolean };

type Dialog =
  | { kind: "limits"; plan: Plan; subscription: Subscription }
  | { kind: "renew"; plan: Plan }
  | { kind: "cancel"; subscription: Subscription };

const SubscriptionsTab = ({ organizationId, slug, enabled }: Props) => {
  const t = useTranslations("billing.subscriptions");
  const tBilling = useTranslations("billing");
  const planTitle = usePlanTitle();
  const formatMoney = useFormatMoney();
  const formatDate = useFormatDate();
  const queryClient = useQueryClient();
  const { data: plans = [] } = useBillingPlansQuery();
  const { data: subscriptions = [], isPending } = useSubscriptionsQuery(organizationId);
  const autoRenew = useSetAutoRenewMutation(organizationId);
  const [dialog, setDialog] = useState<Dialog | null>(null);

  const setAutoRenew = (subscription: Subscription, value: boolean) =>
    autoRenew.mutate(
      { subscriptionId: subscription.id, autoRenew: value },
      {
        onSuccess: () => {
          setDialog(null);
          notifications.show({ color: "green", message: t(value ? "resumed" : "canceled") });
        },
        onError: () => notifications.show({ color: "red", message: tBilling("errors.unknown") }),
      },
    );

  if (!isPending && subscriptions.length === 0) {
    return <Text c="dimmed">{t("empty")}</Text>;
  }

  return (
    <Stack gap="md">
      {subscriptions.map((subscription) => {
        const plan = plans.find((item) => item.key === subscription.planKey);
        if (!plan || !subscription.periodEnd) return null;
        const current = isCurrentPeriod(subscription.periodEnd);
        const renewal = Object.fromEntries(
          subscription.limits.map((limit) => [limitKey(limit), limit.renewalQuantity]),
        );

        return (
          <Card key={subscription.id} withBorder radius="lg" padding="lg">
            <Group justify="space-between" align="flex-start" mb="xs" wrap="nowrap">
              <Text fw={600} size="lg">
                {planTitle(plan)}
              </Text>
              {!current ? (
                <Badge color="gray">{t("expired")}</Badge>
              ) : subscription.autoRenew ? (
                <Badge color="green">{t("active")}</Badge>
              ) : (
                <Badge color="yellow">{t("notRenewing")}</Badge>
              )}
            </Group>

            <Stack gap={4} mb="md">
              <Text size="sm">
                {t(current ? "paidUntil" : "expiredOn", { date: formatDate(subscription.periodEnd) })}
              </Text>
              {current && (
                <Text size="sm" c="dimmed">
                  {subscription.autoRenew
                    ? t("nextCharge", {
                        date: formatDate(subscription.periodEnd),
                        price: formatMoney(periodPrice(plan, renewal)),
                      })
                    : t("willEnd", { date: formatDate(subscription.periodEnd) })}
                </Text>
              )}
              {subscription.cardPan && (
                <Text size="sm" c="dimmed">
                  {t("card", { pan: subscription.cardPan })}
                </Text>
              )}
              {subscription.limits.map((limit) => {
                const label = tBilling(`resources.${limit.module}.${limit.resource}`);
                return (
                  <Text key={limitKey(limit)} size="sm">
                    {limit.renewalQuantity === limit.quantity
                      ? t("limit", { label, count: limit.quantity })
                      : t("limitRenewal", {
                          label,
                          count: limit.quantity,
                          renewal: limit.renewalQuantity,
                        })}
                  </Text>
                );
              })}
            </Stack>

            {current ? (
              <Group gap="sm" grow>
                {plan.limits.length > 0 && (
                  <Button
                    variant="light"
                    disabled={!enabled}
                    onClick={() => setDialog({ kind: "limits", plan, subscription })}
                  >
                    {t("changeLimits")}
                  </Button>
                )}
                {subscription.autoRenew ? (
                  <Button variant="default" onClick={() => setDialog({ kind: "cancel", subscription })}>
                    {t("cancel")}
                  </Button>
                ) : (
                  <Button
                    variant="default"
                    loading={autoRenew.isPending}
                    onClick={() => setAutoRenew(subscription, true)}
                  >
                    {t("resume")}
                  </Button>
                )}
              </Group>
            ) : (
              <Button disabled={!enabled} onClick={() => setDialog({ kind: "renew", plan })}>
                {t("renew")}
              </Button>
            )}
          </Card>
        );
      })}

      {dialog?.kind === "limits" && (
        <ChangeLimitsModal
          slug={slug}
          plan={dialog.plan}
          subscription={dialog.subscription}
          onClose={() => setDialog(null)}
          onSaved={() => {
            setDialog(null);
            notifications.show({ color: "green", message: t("limitsSaved") });
            void queryClient.invalidateQueries({
              queryKey: billingQueryKeys.subscriptions(organizationId),
            });
          }}
        />
      )}
      {dialog?.kind === "renew" && (
        <CheckoutModal
          organizationId={organizationId}
          slug={slug}
          plan={dialog.plan}
          replaces={[]}
          onClose={() => setDialog(null)}
        />
      )}
      <Modal
        opened={dialog?.kind === "cancel"}
        onClose={() => setDialog(null)}
        title={t("cancelConfirm.title")}
        centered
      >
        {dialog?.kind === "cancel" && dialog.subscription.periodEnd && (
          <Stack gap="md">
            <Text size="sm">
              {t("cancelConfirm.text", { date: formatDate(dialog.subscription.periodEnd) })}
            </Text>
            <Group grow>
              <Button variant="default" onClick={() => setDialog(null)}>
                {t("cancelConfirm.back")}
              </Button>
              <Button
                color="red"
                loading={autoRenew.isPending}
                onClick={() => setAutoRenew(dialog.subscription, false)}
              >
                {t("cancelConfirm.confirm")}
              </Button>
            </Group>
          </Stack>
        )}
      </Modal>
    </Stack>
  );
};

export default SubscriptionsTab;
