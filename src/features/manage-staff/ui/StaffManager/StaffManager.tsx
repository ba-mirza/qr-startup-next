"use client";

import {
  ActionIcon,
  Badge,
  Button,
  Card,
  CopyButton,
  Group,
  Menu,
  Stack,
  Text,
} from "@mantine/core";
import { modals } from "@mantine/modals";
import { notifications } from "@mantine/notifications";
import { Check, Copy, EllipsisVertical, Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";

import { useOrganizationPointsQuery } from "@/entities/point";
import {
  StaffError,
  useResetStaffSecretMutation,
  useSetStaffActiveMutation,
  useStaffAccountsQuery,
  useUnlockStaffMutation,
  type StaffAccount,
  type StaffCredentials,
} from "@/entities/staff";
import type { ModuleKey } from "@/shared/config/site";
import { useOrigin } from "@/shared/lib/use-origin";
import { StaffSecretKind } from "@/shared/config/staff";

import CredentialsModal from "../CredentialsModal";
import StaffFormModal from "../StaffFormModal";
import styles from "./StaffManager.module.sass";

type Props = {
  organizationId: string;
  organizationSlug: string;
  module: ModuleKey;
  secretKind: StaffSecretKind;
  needsPoint: boolean;
};

// Доступы персонала модуля. Модуль встраивает на свою страницу («Сотрудники», «Кассы»).
const StaffManager = ({
  organizationId,
  organizationSlug,
  module,
  secretKind,
  needsPoint,
}: Props) => {
  const t = useTranslations("staff.manager");
  const { data: accounts = [] } = useStaffAccountsQuery(organizationId, module);
  const { data: points = [] } = useOrganizationPointsQuery(organizationId);
  const resetSecret = useResetStaffSecretMutation(organizationId, module);
  const unlock = useUnlockStaffMutation(organizationId, module);
  const setActive = useSetStaffActiveMutation(organizationId, module);
  const [creating, setCreating] = useState(false);
  const [credentials, setCredentials] = useState<StaffCredentials | null>(null);

  const origin = useOrigin();
  const signInLink = `${origin}/s/${organizationSlug}`;
  const pointName = (id: string | null) => points.find((point) => point.id === id)?.name;
  const isLocked = (account: StaffAccount) =>
    account.lockedUntil !== null && new Date(account.lockedUntil) > new Date();

  const showError = (error: Error) =>
    notifications.show({
      color: "red",
      message: t(`errors.${error instanceof StaffError ? error.key : "unknown"}`),
    });

  const askReset = (account: StaffAccount) =>
    modals.openConfirmModal({
      title: t("resetConfirm.title", { kind: t(`resetConfirm.${account.secretKind}`) }),
      children: <Text size="sm">{t("resetConfirm.text", { name: account.name })}</Text>,
      labels: { confirm: t("resetConfirm.confirm"), cancel: t("resetConfirm.cancel") },
      onConfirm: () =>
        resetSecret.mutate(account, { onSuccess: setCredentials, onError: showError }),
    });

  const toggleActive = (account: StaffAccount) => {
    if (!account.isActive) {
      setActive.mutate({ id: account.id, isActive: true }, { onError: showError });
      return;
    }
    modals.openConfirmModal({
      title: t("deactivateConfirm.title", { name: account.name }),
      children: <Text size="sm">{t("deactivateConfirm.text")}</Text>,
      labels: { confirm: t("deactivateConfirm.confirm"), cancel: t("deactivateConfirm.cancel") },
      confirmProps: { color: "red" },
      onConfirm: () =>
        setActive.mutate({ id: account.id, isActive: false }, { onError: showError }),
    });
  };

  return (
    <Stack gap="md">
      <Card withBorder radius="md" padding="sm">
        <Group justify="space-between" wrap="nowrap" gap="sm">
          <Stack gap={0} miw={0}>
            <Text size="xs" c="dimmed">
              {t("signInLink")}
            </Text>
            <Text size="sm" fw={500} truncate>
              {signInLink}
            </Text>
          </Stack>
          <CopyButton value={signInLink}>
            {({ copied, copy }) => (
              <Button
                size="xs"
                variant="light"
                onClick={copy}
                leftSection={copied ? <Check size={14} /> : <Copy size={14} />}
              >
                {copied ? t("copied") : t("copy")}
              </Button>
            )}
          </CopyButton>
        </Group>
      </Card>

      {accounts.length === 0 && <Text c="dimmed">{t("empty")}</Text>}

      {accounts.map((account) => (
        <Card
          key={account.id}
          withBorder
          radius="md"
          padding="md"
          className={account.isActive ? undefined : styles["manager__item--inactive"]}
        >
          <Group justify="space-between" wrap="nowrap" gap="sm">
            <Stack gap={2} miw={0}>
              <Group gap="xs">
                <Text fw={600} truncate>
                  {account.name}
                </Text>
                {isLocked(account) && (
                  <Badge color="red" variant="light">
                    {t("locked")}
                  </Badge>
                )}
                {!account.isActive && (
                  <Badge color="gray" variant="outline">
                    {t("inactive")}
                  </Badge>
                )}
              </Group>
              <Text size="sm" c="dimmed" truncate>
                {[account.login, pointName(account.pointId)].filter(Boolean).join(" · ")}
              </Text>
            </Stack>
            <Menu position="bottom-end" withinPortal>
              <Menu.Target>
                <ActionIcon variant="subtle" color="gray" aria-label={t("actions")}>
                  <EllipsisVertical size={18} />
                </ActionIcon>
              </Menu.Target>
              <Menu.Dropdown>
                {account.isActive && (
                  <Menu.Item onClick={() => askReset(account)}>
                    {account.secretKind === StaffSecretKind.Pin
                      ? t("resetPin")
                      : t("resetPassword")}
                  </Menu.Item>
                )}
                {isLocked(account) && (
                  <Menu.Item
                    onClick={() =>
                      unlock.mutate(account.id, {
                        onSuccess: () =>
                          notifications.show({ color: "green", message: t("unlocked") }),
                        onError: showError,
                      })
                    }
                  >
                    {t("unlock")}
                  </Menu.Item>
                )}
                <Menu.Item
                  color={account.isActive ? "red" : undefined}
                  onClick={() => toggleActive(account)}
                >
                  {account.isActive ? t("deactivate") : t("activate")}
                </Menu.Item>
              </Menu.Dropdown>
            </Menu>
          </Group>
        </Card>
      ))}

      <Button
        leftSection={<Plus size={18} />}
        onClick={() => setCreating(true)}
        className={styles.manager__add}
      >
        {t("add")}
      </Button>

      <StaffFormModal
        organizationId={organizationId}
        module={module}
        secretKind={secretKind}
        needsPoint={needsPoint}
        points={points}
        opened={creating}
        onClose={() => setCreating(false)}
        onCreated={setCredentials}
      />
      <CredentialsModal
        credentials={credentials}
        secretKind={secretKind}
        organizationSlug={organizationSlug}
        onClose={() => setCredentials(null)}
      />
    </Stack>
  );
};

export default StaffManager;
