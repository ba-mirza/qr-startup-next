"use client";

import { Group, Stack, Title } from "@mantine/core";
import { ChevronLeft } from "lucide-react";
import { useTranslations } from "next-intl";

import { Link, usePathname } from "@/i18n/navigation";
import type { ModuleKey } from "@/shared/config/site";
import { cn } from "@/shared/lib/cn";
import ModuleIcon from "@/shared/ui/ModuleIcon";
import { HOME_SEGMENT } from "@/shared/lib/module-contract";

import styles from "./ModuleTabs.module.sass";

export type ModuleTab = { segment: string; label: string };

type Props = { slug: string; module: ModuleKey; tabs: ModuleTab[] };

// Шапка модуля в кабинете: название и вкладки его разделов (nav из ModuleDefinition).
const ModuleTabs = ({ slug, module, tabs }: Props) => {
  const t = useTranslations("dashboard.moduleTabs");
  const tModules = useTranslations("landing.modules");
  const pathname = usePathname();
  const base = `/dashboard/${slug}/${module}`;

  const isActive = (segment: string) => {
    if (segment === HOME_SEGMENT) return pathname === base;
    const href = `${base}/${segment}`;
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  return (
    <Stack gap="md" className={styles.tabs}>
      <Stack gap={4}>
        <Link href={`/dashboard/${slug}/modules`} className={styles.tabs__back}>
          <ChevronLeft size={14} />
          {t("back")}
        </Link>
        <Group gap="sm" wrap="nowrap">
          <span className={styles.tabs__icon}>
            <ModuleIcon module={module} size={20} />
          </span>
          <Title order={1} size="h2">
            {tModules(`${module}.title`)}
          </Title>
        </Group>
      </Stack>
      {tabs.length > 1 && (
        <nav className={styles.tabs__list} aria-label={t("label")}>
          {tabs.map(({ segment, label }) => (
            <Link
              key={segment}
              href={segment === HOME_SEGMENT ? base : `${base}/${segment}`}
              className={cn(styles.tabs__tab, isActive(segment) && styles["tabs__tab--active"])}
              aria-current={isActive(segment) ? "page" : undefined}
            >
              {label}
            </Link>
          ))}
        </nav>
      )}
    </Stack>
  );
};

export default ModuleTabs;
