"use client";

import { Badge, Button, Card, Group, List, SimpleGrid, Stack, Text } from "@mantine/core";
import { useTranslations } from "next-intl";
import { useState } from "react";

import {
  isCurrentPeriod,
  useBillingPlansQuery,
  usePlanTitle,
  useSubscriptionsQuery,
  type Plan,
} from "@/entities/billing";
import { CheckoutModal } from "@/features/billing";
import { useFormatDate, useFormatMoney } from "@/shared/lib/format";
import ModuleIcon from "@/shared/ui/ModuleIcon";

import styles from "./PlansTab.module.sass";

type Props = { organizationId: string; slug: string; enabled: boolean };

const PlansTab = ({ organizationId, slug, enabled }: Props) => {
  const t = useTranslations("billing");
  const planTitle = usePlanTitle();
  const formatMoney = useFormatMoney();
  const formatDate = useFormatDate();
  const { data: plans = [] } = useBillingPlansQuery();
  const { data: subscriptions = [] } = useSubscriptionsQuery(organizationId);
  const [selected, setSelected] = useState<Plan | null>(null);

  const current = subscriptions.filter((item) => isCurrentPeriod(item.periodEnd));
  const currentFor = (plan: Plan) => current.find((item) => item.planKey === plan.key);
  // Пакет заменяет действующие подписки на свои модули.
  const replacedBy = (bundle: Plan) =>
    plans.filter(
      (plan) =>
        plan.key !== bundle.key &&
        currentFor(plan) &&
        plan.modules.every((module) => bundle.modules.includes(module)),
    );

  return (
    <>
      <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="lg">
        {plans.map((plan) => {
          const subscription = currentFor(plan);
          return (
            <Card key={plan.key} withBorder radius="lg" padding="lg" className={styles.plan}>
              <Group justify="space-between" mb="md" wrap="nowrap">
                <Group gap={6}>
                  {plan.modules.map((module) => (
                    <span key={module} className={styles.plan__icon}>
                      <ModuleIcon module={module} size={20} />
                    </span>
                  ))}
                </Group>
                {subscription?.periodEnd && (
                  <Badge variant="light">
                    {t("plans.paidUntil", { date: formatDate(subscription.periodEnd) })}
                  </Badge>
                )}
              </Group>
              <Text fw={600} size="lg">
                {planTitle(plan)}
              </Text>
              <Text fw={700} size="xl" mb="sm">
                {t("plans.price", { price: formatMoney(plan.price), months: plan.periodMonths })}
              </Text>
              <Stack gap="xs" className={styles.plan__body}>
                {plan.limits.length > 0 && (
                  <List size="sm" spacing={4}>
                    {plan.limits.map((limit) => (
                      <List.Item key={`${limit.module}:${limit.resource}`}>
                        {t("plans.included", {
                          label: t(`resources.${limit.module}.${limit.resource}`),
                          count: limit.included,
                        })}
                      </List.Item>
                    ))}
                  </List>
                )}
                {plan.limits.length > 0 && (
                  <Text size="xs" c="dimmed">
                    {t("plans.extra", { price: formatMoney(plan.unitPrice) })}
                  </Text>
                )}
              </Stack>
              <Button
                mt="md"
                fullWidth
                variant={subscription ? "default" : "filled"}
                disabled={!enabled || Boolean(subscription)}
                onClick={() => setSelected(plan)}
              >
                {subscription ? t("plans.subscribed") : t("plans.subscribe")}
              </Button>
            </Card>
          );
        })}
      </SimpleGrid>

      {selected && (
        <CheckoutModal
          organizationId={organizationId}
          slug={slug}
          plan={selected}
          replaces={replacedBy(selected)}
          onClose={() => setSelected(null)}
        />
      )}
    </>
  );
};

export default PlansTab;
