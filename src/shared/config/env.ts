const required = (name: string, value: string | undefined): string => {
  if (!value) throw new Error(`Переменная окружения ${name} не задана, см. .env.example`);
  return value;
};

// NEXT_PUBLIC_* подставляются при сборке только при прямом обращении к process.env.X.
export const env = {
  supabaseUrl: required("NEXT_PUBLIC_SUPABASE_URL", process.env.NEXT_PUBLIC_SUPABASE_URL),
  supabaseKey: required(
    "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  ),
  // Ключ 2GIS (карта и поиск адреса) публичный по своей природе. Необязателен:
  // без него выбор места на карте недоступен, остальное приложение работает.
  twoGisKey: process.env.NEXT_PUBLIC_2GIS_KEY ?? "",
};
