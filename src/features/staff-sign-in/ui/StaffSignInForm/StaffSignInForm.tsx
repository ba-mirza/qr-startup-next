"use client";

import { Alert, Button, Card, PasswordInput, Stack, Text, TextInput, Title } from "@mantine/core";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { useForm } from "react-hook-form";

import { StaffSignInError, useStaffSignInMutation } from "@/entities/staff";
import { useRouter } from "@/i18n/navigation";
import { getSupabase } from "@/shared/api/supabase/client";

import { staffSignInSchema, type StaffSignInValues } from "../../model/staff-sign-in.schema";

type Props = { organizationSlug: string };

type FieldErrorKey = "loginRequired" | "secretRequired";

const StaffSignInForm = ({ organizationSlug }: Props) => {
  const t = useTranslations("staff");
  const router = useRouter();
  const signIn = useStaffSignInMutation();
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<StaffSignInValues>({ resolver: zodResolver(staffSignInSchema) });

  const fieldError = (message?: string) => message && t(`signInErrors.${message as FieldErrorKey}`);

  const onSubmit = handleSubmit((values) =>
    signIn.mutate(
      { organizationSlug, login: values.login, secret: values.secret },
      {
        onSuccess: (module) => {
          router.replace(`/s/${organizationSlug}/${module}`);
          router.refresh();
        },
      },
    ),
  );

  // Владелец вошёл по email в этом же браузере: сначала выходит, потом входит как сотрудник.
  const signOutOwner = async () => {
    await getSupabase().auth.signOut();
    signIn.reset();
    router.refresh();
  };

  const errorKey = signIn.error instanceof StaffSignInError ? signIn.error.key : "unknown";

  return (
    <Card withBorder radius="lg" padding="xl">
      <Stack gap="lg">
        <div>
          <Title order={1} size="h3">
            {t("signIn.title")}
          </Title>
          <Text c="dimmed" size="sm" mt={4}>
            {t("signIn.subtitle")}
          </Text>
        </div>
        <form onSubmit={onSubmit} noValidate>
          <Stack gap="md">
            {signIn.isError && (
              <Alert color={errorKey === "ownerSession" ? "yellow" : "red"}>
                <Stack gap="xs" align="flex-start">
                  {t(`signInErrors.${errorKey}`)}
                  {errorKey === "ownerSession" && (
                    <Button size="xs" variant="white" color="dark" onClick={signOutOwner}>
                      {t("signIn.signOutOwner")}
                    </Button>
                  )}
                </Stack>
              </Alert>
            )}
            <TextInput
              label={t("signIn.login")}
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              error={fieldError(errors.login?.message)}
              {...register("login")}
            />
            <PasswordInput
              label={t("signIn.secret")}
              autoComplete="current-password"
              error={fieldError(errors.secret?.message)}
              {...register("secret")}
            />
            <Button type="submit" size="md" fullWidth loading={signIn.isPending}>
              {t("signIn.submit")}
            </Button>
          </Stack>
        </form>
      </Stack>
    </Card>
  );
};

export default StaffSignInForm;
