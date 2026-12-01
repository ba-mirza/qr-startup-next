// Тип значений объекта-справочника: ValueOf<typeof QrPerPoint> → "single" | "many".
export type ValueOf<T> = T[keyof T];
