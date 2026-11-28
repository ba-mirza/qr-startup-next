"use client";

import type { Map as MapglMap } from "@2gis/mapgl/types";
import { Alert, Autocomplete, Button, Group, Stack, Text } from "@mantine/core";
import { useDebouncedValue } from "@mantine/hooks";
import { Crosshair, MapPin, Search, X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useEffectEvent, useRef, useState } from "react";

import { suggestAddresses, type AddressSuggestion, type Coordinates } from "@/shared/api/2gis";
import { env } from "@/shared/config/env";

import styles from "./LocationPicker.module.sass";

// Центр Алматы: с него начинаем, если место ещё не выбрано.
const DEFAULT_CENTER: Coordinates = { lat: 43.2389, lng: 76.8897 };
const PICKED_ZOOM = 17;

type Props = {
  value: Coordinates | null;
  onChange: (value: Coordinates | null) => void;
  // Выбран адрес из подсказок — форма может подставить его в поле «Адрес».
  onAddressPick?: (address: string) => void;
};

// Выбор места: поиск адреса 2GIS и метка в центре карты. Место — это центр карты
// после перемещения, поэтому метку не нужно ловить пальцем на телефоне.
const LocationPicker = ({ value, onChange, onAddressPick }: Props) => {
  const t = useTranslations("locationPicker");
  const locale = useLocale();
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapglMap | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [query, setQuery] = useState("");
  const [debouncedQuery] = useDebouncedValue(query, 300);
  const [suggestions, setSuggestions] = useState<AddressSuggestion[]>([]);
  const [geoError, setGeoError] = useState(false);

  const emitCenter = useEffectEvent((center: number[]) => {
    const [lng, lat] = center;
    onChange({ lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) });
  });

  // Карту создаём один раз; начальный центр — текущее значение на момент открытия.
  const initialCenter = useEffectEvent(() => value ?? DEFAULT_CENTER);
  const initialZoom = useEffectEvent(() => (value ? PICKED_ZOOM : 11));

  useEffect(() => {
    if (!env.twoGisKey || !containerRef.current) return;
    let cancelled = false;
    let map: MapglMap | null = null;

    import("@2gis/mapgl")
      .then(({ load }) => load())
      .then((mapgl) => {
        if (cancelled || !containerRef.current) return;
        const center = initialCenter();
        map = new mapgl.Map(containerRef.current, {
          key: env.twoGisKey,
          center: [center.lng, center.lat],
          zoom: initialZoom(),
          lang: locale,
          zoomControl: "bottomRight",
        });
        map.on("moveend", () => map && emitCenter(map.getCenter()));
        mapRef.current = map;
      })
      .catch(() => !cancelled && setLoadFailed(true));

    return () => {
      cancelled = true;
      map?.destroy();
      mapRef.current = null;
    };
  }, [locale]);

  // Центр — только для сортировки подсказок «рядом»; запрос зависит лишь от текста.
  const currentNear = useEffectEvent(() => value ?? DEFAULT_CENTER);

  useEffect(() => {
    const controller = new AbortController();
    suggestAddresses(debouncedQuery, currentNear(), controller.signal).then((items) => {
      if (!controller.signal.aborted) setSuggestions(items);
    });
    return () => controller.abort();
  }, [debouncedQuery]);

  const flyTo = (coordinates: Coordinates) => {
    mapRef.current?.setCenter([coordinates.lng, coordinates.lat], { duration: 400 });
    mapRef.current?.setZoom(PICKED_ZOOM, { duration: 400 });
    onChange(coordinates);
  };

  const pickSuggestion = (label: string) => {
    const picked = suggestions.find((item) => item.label === label);
    if (!picked) return;
    flyTo({ lat: picked.lat, lng: picked.lng });
    onAddressPick?.(picked.label);
  };

  const useMyLocation = () => {
    setGeoError(false);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => flyTo({ lat: coords.latitude, lng: coords.longitude }),
      () => setGeoError(true),
      { enableHighAccuracy: true, timeout: 10000 },
    );
  };

  if (!env.twoGisKey) return <Alert color="yellow">{t("unavailable")}</Alert>;

  return (
    <Stack gap="xs">
      <Autocomplete
        aria-label={t("search")}
        placeholder={t("searchPlaceholder")}
        leftSection={<Search size={16} />}
        value={query}
        onChange={setQuery}
        data={[...new Set(suggestions.map((item) => item.label))]}
        filter={({ options }) => options}
        onOptionSubmit={pickSuggestion}
        comboboxProps={{ withinPortal: true }}
      />
      <div className={styles.picker}>
        <div ref={containerRef} className={styles.picker__map} />
        <MapPin
          size={36}
          strokeWidth={2.25}
          className={styles.picker__pin}
          fill="var(--mantine-color-brand-6)"
          color="var(--mantine-color-white)"
          aria-hidden
        />
      </div>
      {loadFailed && <Alert color="red">{t("loadFailed")}</Alert>}
      {geoError && <Alert color="yellow">{t("geoDenied")}</Alert>}
      <Text size="xs" c="dimmed">
        {value ? `${value.lat}, ${value.lng} · ${t("hint")}` : t("notSet")}
      </Text>
      <Group gap="xs">
        <Button
          size="xs"
          variant="light"
          leftSection={<Crosshair size={14} />}
          onClick={useMyLocation}
        >
          {t("myLocation")}
        </Button>
        {value && (
          <Button
            size="xs"
            variant="subtle"
            color="gray"
            leftSection={<X size={14} />}
            onClick={() => onChange(null)}
          >
            {t("clear")}
          </Button>
        )}
      </Group>
    </Stack>
  );
};

export default LocationPicker;
