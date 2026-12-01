"use client";

import { Stack, Text } from "@mantine/core";
import { useTranslations } from "next-intl";

import { StaffManager } from "@/features/manage-staff";
import { ModuleKey } from "@/shared/config/site";
import { StaffSecretKind } from "@/shared/config/staff";
import type { ModulePageProps } from "@/shared/lib/module-contract";

// Доступы сотрудников: общий компонент ядра, пароль, без привязки к точке.
const AttendanceEmployees = ({ organization }: ModulePageProps) => {
  const t = useTranslations("attendance.employees");

  return (
    <Stack gap="lg" maw={640}>
      <Text c="dimmed">{t("subtitle")}</Text>
      <StaffManager
        organizationId={organization.id}
        organizationSlug={organization.slug}
        module={ModuleKey.Attendance}
        secretKind={StaffSecretKind.Password}
        needsPoint={false}
      />
    </Stack>
  );
};

export default AttendanceEmployees;
