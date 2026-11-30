"use client";

import { Button, Modal, Portal, Stack, Text, Title } from "@mantine/core";
import { useClipboard } from "@mantine/hooks";
import { Copy, Printer } from "lucide-react";
import { useTranslations } from "next-intl";
import { QRCodeSVG } from "qrcode.react";

import type { QrCode } from "@/entities/qr";
import { cn } from "@/shared/lib/cn";

import styles from "./QrSheetModal.module.sass";

type Props = {
  qr: QrCode | null;
  pointName: string;
  purposeLabel: string;
  onClose: () => void;
};

type SheetProps = { qr: QrCode; url: string; pointName: string; purposeLabel: string };

const Sheet = ({ qr, url, pointName, purposeLabel }: SheetProps) => {
  const t = useTranslations("dashboard.qr");
  return (
    <>
      <Title order={2} className={styles.sheet__title}>
        {qr.label ?? pointName}
      </Title>
      {qr.label && <Text className={styles.sheet__point}>{pointName}</Text>}
      <QRCodeSVG value={url} size={256} marginSize={2} className={styles.sheet__code} />
      <Text className={styles.sheet__hint}>{t("scanHint")}</Text>
      <Text className={styles.sheet__purpose}>{purposeLabel}</Text>
    </>
  );
};

// QR для показа и печати. Для печати лист рендерится отдельно, прямо в body (Portal):
// внутри модалки его обрезают её размеры и transform. Остальное скрывает globals.sass.
const QrSheetModal = ({ qr, pointName, purposeLabel, onClose }: Props) => {
  const t = useTranslations("dashboard.qr");
  const clipboard = useClipboard({ timeout: 2000 });

  // В кабинете модалка открывается только в браузере; на сервере origin пустой.
  const origin = typeof window === "undefined" ? "" : window.location.origin;
  const url = qr ? `${origin}/q/${qr.token}` : "";

  return (
    <Modal opened={Boolean(qr)} onClose={onClose} centered size="md" title={purposeLabel}>
      {qr && (
        <Stack gap="lg">
          <div className={styles.sheet}>
            <Sheet qr={qr} url={url} pointName={pointName} purposeLabel={purposeLabel} />
          </div>
          <Stack gap="sm">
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
          </Stack>
          <Portal reuseTargetNode={false}>
            <div className={cn(styles.sheet, styles["sheet--print"])} data-print-root>
              <Sheet qr={qr} url={url} pointName={pointName} purposeLabel={purposeLabel} />
            </div>
          </Portal>
        </Stack>
      )}
    </Modal>
  );
};

export default QrSheetModal;
