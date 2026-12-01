"use client";

import { Alert, Stack, Text, ThemeIcon, Title } from "@mantine/core";
import { CircleCheck, Info, LogOut } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";

import { formatDuration, formatTime } from "../../model/format";
import type { AttendanceScanSuccess } from "../../model/types";
import styles from "./ScanResultCard.module.sass";

type Props = { result: AttendanceScanSuccess };

const ScanResultCard = ({ result }: Props) => {
  const t = useTranslations("attendance.public");
  const tShift = useTranslations("attendance.shift");
  const format = useFormatter();

  const time = (iso: string) => formatTime(format, iso, result.timezone);
  const isRepeat = result.action === "already_in" || result.action === "already_out";
  const isOut = result.action === "check_out" || result.action === "already_out";
  const markedAt = isOut && result.checkOutAt ? result.checkOutAt : result.checkInAt;

  return (
    <Stack align="center" gap="sm" ta="center">
      <ThemeIcon
        size={72}
        radius="xl"
        variant="light"
        color={isRepeat ? "gray" : isOut ? "blue" : "green"}
      >
        {isRepeat ? <Info size={36} /> : isOut ? <LogOut size={36} /> : <CircleCheck size={36} />}
      </ThemeIcon>
      {isRepeat ? (
        <Title order={1} size="h3">
          {t(result.action, { time: time(markedAt) })}
        </Title>
      ) : (
        <>
          <Title order={1} size="h3">
            {t(result.action)}
          </Title>
          <Text className={styles.time}>{time(markedAt)}</Text>
        </>
      )}
      <Text fw={500}>
        {result.staffName} · {result.pointName}
      </Text>
      {isOut && result.checkOutAt && (
        <Text c="dimmed">
          {t("shiftDuration", {
            duration: formatDuration(tShift, result.checkInAt, result.checkOutAt),
          })}
        </Text>
      )}
      {result.geo?.status === "far" && (
        <Alert color="yellow" w="100%" ta="left">
          {t("geoFar", { distance: result.geo.distanceM ?? 0 })}
        </Alert>
      )}
      {result.geo?.status === "no_point_location" && (
        <Alert color="gray" w="100%" ta="left">
          {t("geoNoPoint")}
        </Alert>
      )}
      {isRepeat && (
        <Alert color="gray" w="100%" ta="left">
          {t("repeatHint")}
        </Alert>
      )}
    </Stack>
  );
};

export default ScanResultCard;
