"use client";

import { AppShell, Burger, Group, NavLink, ScrollArea, Text, UnstyledButton } from "@mantine/core";
import { useDisclosure } from "@mantine/hooks";
import { CreditCard, LayoutDashboard, LogOut, MapPin, Puzzle } from "lucide-react";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";

import { useOrganizationQuery } from "@/entities/organization";
import { useSignOutMutation } from "@/features/auth";
import { Link, usePathname, useRouter } from "@/i18n/navigation";
import { isModuleKey } from "@/shared/config/module-keys";
import Logo from "@/shared/ui/Logo";

import styles from "./DashboardShell.module.sass";

type Props = { slug: string; email: string | null; children: ReactNode };

// Меню кабинета — только разделы организации. Модули открываются из «Модулей»,
// внутри модуля его разделы — вкладками (widgets/ModuleTabs).
const DashboardShell = ({ slug, email, children }: Props) => {
  const t = useTranslations("dashboard.nav");
  const pathname = usePathname();
  const router = useRouter();
  const [opened, { toggle, close }] = useDisclosure(false);
  const signOut = useSignOutMutation();

  const { data: organization } = useOrganizationQuery(slug);

  const base = `/dashboard/${slug}`;
  const isActive = (href: string) => pathname === href;
  // Страницы модулей (/dashboard/<org>/<module>/...) относятся к разделу «Модули».
  const section = pathname.slice(base.length + 1).split("/")[0] ?? "";
  const inModules = section === "modules" || isModuleKey(section);

  const handleSignOut = () =>
    signOut.mutate(undefined, {
      onSuccess: () => {
        router.replace("/login");
        router.refresh();
      },
    });

  return (
    <AppShell
      header={{ height: { base: 56, md: 0 } }}
      navbar={{ width: 264, breakpoint: "md", collapsed: { mobile: !opened } }}
      padding="lg"
      className={styles.shell}
    >
      <AppShell.Header hiddenFrom="md" className={styles.shell__header}>
        <Group h="100%" px="md" justify="space-between">
          <Link href="/" aria-label={t("home")}>
            <Logo />
          </Link>
          <Burger opened={opened} onClick={toggle} size="sm" aria-label={t("openMenu")} />
        </Group>
      </AppShell.Header>

      <AppShell.Navbar className={styles.shell__navbar}>
        <div className={styles.shell__brand}>
          <Link href="/" aria-label={t("home")}>
            <Logo />
          </Link>
          <Text fw={600} mt="md" truncate>
            {organization?.name}
          </Text>
        </div>

        <ScrollArea className={styles.shell__nav}>
          <NavLink
            component={Link}
            href={base}
            label={t("overview")}
            leftSection={<LayoutDashboard size={18} />}
            active={isActive(base)}
            onClick={close}
          />
          <NavLink
            component={Link}
            href={`${base}/points`}
            label={t("points")}
            leftSection={<MapPin size={18} />}
            active={isActive(`${base}/points`)}
            onClick={close}
          />
          <NavLink
            component={Link}
            href={`${base}/modules`}
            label={t("catalog")}
            leftSection={<Puzzle size={18} />}
            active={inModules}
            onClick={close}
          />
          <NavLink
            component={Link}
            href={`${base}/billing`}
            label={t("billing")}
            leftSection={<CreditCard size={18} />}
            active={isActive(`${base}/billing`)}
            onClick={close}
          />
        </ScrollArea>

        <div className={styles.shell__footer}>
          <Text size="xs" c="dimmed" truncate>
            {email}
          </Text>
          <UnstyledButton className={styles.shell__signout} onClick={handleSignOut}>
            <LogOut size={16} />
            {t("signOut")}
          </UnstyledButton>
        </div>
      </AppShell.Navbar>

      <AppShell.Main className={styles.shell__main}>{children}</AppShell.Main>
    </AppShell>
  );
};

export default DashboardShell;
