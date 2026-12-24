import "server-only";

const ENTITIES: Record<string, string> = {
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&apos;": "'",
};

const escape = (value: string) =>
  value.replace(/[&<>"']/g, (char) => `&${{ "&": "amp", "<": "lt", ">": "gt", '"': "quot", "'": "apos" }[char]};`);

// Ответы Freedom Pay — плоский XML <response><pg_*>…</pg_*></response>.
export const readXmlTag = (xml: string, tag: string): string | null => {
  const match = new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`).exec(xml);
  if (!match) return null;
  const raw = match[1].trim();
  const cdata = /^<!\[CDATA\[([\s\S]*)\]\]>$/.exec(raw);
  return cdata ? cdata[1] : raw.replace(/&(amp|lt|gt|quot|apos);/g, (entity) => ENTITIES[entity]);
};

export const buildXmlResponse = (params: Record<string, string>): string =>
  `<?xml version="1.0" encoding="utf-8"?><response>${Object.entries(params)
    .map(([key, value]) => `<${key}>${escape(value)}</${key}>`)
    .join("")}</response>`;
