// Средняя оценка всегда с одним знаком: «4,0» рядом с «3,8», а не «4» и «3,81».
export const AVERAGE_FORMAT = { minimumFractionDigits: 1, maximumFractionDigits: 1 } as const;

// Оценка 1–2 — повод разобраться: такие ответы выделяем в ленте.
export const LOW_RATING = 2;
