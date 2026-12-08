"use client";
import { Alert, Button, Card, Container, Group, Loader, Stack, Text, Title } from "@mantine/core";
import { BellRing } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import type { ModulePublicPageProps } from "@/shared/lib/module-contract";
import { errorKey } from "../../api/menu";
import { useCallWaiter, usePublicMenu } from "../../api/menu.queries";
import styles from "./MenuPublic.module.sass";

const MenuPublic = ({ token }: ModulePublicPageProps) => {
  const menu = usePublicMenu(token);
  const call = useCallWaiter(token);
  const t = useTranslations("menu");
  const fmt = useFormatter();
  return (
    <Container size="xs" py="lg" className={styles.menu}>
      {menu.isPending ? (
        <Loader />
      ) : menu.isError ? (
        <Alert color="red">
          {t(`errors.${errorKey(menu.error)}`)}{" "}
          <Button variant="subtle" onClick={() => menu.refetch()}>
            {t("retry")}
          </Button>
        </Alert>
      ) : (
        <Stack gap="lg">
          <div>
            <Text c="dimmed">{[menu.data.point, menu.data.table].filter(Boolean).join(" · ")}</Text>
            <Title>{t("public.title")}</Title>
          </div>
          {!menu.data.categories.length && <Text c="dimmed">{t("public.empty")}</Text>}
          {menu.data.categories.map((c) => (
            <Stack key={c.name} gap="xs">
              <Title order={2} size="h3">
                {c.name}
              </Title>
              <Card withBorder>
                {c.items.map((i, index) => (
                  <Group
                    key={index}
                    justify="space-between"
                    wrap="nowrap"
                    className={styles.menu__dish}
                  >
                    <Text>{i.name}</Text>
                    <Text fw={600} className={styles.menu__price}>
                      {fmt.number(i.price, { style: "currency", currency: "KZT" })}
                    </Text>
                  </Group>
                ))}
              </Card>
            </Stack>
          ))}
          <Stack className={styles.menu__call} gap="xs">
            {call.isSuccess && <Text role="status">{t("public.sent")}</Text>}
            {call.isError && <Alert color="red">{t(`errors.${errorKey(call.error)}`)}</Alert>}
            <Button
              size="md"
              leftSection={<BellRing size={18} />}
              loading={call.isPending}
              onClick={() => call.mutate()}
            >
              {t("public.call")}
            </Button>
          </Stack>
        </Stack>
      )}
    </Container>
  );
};
export default MenuPublic;
