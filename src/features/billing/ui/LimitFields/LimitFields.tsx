"use client";

import { Group, Slider, Stack, Text } from "@mantine/core";
import { useTranslations } from "next-intl";
import { Controller, type Control } from "react-hook-form";

import { limitKey, type Plan } from "@/entities/billing";
import { useFormatMoney } from "@/shared/lib/format";

import type { LimitsValues } from "../../model/limits.schema";

type Props = { plan: Plan; control: Control<LimitsValues>; quantities: LimitsValues["quantities"] };

// Ползунок на каждый лимит тарифа: от включённого в цену до максимума.
const LimitFields = ({ plan, control, quantities }: Props) => {
  const t = useTranslations("billing");
  const formatMoney = useFormatMoney();

  return (
    <Stack gap="lg">
      {plan.limits.map((limit) => {
        const key = limitKey(limit);
        const extra = Math.max((quantities[key] ?? limit.included) - limit.included, 0);
        return (
          <Controller
            key={key}
            control={control}
            name={`quantities.${key}`}
            render={({ field }) => (
              <Stack gap={6}>
                <Group justify="space-between" wrap="nowrap" gap="xs">
                  <Text size="sm" fw={500}>
                    {t(`resources.${limit.module}.${limit.resource}`)}
                  </Text>
                  <Text size="sm" fw={600}>
                    {field.value}
                  </Text>
                </Group>
                <Slider
                  value={field.value}
                  onChange={field.onChange}
                  min={limit.included}
                  max={limit.maxQuantity}
                  step={1}
                  label={null}
                  aria-label={t(`resources.${limit.module}.${limit.resource}`)}
                />
                <Text size="xs" c="dimmed">
                  {extra > 0
                    ? t("checkout.extra", {
                        included: limit.included,
                        extra,
                        price: formatMoney(extra * plan.unitPrice),
                      })
                    : t("checkout.included", { included: limit.included })}
                </Text>
              </Stack>
            )}
          />
        );
      })}
    </Stack>
  );
};

export default LimitFields;
