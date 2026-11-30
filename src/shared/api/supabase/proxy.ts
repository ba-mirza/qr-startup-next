import { createServerClient } from "@supabase/ssr";
import type { NextRequest, NextResponse } from "next/server";

import { env } from "@/shared/config/env";

import type { Database } from "./database.types";

export type SessionClaims = { userId: string; isAnonymous: boolean };

// Обновляет сессию Supabase и пишет куки в уже готовый ответ (после next-intl).
// getClaims проверяет подпись JWT локально по ключам проекта (ES256, кэшируются), без
// запроса в Supabase Auth на каждый переход, как было с getUser. Отозванную сессию так
// не поймать до истечения токена (~1 ч), но proxy только редиректит: данные защищает RLS.
export const refreshSession = async (request: NextRequest, response: NextResponse) => {
  const supabase = createServerClient<Database>(env.supabaseUrl, env.supabaseKey, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (cookiesToSet) => {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options),
        );
      },
    },
  });

  const { data } = await supabase.auth.getClaims();
  if (!data) return null;

  return {
    userId: data.claims.sub,
    isAnonymous: data.claims.is_anonymous === true,
  } satisfies SessionClaims;
};
