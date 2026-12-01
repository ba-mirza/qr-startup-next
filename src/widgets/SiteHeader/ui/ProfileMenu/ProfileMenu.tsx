"use client";

import { Avatar, Badge, Button, Group, Menu, Stack, Text, UnstyledButton } from "@mantine/core";
import { ChevronDown, LayoutDashboard, LogOut, Settings } from "lucide-react";
import { useTranslations } from "next-intl";

import { useSignOutMutation } from "@/features/auth";
import { Link, useRouter } from "@/i18n/navigation";
import LinkButton from "@/shared/ui/LinkButton";

import styles from "./ProfileMenu.module.sass";

type Props = { email: string; stacked?: boolean; onNavigate?: () => void };

// Профиль владельца в шапке сайта: кабинет, настройки (страница позже), выход.
const ProfileMenu = ({ email, stacked = false, onNavigate }: Props) => {
  const t = useTranslations("header.profile");
  const router = useRouter();
  const signOut = useSignOutMutation();
  const initial = email.charAt(0).toUpperCase();

  const handleSignOut = () =>
    signOut.mutate(undefined, {
      onSuccess: () => {
        onNavigate?.();
        router.refresh();
      },
    });

  // В мобильном меню (Drawer) — кнопки списком, без выпадающего меню.
  if (stacked) {
    return (
      <Stack gap="xs">
        <Group gap="sm" wrap="nowrap">
          <Avatar color="brand" radius="xl">
            {initial}
          </Avatar>
          <Text size="sm" fw={500} truncate>
            {email}
          </Text>
        </Group>
        <LinkButton
          href="/dashboard"
          fullWidth
          leftSection={<LayoutDashboard size={16} />}
          onClick={onNavigate}
        >
          {t("dashboard")}
        </LinkButton>
        <Button
          variant="default"
          fullWidth
          disabled
          leftSection={<Settings size={16} />}
          rightSection={
            <Badge size="xs" variant="light">
              {t("soon")}
            </Badge>
          }
        >
          {t("settings")}
        </Button>
        <Button
          variant="subtle"
          color="gray"
          fullWidth
          leftSection={<LogOut size={16} />}
          loading={signOut.isPending}
          onClick={handleSignOut}
        >
          {t("signOut")}
        </Button>
      </Stack>
    );
  }

  return (
    <Menu position="bottom-end" width={240} withinPortal>
      <Menu.Target>
        <UnstyledButton className={styles.profile} aria-label={t("open")}>
          <Avatar color="brand" radius="xl" size={32}>
            {initial}
          </Avatar>
          <ChevronDown size={16} className={styles.profile__chevron} />
        </UnstyledButton>
      </Menu.Target>
      <Menu.Dropdown>
        <Menu.Label className={styles.profile__email}>{email}</Menu.Label>
        <Menu.Item component={Link} href="/dashboard" leftSection={<LayoutDashboard size={16} />}>
          {t("dashboard")}
        </Menu.Item>
        <Menu.Item
          disabled
          leftSection={<Settings size={16} />}
          rightSection={
            <Badge size="xs" variant="light">
              {t("soon")}
            </Badge>
          }
        >
          {t("settings")}
        </Menu.Item>
        <Menu.Divider />
        <Menu.Item leftSection={<LogOut size={16} />} onClick={handleSignOut}>
          {t("signOut")}
        </Menu.Item>
      </Menu.Dropdown>
    </Menu>
  );
};

export default ProfileMenu;
