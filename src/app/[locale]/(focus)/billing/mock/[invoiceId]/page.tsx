import { Paper } from "@mantine/core";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";

import { billingApi } from "@/entities/billing";
import { MockPayment } from "@/features/billing";
import { toLocale } from "@/i18n/locale";
import { createServerSupabase } from "@/shared/api/supabase/server";
import { InvoiceStatus, PaymentProvider } from "@/shared/config/billing";
import { getBillingConfig } from "@/shared/config/billing-env";

import styles from "../../../layout.module.sass";

type Props = { params: Promise<{ locale: string; invoiceId: string }> };

// Тестовая страница оплаты: есть, только пока BILLING_PROVIDER=mock.
const MockPaymentPage = async ({ params }: Props) => {
  const { locale: rawLocale, invoiceId } = await params;
  const locale = toLocale(rawLocale);
  setRequestLocale(locale);
  if (getBillingConfig()?.provider !== PaymentProvider.Mock) notFound();

  const client = await createServerSupabase();
  // RLS отдаёт счёт только владельцу организации.
  const invoice = await billingApi.invoice(client, invoiceId).catch(() => null);
  if (!invoice) notFound();

  const t = await getTranslations({ locale, namespace: "billing.invoices" });

  return (
    <Paper withBorder radius="lg" className={styles.auth__card}>
      <MockPayment
        invoiceId={invoice.id}
        amount={invoice.amount}
        description={t(`kinds.${invoice.kind}`)}
        processed={invoice.status !== InvoiceStatus.Pending}
      />
    </Paper>
  );
};

export default MockPaymentPage;
