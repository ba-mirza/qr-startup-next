import { Alert, Badge, Card, Group, Stack, Text, ThemeIcon, Title } from "@mantine/core";
import { Clock, ScanLine } from "lucide-react";
import { getFormatter, getTranslations } from "next-intl/server";

import { createServerSupabase } from "@/shared/api/supabase/server";
import type { ModuleStaffPageProps } from "@/shared/lib/module-contract";

import { attendanceApi } from "../../api/attendance";
import { formatDuration, formatTime } from "../../model/format";
import type { AttendanceMyShifts } from "../../model/types";
import styles from "./AttendanceStaff.module.sass";

// Экран сотрудника: статус смены и последние смены. Отметка — сканом QR точки камерой.
const AttendanceStaff = async ({ staff }: ModuleStaffPageProps) => {
  const t = await getTranslations("attendance.staff");
  const tShift = await getTranslations("attendance.shift");
  const format = await getFormatter();

  let data: AttendanceMyShifts | null = null;
  try {
    data = await attendanceApi.myShifts(await createServerSupabase(), staff.organization.id);
  } catch {
    data = null;
  }
  if (!data) return <Alert color="red">{t("error")}</Alert>;

  const { timezone, shifts } = data;
  const time = (iso: string) => formatTime(format, iso, timezone);
  const day = (iso: string) =>
    format.dateTime(new Date(iso), { day: "numeric", month: "short", timeZone: timezone });
  const open = shifts.find((shift) => shift.checkOutAt === null);
  const closed = shifts.filter((shift) => shift.checkOutAt !== null);

  return (
    <Stack gap="lg">
      <Card withBorder radius="lg" padding="xl">
        <Stack align="center" gap="sm" ta="center">
          <ThemeIcon size={64} radius="xl" variant="light" color={open ? "green" : "gray"}>
            {open ? <Clock size={32} /> : <ScanLine size={32} />}
          </ThemeIcon>
          <Title order={1} size="h3">
            {open ? t("onShift") : t("offShift")}
          </Title>
          {open && (
            <Text fw={500}>
              {t("onShiftSince", { time: time(open.checkInAt), point: open.checkInPointName })}
            </Text>
          )}
          <Text c="dimmed">{t("scanHint")}</Text>
          <Text c="dimmed" size="sm">
            {t("browserHint")}
          </Text>
        </Stack>
      </Card>

      <Stack gap="xs">
        <Title order={2} size="h5">
          {t("recent")}
        </Title>
        {closed.length === 0 && <Text c="dimmed">{t("empty")}</Text>}
        {closed.map((shift) => (
          <Card key={shift.id} withBorder radius="md" padding="sm">
            <Group justify="space-between" wrap="nowrap" gap="sm">
              <Stack gap={0} miw={0}>
                <Text fw={500}>
                  {day(shift.checkInAt)} ·{" "}
                  {tShift("range", {
                    from: time(shift.checkInAt),
                    to: time(shift.checkOutAt ?? shift.checkInAt),
                  })}
                </Text>
                <Text size="sm" c="dimmed" truncate>
                  {shift.checkInPointName}
                </Text>
              </Stack>
              {shift.autoClosed ? (
                <Badge color="yellow" variant="light">
                  {t("autoClosed")}
                </Badge>
              ) : (
                <Text size="sm" c="dimmed" className={styles.duration}>
                  {formatDuration(tShift, shift.checkInAt, shift.checkOutAt ?? shift.checkInAt)}
                </Text>
              )}
            </Group>
          </Card>
        ))}
      </Stack>
    </Stack>
  );
};

export default AttendanceStaff;
