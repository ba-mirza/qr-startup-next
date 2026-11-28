"use client";

import { Alert, Anchor, Button, List, Stack, Text } from "@mantine/core";
import { MailCheck } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";

import { Link } from "@/i18n/navigation";

import { AuthRequestError } from "../../api/auth.api";
import { useResendConfirmationMutation } from "../../api/auth.queries";
import AuthCard from "../AuthCard";

// Supabase не даёт отправлять письмо чаще раза в минуту на один адрес.
const RESEND_COOLDOWN_SECONDS = 60;

type Props = { email: string; onChangeEmail: () => void };

const CheckEmail = ({ email, onChangeEmail }: Props) => {
  const t = useTranslations("auth");
  const resend = useResendConfirmationMutation();
  const [cooldown, setCooldown] = useState(RESEND_COOLDOWN_SECONDS);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setTimeout(() => setCooldown((value) => value - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  const onResend = () =>
    resend.mutate(email, { onSuccess: () => setCooldown(RESEND_COOLDOWN_SECONDS) });

  const errorKey = resend.error instanceof AuthRequestError ? resend.error.key : "unknown";

  return (
    <AuthCard
      title={t("checkEmail.title")}
      footer={
        <Anchor component={Link} href="/login" size="sm">
          {t("checkEmail.toLogin")}
        </Anchor>
      }
    >
      <Stack gap="md">
        <Stack align="center" gap="xs">
          <MailCheck size={48} color="var(--mantine-color-brand-6)" />
          <Text ta="center" fw={500}>
            {t("checkEmail.lead", { email })}
          </Text>
        </Stack>
        <List size="sm" spacing="xs" type="ordered">
          <List.Item>{t("checkEmail.steps.open")}</List.Item>
          <List.Item>{t("checkEmail.steps.browser")}</List.Item>
          <List.Item>{t("checkEmail.steps.spam")}</List.Item>
        </List>
        {resend.isError && <Alert color="red">{t(`errors.${errorKey}`)}</Alert>}
        {resend.isSuccess && cooldown > 0 && <Alert color="green">{t("checkEmail.resent")}</Alert>}
        <Button
          variant="light"
          fullWidth
          size="md"
          loading={resend.isPending}
          disabled={cooldown > 0}
          onClick={onResend}
        >
          {cooldown > 0 ? t("checkEmail.resendIn", { seconds: cooldown }) : t("checkEmail.resend")}
        </Button>
        <Button variant="subtle" color="gray" fullWidth onClick={onChangeEmail}>
          {t("checkEmail.changeEmail")}
        </Button>
      </Stack>
    </AuthCard>
  );
};

export default CheckEmail;
