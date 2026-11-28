import { env } from "@/shared/config/env";

export type Coordinates = { lat: number; lng: number };
export type AddressSuggestion = Coordinates & { id: string; label: string };

type SuggestResponse = {
  result?: {
    items?: {
      id: string;
      full_name?: string;
      name?: string;
      point?: { lat: number; lon: number };
    }[];
  };
};

const SUGGEST_URL = "https://catalog.api.2gis.com/3.0/suggests";

// Подсказки адресов 2GIS: дома, улицы, города. near — центр карты, чтобы сначала шли
// результаты рядом. Ошибки сети и лимитов не пробрасываем: подсказок просто нет.
export const suggestAddresses = async (
  query: string,
  near: Coordinates | null,
  signal?: AbortSignal,
): Promise<AddressSuggestion[]> => {
  if (!env.twoGisKey || query.trim().length < 3) return [];
  const params = new URLSearchParams({
    q: query.trim(),
    type: "building,street,adm_div.city,adm_div.settlement",
    fields: "items.point,items.full_name",
    page_size: "7",
    key: env.twoGisKey,
  });
  if (near) params.set("location", `${near.lng},${near.lat}`);

  try {
    const response = await fetch(`${SUGGEST_URL}?${params}`, { signal });
    if (!response.ok) return [];
    const data: SuggestResponse = await response.json();
    return (data.result?.items ?? []).flatMap((item) =>
      item.point
        ? [
            {
              id: item.id,
              label: item.full_name ?? item.name ?? "",
              lat: item.point.lat,
              lng: item.point.lon,
            },
          ]
        : [],
    );
  } catch {
    return [];
  }
};
