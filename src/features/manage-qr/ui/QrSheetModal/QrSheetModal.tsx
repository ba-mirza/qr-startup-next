"use client";

import { Button, Group, Modal, Stack, Text, Title } from "@mantine/core";
import { useClipboard } from "@mantine/hooks";
import { Copy, Printer } from "lucide-react";
import { useTranslations } from "next-intl";
import { QRCodeSVG } from "qrcode.react";

import type { QrCode } from "@/entities/qr";

import styles from "./QrSheetModal.module.sass";

type Props = {
  qr: QrCode | null;
  pointName: string;
  purposeLabel: string;
  onClose: () => void;
};

// QR для показа и печати. При печати остаётся только лист (data-print-root, globals.sass).
const QrSheetModal = ({ qr, pointName, purposeLabel, onClose }: Props) => {
  const t = useTranslations("dashboard.qr");
  const clipboard = useClipboard({ timeout: 2000 });

  // Содержимое модалки рендерится только в браузере и только открытой: origin доступен.
  const url = qr ? `${window.location.origin}/q/${qr.token}` : "";

  return (
    <Modal opened={Boolean(qr)} onClose={onClose} centered size="md" title={purposeLabel}>
      {qr && (
        <Stack gap="lg">
          <div className={styles.sheet} data-print-root>
            <Title order={2} className={styles.sheet__title}>
              {qr.label ?? pointName}
            </Title>
            {qr.label && <Text className={styles.sheet__point}>{pointName}</Text>}
            <QRCodeSVG value={url} size={256} marginSize={2} className={styles.sheet__code} />
            <Text className={styles.sheet__hint}>{t("scanHint")}</Text>
            <Text className={styles.sheet__purpose}>{purposeLabel}</Text>
          </div>
          <Group grow>
            <Button leftSection={<Printer size={18} />} onClick={() => window.print()}>
              {t("print")}
            </Button>
            <Button
              variant="light"
              leftSection={<Copy size={18} />}
              onClick={() => clipboard.copy(url)}
            >
              {clipboard.copied ? t("copied") : t("copyLink")}
            </Button>
          </Group>
        </Stack>
      )}
    </Modal>
  );
};

export default QrSheetModal;
