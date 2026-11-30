"use client";

import { Stack, Text, Title } from "@mantine/core";
import { useTranslations } from "next-intl";

import { StaffManager } from "@/features/manage-staff";
import type { ModulePageProps } from "@/shared/lib/module-contract";

// Доступы сотрудников: общий компонент ядра, пароль, без привязки к точке.
const AttendanceEmployees = ({ organization }: ModulePageProps) => {
  const t = useTranslations("attendance.employees");

  return (
    <Stack gap="lg" maw={640}>
      <div>
        <Title order={1} size="h2">
          {t("title")}
        </Title>
        <Text c="dimmed" mt={4}>
          {t("subtitle")}
        </Text>
      </div>
      <StaffManager
        organizationId={organization.id}
        organizationSlug={organization.slug}
        module="attendance"
        secretKind="password"
        needsPoint={false}
      />
    </Stack>
  );
};

export default AttendanceEmployees;
