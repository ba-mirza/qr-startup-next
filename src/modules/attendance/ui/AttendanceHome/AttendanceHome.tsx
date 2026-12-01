"use client";

import {
  ActionIcon,
  Alert,
  Avatar,
  Badge,
  Button,
  Card,
  Group,
  Image,
  Loader,
  Modal,
  Stack,
  UnstyledButton,
  Text,
  Title,
  Tooltip,
} from "@mantine/core";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useState } from "react";

import type { ModulePageProps } from "@/shared/lib/module-contract";

import { useAttendanceJournalQuery, useSelfieUrlsQuery } from "../../api/attendance.queries";
import { formatDuration, formatTime, shiftDay } from "../../model/format";
import type { AttendanceGeo, AttendanceJournalShift } from "../../model/types";
import styles from "./AttendanceHome.module.sass";

// Журнал смен за день по часам организации. null — сегодня (день определяет база).
const AttendanceHome = ({ organization }: ModulePageProps) => {
  const t = useTranslations("attendance.home");
  const tShift = useTranslations("attendance.shift");
  const format = useFormatter();
  const [day, setDay] = useState<string | null>(null);
  const { data, isPending, isError, isFetching } = useAttendanceJournalQuery(organization.id, day);
  const selfiePaths = (data?.shifts ?? []).flatMap((shift) =>
    shift.checkInSelfiePath ? [shift.checkInSelfiePath] : [],
  );
  const { data: selfieUrls = {} } = useSelfieUrlsQuery(selfiePaths);
  const [opened, setOpened] = useState<AttendanceJournalShift | null>(null);

  if (isPending) return <Loader />;
  if (isError) return <Alert color="red">{t("error")}</Alert>;

  const { timezone, shifts, today } = data;
  const isToday = data.day === today;
  const time = (iso: string) => formatTime(format, iso, timezone);
  const dayLabel = format.dateTime(new Date(`${data.day}T12:00:00Z`), {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  });
  const goTo = (next: string) => setDay(next === today ? null : next);
  const onShift = shifts.filter((shift) => shift.checkOutAt === null).length;

  const geoBadge = (geo: AttendanceGeo, when: string) => {
    if (geo?.status === "far") {
      return (
        <Badge color="red" variant="light">
          {t("geoFar", { when, distance: geo.distanceM ?? 0 })}
        </Badge>
      );
    }
    if (geo?.status === "no_point_location") {
      return (
        <Badge color="gray" variant="light">
          {t("geoNoPoint", { when })}
        </Badge>
      );
    }
    return null;
  };

  const describe = (shift: AttendanceJournalShift) =>
    shift.checkOutAt
      ? tShift("range", { from: time(shift.checkInAt), to: time(shift.checkOutAt) })
      : tShift("since", { from: time(shift.checkInAt) });

  return (
    <Stack gap="lg" maw={720}>
      <Title order={1} size="h2">
        {t("title")}
      </Title>

      <Group justify="space-between" wrap="nowrap" gap="xs">
        <ActionIcon
          variant="default"
          size="lg"
          aria-label={t("prevDay")}
          onClick={() => goTo(shiftDay(data.day, -1))}
        >
          <ChevronLeft size={18} />
        </ActionIcon>
        <Stack gap={0} align="center" miw={0}>
          <Text fw={600} className={styles.journal__day}>
            {dayLabel}
          </Text>
          {isFetching ? (
            <Loader size="xs" />
          ) : (
            !isToday && (
              <Button variant="subtle" size="compact-xs" onClick={() => setDay(null)}>
                {t("today")}
              </Button>
            )
          )}
        </Stack>
        <ActionIcon
          variant="default"
          size="lg"
          aria-label={t("nextDay")}
          disabled={isToday}
          onClick={() => goTo(shiftDay(data.day, 1))}
        >
          <ChevronRight size={18} />
        </ActionIcon>
      </Group>

      <Group gap="xs">
        {isToday && (
          <Badge color="green" variant="light" size="lg">
            {t("onShift", { count: onShift })}
          </Badge>
        )}
        <Badge color="gray" variant="light" size="lg">
          {t("shifts", { count: shifts.length })}
        </Badge>
      </Group>

      {shifts.length === 0 ? (
        <Stack gap={4}>
          <Text fw={500}>{t("empty")}</Text>
          <Text c="dimmed" size="sm">
            {t("emptyHint")}
          </Text>
        </Stack>
      ) : (
        <Stack gap="xs">
          {shifts.map((shift) => (
            <Card key={shift.id} withBorder radius="md" padding="md">
              <Group justify="space-between" wrap="nowrap" gap="sm" align="flex-start">
                {shift.checkInSelfiePath && (
                  <UnstyledButton aria-label={t("selfie")} onClick={() => setOpened(shift)}>
                    <Avatar src={selfieUrls[shift.checkInSelfiePath]} size={48} radius="md" />
                  </UnstyledButton>
                )}
                <Stack gap={2} miw={0} className={styles.journal__info}>
                  <Text fw={600} truncate>
                    {shift.staffName}
                  </Text>
                  <Text size="sm" className={styles.journal__time}>
                    {describe(shift)}
                  </Text>
                  <Text size="xs" c="dimmed" truncate>
                    {shift.checkOutPointName && shift.checkOutPointName !== shift.checkInPointName
                      ? `${shift.checkInPointName}, ${t("pointChanged", { point: shift.checkOutPointName })}`
                      : shift.checkInPointName}
                  </Text>
                  {(shift.checkInGeo?.status === "far" ||
                    shift.checkInGeo?.status === "no_point_location" ||
                    shift.checkOutGeo?.status === "far") && (
                    <Group gap={4} mt={4}>
                      {geoBadge(shift.checkInGeo, t("geoIn"))}
                      {shift.checkOutGeo?.status === "far" &&
                        geoBadge(shift.checkOutGeo, t("geoOut"))}
                    </Group>
                  )}
                </Stack>
                <Stack gap={4} align="flex-end">
                  {shift.checkOutAt === null && (
                    <Badge color="green" variant="light">
                      {t("inProgress")}
                    </Badge>
                  )}
                  {shift.checkOutAt !== null && shift.autoClosed && (
                    <Tooltip
                      label={t("autoClosedHint")}
                      multiline
                      w={240}
                      events={{ hover: true, focus: true, touch: true }}
                    >
                      <Badge color="yellow" variant="light">
                        {t("autoClosed")}
                      </Badge>
                    </Tooltip>
                  )}
                  {shift.checkOutAt !== null && !shift.autoClosed && (
                    <Text size="sm" c="dimmed" className={styles.journal__duration}>
                      {formatDuration(tShift, shift.checkInAt, shift.checkOutAt)}
                    </Text>
                  )}
                </Stack>
              </Group>
            </Card>
          ))}
        </Stack>
      )}

      <Modal
        opened={opened !== null}
        onClose={() => setOpened(null)}
        centered
        title={opened && t("selfieTitle", { name: opened.staffName, time: time(opened.checkInAt) })}
      >
        {opened?.checkInSelfiePath && (
          <Image src={selfieUrls[opened.checkInSelfiePath]} alt="" radius="md" />
        )}
      </Modal>
    </Stack>
  );
};

export default AttendanceHome;
