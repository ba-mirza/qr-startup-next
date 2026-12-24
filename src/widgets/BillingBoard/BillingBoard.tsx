"use client";

import { Alert, Stack, Tabs, Text, Title } from "@mantine/core";
import { useTranslations } from "next-intl";

import { useOrganizationQuery } from "@/entities/organization";
import { PaymentReturn } from "@/shared/config/billing";

import InvoicesTab from "./ui/InvoicesTab";
import PlansTab from "./ui/PlansTab";
import SubscriptionsTab from "./ui/SubscriptionsTab";

const BillingTab = {
  Plans: "plans",
  Subscriptions: "subscriptions",
  Invoices: "invoices",
} as const;

type Props = { slug: string; payment: PaymentReturn | null; enabled: boolean };

// Подписка организации: тарифы, оформленные подписки и история счетов.
const BillingBoard = ({ slug, payment, enabled }: Props) => {
  const t = useTranslations("billing");
  const { data: organization } = useOrganizationQuery(slug);
  const organizationId = organization?.id ?? "";

  return (
    <Stack gap="lg" maw={1080}>
      <div>
        <Title order={1} size="h2" mb={4}>
          {t("title")}
        </Title>
        <Text c="dimmed">{t("subtitle")}</Text>
      </div>
      {payment === PaymentReturn.Success && <Alert color="green">{t("return.success")}</Alert>}
      {payment === PaymentReturn.Failed && <Alert color="red">{t("return.failed")}</Alert>}
      {!enabled && <Alert color="yellow">{t("errors.unavailable")}</Alert>}

      {/* После оплаты владелец смотрит, что подписка появилась. */}
      <Tabs defaultValue={payment ? BillingTab.Subscriptions : BillingTab.Plans} keepMounted={false}>
        <Tabs.List mb="lg">
          <Tabs.Tab value={BillingTab.Plans}>{t("tabs.plans")}</Tabs.Tab>
          <Tabs.Tab value={BillingTab.Subscriptions}>{t("tabs.subscriptions")}</Tabs.Tab>
          <Tabs.Tab value={BillingTab.Invoices}>{t("tabs.invoices")}</Tabs.Tab>
        </Tabs.List>
        <Tabs.Panel value={BillingTab.Plans}>
          <PlansTab organizationId={organizationId} slug={slug} enabled={enabled} />
        </Tabs.Panel>
        <Tabs.Panel value={BillingTab.Subscriptions}>
          <SubscriptionsTab organizationId={organizationId} slug={slug} enabled={enabled} />
        </Tabs.Panel>
        <Tabs.Panel value={BillingTab.Invoices}>
          <InvoicesTab organizationId={organizationId} />
        </Tabs.Panel>
      </Tabs>
    </Stack>
  );
};

export default BillingBoard;
