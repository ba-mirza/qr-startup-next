"use client";

import { Stack, Text, ThemeIcon, Title } from "@mantine/core";
import { CircleAlert, LogIn } from "lucide-react";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";

import LinkButton from "@/shared/ui/LinkButton";

import type { AttendanceScanFailure } from "../../model/types";

type Props = Pick<AttendanceScanFailure, "error" | "organizationSlug"> & { action?: ReactNode };

const ScanErrorCard = ({ error, organizationSlug, action }: Props) => {
  const t = useTranslations("attendance.public.errors");
  const signIn = error === "notSignedIn" && organizationSlug;

  return (
    <Stack align="center" gap="md" ta="center">
      <ThemeIcon size={64} radius="xl" variant="light" color={signIn ? "brand" : "red"}>
        {signIn ? <LogIn size={32} /> : <CircleAlert size={32} />}
      </ThemeIcon>
      {signIn && (
        <Title order={1} size="h3">
          {t("notSignedInTitle")}
        </Title>
      )}
      <Text c="dimmed">{t(error)}</Text>
      {signIn && (
        <LinkButton href={`/s/${organizationSlug}`} size="md" fullWidth>
          {t("signIn")}
        </LinkButton>
      )}
      {action}
    </Stack>
  );
};

export default ScanErrorCard;
