import { Alert, Card, Stack, Text, Title } from "@mantine/core";
import { ScanLine } from "lucide-react";
import { useTranslations } from "next-intl";

// Экран сотрудника после входа. Отметка — сканом QR точки (публичная страница модуля).
const AttendanceStaff = () => {
  const t = useTranslations("attendance.staff");

  return (
    <Card withBorder radius="lg" padding="xl">
      <Stack align="center" gap="md" ta="center">
        <ScanLine size={48} color="var(--mantine-color-brand-6)" />
        <Title order={1} size="h3">
          {t("title")}
        </Title>
        <Text c="dimmed">{t("text")}</Text>
        <Alert color="gray" w="100%">
          {t("soon")}
        </Alert>
      </Stack>
    </Card>
  );
};

export default AttendanceStaff;
