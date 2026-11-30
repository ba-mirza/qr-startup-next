"use client";

import { Button, Container, Group, Stack, Text } from "@mantine/core";
import { LogOut } from "lucide-react";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";

import { useStaffSignOutMutation, type StaffMe } from "@/entities/staff";
import { useRouter } from "@/i18n/navigation";
import Logo from "@/shared/ui/Logo";

import styles from "./StaffShell.module.sass";

type Props = { staff: StaffMe; children: ReactNode };

// Экран персонала: только своё — без кабинета, меню и чужих модулей.
const StaffShell = ({ staff, children }: Props) => {
  const t = useTranslations("staff.shell");
  const router = useRouter();
  const signOut = useStaffSignOutMutation();

  const handleSignOut = () =>
    signOut.mutate(undefined, {
      onSettled: () => {
        router.replace(`/s/${staff.organization.slug}`);
        router.refresh();
      },
    });

  return (
    <div className={styles.shell}>
      <header className={styles.shell__header}>
        <Container size="xs">
          <Group justify="space-between" wrap="nowrap" gap="sm">
            <Group gap="sm" wrap="nowrap" miw={0}>
              <Logo />
              <Stack gap={0} miw={0}>
                <Text fw={600} size="sm" truncate>
                  {staff.name}
                </Text>
                <Text size="xs" c="dimmed" truncate>
                  {staff.point
                    ? `${staff.organization.name} · ${t("point", { name: staff.point.name })}`
                    : staff.organization.name}
                </Text>
              </Stack>
            </Group>
            <Button
              variant="subtle"
              color="gray"
              size="xs"
              leftSection={<LogOut size={14} />}
              loading={signOut.isPending}
              onClick={handleSignOut}
            >
              {t("signOut")}
            </Button>
          </Group>
        </Container>
      </header>
      <Container size="xs" className={styles.shell__main}>
        {children}
      </Container>
    </div>
  );
};

export default StaffShell;
