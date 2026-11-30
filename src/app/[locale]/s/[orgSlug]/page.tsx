import { Container, Stack } from "@mantine/core";
import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";

import { staffApi } from "@/entities/staff";
import { StaffSignInForm } from "@/features/staff-sign-in";
import { redirect } from "@/i18n/navigation";
import { toLocale } from "@/i18n/locale";
import { createServerSupabase } from "@/shared/api/supabase/server";
import Logo from "@/shared/ui/Logo";

type Props = { params: Promise<{ locale: string; orgSlug: string }> };

export const metadata: Metadata = { robots: { index: false, follow: false } };

// Вход персонала организации. Уже вошедший сотрудник сразу попадает на свой экран.
const StaffSignInPage = async ({ params }: Props) => {
  const { locale: rawLocale, orgSlug } = await params;
  const locale = toLocale(rawLocale);
  setRequestLocale(locale);

  // Без анонимной сессии (первый вход) staff_me не вызываем: это лишний запрос в Supabase.
  const client = await createServerSupabase();
  const { data } = await client.auth.getClaims();
  const me = data?.claims.is_anonymous ? await staffApi.me(client) : null;
  if (me && me.organization.slug === orgSlug) {
    redirect({ href: `/s/${orgSlug}/${me.module}`, locale });
  }

  return (
    <Container size="xs" py="xl">
      <Stack gap="xl">
        <Logo />
        <StaffSignInForm organizationSlug={orgSlug} />
      </Stack>
    </Container>
  );
};

export default StaffSignInPage;
