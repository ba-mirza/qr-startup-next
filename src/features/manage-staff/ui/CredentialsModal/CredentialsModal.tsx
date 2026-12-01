"use client";

import { Alert, Button, CopyButton, Group, Modal, Stack, Text } from "@mantine/core";
import { Check, Copy } from "lucide-react";
import { useTranslations } from "next-intl";

import type { StaffCredentials } from "@/entities/staff";
import { useOrigin } from "@/shared/lib/use-origin";
import { StaffSecretKind } from "@/shared/config/staff";

import styles from "./CredentialsModal.module.sass";

type Props = {
  credentials: StaffCredentials | null;
  secretKind: StaffSecretKind;
  organizationSlug: string;
  onClose: () => void;
};

// Секрет виден только здесь и только один раз: в базе лежит лишь хеш.
const CredentialsModal = ({ credentials, secretKind, organizationSlug, onClose }: Props) => {
  const t = useTranslations("staff.manager");
  const origin = useOrigin();
  const link = `${origin}/s/${organizationSlug}`;

  const rows = credentials
    ? [
        { label: t("credentials.link"), value: link },
        { label: t("credentials.login"), value: credentials.login },
        {
          label:
            secretKind === StaffSecretKind.Pin ? t("credentials.pin") : t("credentials.password"),
          value: credentials.secret,
        },
      ]
    : [];

  return (
    <Modal
      opened={Boolean(credentials)}
      onClose={onClose}
      title={t("credentials.title")}
      centered
      closeOnClickOutside={false}
    >
      <Stack gap="md">
        <Alert color="yellow">
          {secretKind === StaffSecretKind.Pin
            ? t("credentials.warningPin")
            : t("credentials.warning")}
        </Alert>
        {rows.map((row) => (
          <Group key={row.label} justify="space-between" wrap="nowrap" className={styles.row}>
            <Stack gap={0} miw={0}>
              <Text size="xs" c="dimmed">
                {row.label}
              </Text>
              <Text fw={600} className={styles.row__value}>
                {row.value}
              </Text>
            </Stack>
            <CopyButton value={row.value}>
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
        ))}
        <Button size="md" fullWidth onClick={onClose}>
          {t("credentials.done")}
        </Button>
      </Stack>
    </Modal>
  );
};

export default CredentialsModal;
