import "server-only";

import { createHash, timingSafeEqual } from "node:crypto";

export type PaymentParams = Record<string, string>;

// Подпись Freedom Pay (pg_sig): имя скрипта, значения параметров по алфавиту имён,
// секретный ключ — через «;», MD5. Скрипт — последний сегмент URL запроса
// («init_payment.php», «result»).
export const signParams = (script: string, params: PaymentParams, secret: string): string => {
  const values = Object.keys(params)
    .filter((key) => key !== "pg_sig")
    .sort()
    .map((key) => params[key]);
  return createHash("md5").update([script, ...values, secret].join(";")).digest("hex");
};

export const hasValidSignature = (
  script: string,
  params: PaymentParams,
  secret: string,
): boolean => {
  const received = params.pg_sig ?? "";
  const expected = signParams(script, params, secret);
  return (
    received.length === expected.length &&
    timingSafeEqual(Buffer.from(received), Buffer.from(expected))
  );
};
