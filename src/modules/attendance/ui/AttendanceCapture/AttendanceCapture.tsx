"use client";

import { Alert, Button, Image, Loader, Stack, Text, ThemeIcon, Title } from "@mantine/core";
import { useMutation } from "@tanstack/react-query";
import { Camera, MapPinOff } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useEffectEvent, useRef, useState, type ChangeEvent } from "react";

import { getSupabase } from "@/shared/api/supabase/client";

import { attendanceApi } from "../../api/attendance";
import { compressPhoto } from "../../model/compress-photo";
import type { AttendanceScanInput, AttendanceScanRequirements } from "../../model/types";
import ScanErrorCard from "../ScanErrorCard";
import ScanResultCard from "../ScanResultCard";
import styles from "./AttendanceCapture.module.sass";

type Props = { token: string; requirements: AttendanceScanRequirements };

type Location = NonNullable<AttendanceScanInput["location"]>;
type GeoState = "locating" | "ready" | "denied" | "unavailable";
type Photo = { blob: Blob; url: string };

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

// Премиум-скан: геолокация (без неё отметки нет) и селфи при приходе. Когда всё собрано,
// отметка уходит сама — сотрудник нажимает только «Сделать селфи».
const AttendanceCapture = ({ token, requirements }: Props) => {
  const t = useTranslations("attendance.public.capture");
  const [req, setReq] = useState(requirements);
  const [consent, setConsent] = useState(requirements.selfieConsent);
  const [geo, setGeo] = useState<GeoState>(requirements.location ? "locating" : "ready");
  const [location, setLocation] = useState<Location | null>(null);
  const [photo, setPhoto] = useState<Photo | null>(null);
  const [photoError, setPhotoError] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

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
    if (requirements.location) locateOnOpen();
  }, [requirements.location]);

  const consentMutation = useMutation({
    mutationFn: () => attendanceApi.giveSelfieConsent(getSupabase(), req.organizationId),
    onSuccess: () => setConsent(true),
  });

  const scan = useMutation({
    mutationFn: async (input: { location: Location | null; photo: Photo | null }) => {
      const client = getSupabase();
      const selfiePath =
        req.selfie && input.photo
          ? await attendanceApi.uploadSelfie(
              client,
              req.organizationId,
              req.staffId,
              input.photo.blob,
            )
          : null;
      return attendanceApi.scan(client, token, { selfiePath, location: input.location });
    },
    onSuccess: (result) => {
      // Пока собирали данные, смена могла измениться (приход → уход): собираем заново.
      if (!result.ok && result.error === "requirements") {
        setReq(result);
        setConsent(result.selfieConsent);
        scan.reset();
      }
    },
  });

  const geoReady = !req.location || (geo === "ready" && location !== null);
  const selfieReady = !req.selfie || (consent && photo !== null);
  const ready = geoReady && selfieReady;

  useEffect(() => {
    if (ready && scan.isIdle) scan.mutate({ location, photo });
  }, [ready, scan, location, photo]);

  const onPhoto = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try {
      const blob = await compressPhoto(file);
      setPhotoError(false);
      setPhoto({ blob, url: URL.createObjectURL(blob) });
    } catch {
      setPhotoError(true);
    }
  };

  const retake = () => {
    setPhoto(null);
    scan.reset();
    fileInput.current?.click();
  };

  if (scan.data?.ok) return <ScanResultCard result={scan.data} />;

  if (scan.data && !scan.data.ok && scan.data.error !== "requirements") {
    return (
      <ScanErrorCard
        error={scan.data.error}
        organizationSlug={scan.data.organizationSlug}
        action={
          <Button size="md" fullWidth onClick={req.selfie ? retake : () => scan.reset()}>
            {req.selfie ? t("retakeSelfie") : t("retry")}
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
        {t(`title_${req.action}`)}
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

      {req.selfie && !consent && (
        <Stack gap="md">
          <Text fw={600}>{t("consentTitle")}</Text>
          <Text size="sm">{t("consentText")}</Text>
          {consentMutation.isError && <Alert color="red">{t("consentError")}</Alert>}
          <Button
            size="md"
            fullWidth
            loading={consentMutation.isPending}
            onClick={() => consentMutation.mutate()}
          >
            {t("consentAccept")}
          </Button>
        </Stack>
      )}

      {req.selfie && consent && (
        <Stack gap="md" align="center">
          {photo ? (
            <Image src={photo.url} alt="" className={styles.capture__preview} />
          ) : (
            <Text c="dimmed" ta="center">
              {t("selfieHint")}
            </Text>
          )}
          {photoError && <Alert color="red">{t("photoError")}</Alert>}
          <input
            ref={fileInput}
            type="file"
            accept="image/*"
            capture="user"
            hidden
            onChange={onPhoto}
          />
          <Button
            size="lg"
            fullWidth
            leftSection={<Camera size={20} />}
            onClick={() => fileInput.current?.click()}
          >
            {photo ? t("retakeSelfie") : t("takeSelfie")}
          </Button>
        </Stack>
      )}
    </Stack>
  );
};

export default AttendanceCapture;
