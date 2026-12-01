"use client";

import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

// Адрес сайта для ссылок (вход персонала, QR). На сервере его нет: при гидратации
// React берёт серверное "" и сразу перерисовывает с адресом — без hydration mismatch,
// который даёт `typeof window` прямо в рендере.
export const useOrigin = () =>
  useSyncExternalStore(
    subscribe,
    () => window.location.origin,
    () => "",
  );
