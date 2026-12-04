"use client";
import { Alert, Button, Card, Loader, Stack, Text, Title } from "@mantine/core";
import { useFormatter, useTranslations } from "next-intl";
import type { ModulePageProps } from "@/shared/lib/module-contract";
import { errorKey } from "../../api/menu";
import { useCalls, useClose } from "../../api/menu.queries";
import styles from "./MenuCalls.module.sass";
const MenuCalls = ({ organization }: ModulePageProps) => {
  const calls = useCalls(organization.id);
  const close = useClose(organization.id);
  const t = useTranslations("menu");
  const fmt = useFormatter();
  if (calls.isPending) return <Loader />;
  if (calls.isError)
    return (
      <Alert color="red">
        {t(`errors.${errorKey(calls.error)}`)}{" "}
        <Button variant="subtle" onClick={() => calls.refetch()}>
          {t("retry")}
        </Button>
      </Alert>
    );
  return (
    <Stack>
      <Title order={1} size="h2">
        {t("calls.title")}
      </Title>
      {close.isError && <Alert color="red">{t(`errors.${errorKey(close.error)}`)}</Alert>}
      {calls.data.length === 0 && <Text c="dimmed">{t("calls.empty")}</Text>}
      <Stack component="ul" className={styles.calls}>
        {calls.data.map((c) => (
          <Card component="li" key={c.id} withBorder>
            <Stack gap="xs">
              <Text fw={600}>{c.table ?? t("calls.unnamed", { code: c.qrId.slice(0, 8) })}</Text>
              <Text size="sm" c="dimmed">
                {c.point} ·{" "}
                {fmt.dateTime(new Date(c.createdAt), { dateStyle: "short", timeStyle: "short" })}
              </Text>
              <Button
                variant="light"
                loading={close.isPending && close.variables === c.id}
                disabled={close.isPending}
                onClick={() => close.mutate(c.id)}
              >
                {t("calls.close")}
              </Button>
            </Stack>
          </Card>
        ))}
      </Stack>
    </Stack>
  );
};
export default MenuCalls;
