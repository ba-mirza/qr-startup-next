"use client";

import { Alert, Button, Loader, Stack, Text, ThemeIcon, Title } from "@mantine/core";
import { useMutation } from "@tanstack/react-query";
import { MapPinOff } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useEffectEvent, useState } from "react";

import { getSupabase } from "@/shared/api/supabase/client";

import { attendanceApi } from "../../api/attendance";
import type { AttendanceScanInput, AttendanceScanRequirements } from "../../model/types";
import ScanErrorCard from "../ScanErrorCard";
import ScanResultCard from "../ScanResultCard";

type Props = { token: string; requirements: AttendanceScanRequirements };

type Location = NonNullable<AttendanceScanInput["location"]>;
type GeoState = "locating" | "ready" | "denied" | "unavailable";

const readPosition = (
  onLocation: (value: Location) => void,
  onFail: (state: "denied" | "unavailable") => void,
) => {
  if (!("geolocation" in navigator)) {
    onFail("unavailable");
    return;
  }
  navigator.geolocation.getCurrentPosition(
    (position) =>
      onLocation({
        lat: position.coords.latitude,
        lng: position.coords.longitude,
        accuracyM: position.coords.accuracy,
      }),
    (error) => onFail(error.code === error.PERMISSION_DENIED ? "denied" : "unavailable"),
    { enableHighAccuracy: true, timeout: 20_000, maximumAge: 0 },
  );
};

// Скан с проверкой геолокации: без координат отметки нет. Координаты получены — отметка
// уходит сама, сотруднику ничего нажимать не нужно.
const AttendanceCapture = ({ token, requirements }: Props) => {
  const t = useTranslations("attendance.public.capture");
  const [geo, setGeo] = useState<GeoState>("locating");
  const [location, setLocation] = useState<Location | null>(null);

  const onLocation = (value: Location) => {
    setLocation(value);
    setGeo("ready");
  };

  const retryLocation = () => {
    setGeo("locating");
    readPosition(onLocation, setGeo);
  };

  // Разрешение спрашиваем сразу при открытии: браузер покажет системное окно.
  const locateOnOpen = useEffectEvent(() => readPosition(onLocation, setGeo));
  useEffect(() => {
    locateOnOpen();
  }, []);

  const scan = useMutation({
    mutationFn: (value: Location) => attendanceApi.scan(getSupabase(), token, { location: value }),
  });

  useEffect(() => {
    if (location && scan.isIdle) scan.mutate(location);
  }, [location, scan]);

  if (scan.data?.ok) return <ScanResultCard result={scan.data} />;

  if (scan.data && !scan.data.ok && scan.data.error !== "requirements") {
    return (
      <ScanErrorCard
        error={scan.data.error}
        organizationSlug={scan.data.organizationSlug}
        action={
          <Button size="md" fullWidth onClick={() => scan.reset()}>
            {t("retry")}
          </Button>
        }
      />
    );
  }

  if (geo === "denied") {
    return (
      <Stack align="center" gap="md" ta="center">
        <ThemeIcon size={64} radius="xl" variant="light" color="red">
          <MapPinOff size={32} />
        </ThemeIcon>
        <Title order={1} size="h3">
          {t("geoDeniedTitle")}
        </Title>
        <Text>{t("geoDeniedText")}</Text>
        <Text size="sm" c="dimmed" ta="left">
          {t("geoDeniedIos")}
        </Text>
        <Text size="sm" c="dimmed" ta="left">
          {t("geoDeniedAndroid")}
        </Text>
        <Button size="md" fullWidth onClick={retryLocation}>
          {t("retry")}
        </Button>
      </Stack>
    );
  }

  if (scan.isPending || scan.isSuccess) {
    return (
      <Stack align="center" gap="sm" py="xl">
        <Loader />
        <Text c="dimmed">{t("sending")}</Text>
      </Stack>
    );
  }

  return (
    <Stack gap="lg">
      <Title order={1} size="h3" ta="center">
        {t(`title_${requirements.action}`)}
      </Title>
      {geo === "locating" && (
        <Stack align="center" gap="xs">
          <Loader size="sm" />
          <Text c="dimmed" size="sm">
            {t("locating")}
          </Text>
        </Stack>
      )}
      {geo === "unavailable" && (
        <Alert color="yellow">
          <Stack gap="xs" align="flex-start">
            {t("geoUnavailable")}
            <Button size="xs" variant="white" color="dark" onClick={retryLocation}>
              {t("retry")}
            </Button>
          </Stack>
        </Alert>
      )}
    </Stack>
  );
};

export default AttendanceCapture;
