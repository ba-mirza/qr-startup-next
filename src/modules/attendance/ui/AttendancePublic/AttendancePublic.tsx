import { Alert, Card, Container, Stack, Text, ThemeIcon, Title } from "@mantine/core";
import { CircleAlert, CircleCheck, Info, LogIn, LogOut } from "lucide-react";
import { getFormatter, getTranslations } from "next-intl/server";

import { createServerSupabase } from "@/shared/api/supabase/server";
import type { ModulePublicPageProps } from "@/shared/lib/module-contract";
import LinkButton from "@/shared/ui/LinkButton";

import { attendanceApi } from "../../api/attendance";
import { formatDuration, formatTime } from "../../model/format";
import styles from "./AttendancePublic.module.sass";

// Страница скана QR точки: открытие уже и есть отметка, кнопок нет.
const AttendancePublic = async ({ token }: ModulePublicPageProps) => {
  const t = await getTranslations("attendance.public");
  const tShift = await getTranslations("attendance.shift");
  const format = await getFormatter();
  const result = await attendanceApi.scan(await createServerSupabase(), token);

  if (!result.ok) {
    const signIn = result.error === "notSignedIn" && result.organizationSlug;
    return (
      <Container size="xs" py="xl">
        <Card withBorder radius="lg" padding="xl">
          <Stack align="center" gap="md" ta="center">
            <ThemeIcon size={64} radius="xl" variant="light" color={signIn ? "brand" : "red"}>
              {signIn ? <LogIn size={32} /> : <CircleAlert size={32} />}
            </ThemeIcon>
            {signIn && (
              <Title order={1} size="h3">
                {t("errors.notSignedInTitle")}
              </Title>
            )}
            <Text c="dimmed">{t(`errors.${result.error}`)}</Text>
            {signIn && (
              <LinkButton href={`/s/${result.organizationSlug}`} size="md" fullWidth>
                {t("errors.signIn")}
              </LinkButton>
            )}
          </Stack>
        </Card>
      </Container>
    );
  }

  const time = (iso: string) => formatTime(format, iso, result.timezone);
  const isRepeat = result.action === "already_in" || result.action === "already_out";
  const isOut = result.action === "check_out" || result.action === "already_out";
  const markedAt = isOut && result.checkOutAt ? result.checkOutAt : result.checkInAt;

  return (
    <Container size="xs" py="xl">
      <Card withBorder radius="lg" padding="xl">
        <Stack align="center" gap="sm" ta="center">
          <ThemeIcon
            size={72}
            radius="xl"
            variant="light"
            color={isRepeat ? "gray" : isOut ? "blue" : "green"}
          >
            {isRepeat ? (
              <Info size={36} />
            ) : isOut ? (
              <LogOut size={36} />
            ) : (
              <CircleCheck size={36} />
            )}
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
          {isRepeat && (
            <Alert color="gray" w="100%" ta="left">
              {t("repeatHint")}
            </Alert>
          )}
        </Stack>
      </Card>
    </Container>
  );
};

export default AttendancePublic;
