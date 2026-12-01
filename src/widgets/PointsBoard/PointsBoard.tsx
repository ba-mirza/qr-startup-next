"use client";

import {
  ActionIcon,
  Badge,
  Button,
  Card,
  Group,
  Menu,
  Stack,
  Text,
  Title,
  UnstyledButton,
} from "@mantine/core";
import { modals } from "@mantine/modals";
import { notifications } from "@mantine/notifications";
import { EllipsisVertical, MapPin, Plus, QrCode as QrIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";

import { useOrganizationModulesQuery } from "@/entities/module";
import { useOrganizationQuery } from "@/entities/organization";
import {
  PointError,
  useOrganizationPointsQuery,
  useSetPointActiveMutation,
  type Point,
} from "@/entities/point";
import {
  QrError,
  useOrganizationQrCodesQuery,
  useReissueQrMutation,
  useSetQrActiveMutation,
  type QrCode,
  type QrPurposeOption,
} from "@/entities/qr";
import { PointFormModal } from "@/features/manage-points";
import { IssueQrModal, QrSheetModal } from "@/features/manage-qr";
import ModuleIcon from "@/shared/ui/ModuleIcon";
import { QrPerPoint } from "@/shared/config/qr";

import styles from "./PointsBoard.module.sass";

type Props = { slug: string; qrPurposes: QrPurposeOption[] };

// Точки организации и их QR-коды. Права проверяет RLS: менять может только владелец.
const PointsBoard = ({ slug, qrPurposes }: Props) => {
  const t = useTranslations("dashboard");
  const { data: organization } = useOrganizationQuery(slug);
  const organizationId = organization?.id ?? "";
  const { data: modules = [] } = useOrganizationModulesQuery(organizationId);
  const { data: points = [] } = useOrganizationPointsQuery(organizationId);
  const { data: qrCodes = [] } = useOrganizationQrCodesQuery(organizationId);
  const setPointActive = useSetPointActiveMutation(organizationId);
  const setQrActive = useSetQrActiveMutation(organizationId);
  const reissueQr = useReissueQrMutation(organizationId);

  const [editing, setEditing] = useState<Point | "new" | null>(null);
  const [issuingFor, setIssuingFor] = useState<Point | null>(null);
  const [shown, setShown] = useState<QrCode | null>(null);

  const activeModules = new Set(modules.filter((item) => item.isActive).map((item) => item.key));
  const activePurposes = qrPurposes.filter((item) => activeModules.has(item.module));
  const purposeOf = (qr: QrCode) =>
    qrPurposes.find((item) => item.module === qr.module && item.purpose === qr.purpose);
  const purposeLabel = (qr: QrCode) => purposeOf(qr)?.label ?? qr.purpose;
  const isSingle = (qr: QrCode) => purposeOf(qr)?.perPoint === QrPerPoint.Single;

  // QR «один на точку» с уже активным QR на этой точке второй раз не выпускается.
  const hasActive = (pointQrs: QrCode[], module: string, purpose: string, exceptId?: string) =>
    pointQrs.some(
      (qr) => qr.isActive && qr.module === module && qr.purpose === purpose && qr.id !== exceptId,
    );
  const availablePurposes = (pointQrs: QrCode[]) =>
    activePurposes.filter(
      (item) =>
        item.perPoint === QrPerPoint.Many || !hasActive(pointQrs, item.module, item.purpose),
    );
  const pointName = (id: string | null) => points.find((point) => point.id === id)?.name ?? "";

  const showPointError = (error: Error) =>
    notifications.show({
      color: "red",
      message: t(`points.errors.${error instanceof PointError ? error.key : "unknown"}`),
    });

  const showQrError = (error: Error) =>
    notifications.show({
      color: "red",
      message: t(`qr.errors.${error instanceof QrError ? error.key : "unknown"}`),
    });

  const togglePoint = (point: Point) => {
    if (!point.isActive) {
      setPointActive.mutate({ id: point.id, isActive: true }, { onError: showPointError });
      return;
    }
    modals.openConfirmModal({
      title: t("points.deactivateConfirm.title", { name: point.name }),
      children: <Text size="sm">{t("points.deactivateConfirm.text")}</Text>,
      labels: {
        confirm: t("points.deactivateConfirm.confirm"),
        cancel: t("points.deactivateConfirm.cancel"),
      },
      confirmProps: { color: "red" },
      onConfirm: () =>
        setPointActive.mutate({ id: point.id, isActive: false }, { onError: showPointError }),
    });
  };

  const toggleQr = (qr: QrCode) => {
    if (!qr.isActive) {
      setQrActive.mutate({ id: qr.id, isActive: true }, { onError: showQrError });
      return;
    }
    modals.openConfirmModal({
      title: t("qr.deactivateConfirm.title"),
      children: <Text size="sm">{t("qr.deactivateConfirm.text")}</Text>,
      labels: {
        confirm: t("qr.deactivateConfirm.confirm"),
        cancel: t("qr.deactivateConfirm.cancel"),
      },
      confirmProps: { color: "red" },
      onConfirm: () => setQrActive.mutate({ id: qr.id, isActive: false }, { onError: showQrError }),
    });
  };

  const reissue = (qr: QrCode) =>
    modals.openConfirmModal({
      title: t("qr.reissueConfirm.title"),
      children: <Text size="sm">{t("qr.reissueConfirm.text")}</Text>,
      labels: { confirm: t("qr.reissueConfirm.confirm"), cancel: t("qr.reissueConfirm.cancel") },
      confirmProps: { color: "red" },
      onConfirm: () =>
        reissueQr.mutate(qr.id, {
          onSuccess: () => notifications.show({ color: "green", message: t("qr.reissued") }),
          onError: showQrError,
        }),
    });

  return (
    <Stack gap="lg" className={styles.board}>
      <Group justify="space-between" align="flex-start" gap="md">
        <div>
          <Title order={1} size="h2">
            {t("points.title")}
          </Title>
          <Text c="dimmed" mt={4}>
            {t("points.subtitle")}
          </Text>
        </div>
        <Button leftSection={<Plus size={18} />} onClick={() => setEditing("new")} visibleFrom="sm">
          {t("points.add")}
        </Button>
      </Group>

      {points.map((point) => {
        const pointQrs = qrCodes.filter((qr) => qr.pointId === point.id);
        return (
          <Card
            key={point.id}
            withBorder
            radius="lg"
            padding="lg"
            className={point.isActive ? undefined : styles["board__point--inactive"]}
          >
            <Group justify="space-between" align="flex-start" wrap="nowrap" gap="sm">
              <Stack gap={4} miw={0}>
                <Group gap="xs">
                  <Text fw={600} size="lg">
                    {point.name}
                  </Text>
                  {point.isMain && <Badge variant="light">{t("points.main")}</Badge>}
                  {!point.isActive && (
                    <Badge variant="outline" color="gray">
                      {t("points.inactive")}
                    </Badge>
                  )}
                </Group>
                <Group gap={6} wrap="nowrap" c="dimmed">
                  <MapPin size={14} className={styles.board__icon} />
                  <Text size="sm" truncate>
                    {point.address ?? t("points.noAddress")}
                  </Text>
                </Group>
              </Stack>
              <Menu position="bottom-end" withinPortal>
                <Menu.Target>
                  <ActionIcon variant="subtle" color="gray" aria-label={t("points.edit")}>
                    <EllipsisVertical size={18} />
                  </ActionIcon>
                </Menu.Target>
                <Menu.Dropdown>
                  <Menu.Item onClick={() => setEditing(point)}>{t("points.edit")}</Menu.Item>
                  {!point.isMain && (
                    <Menu.Item
                      color={point.isActive ? "red" : undefined}
                      onClick={() => togglePoint(point)}
                    >
                      {point.isActive ? t("points.deactivate") : t("points.activate")}
                    </Menu.Item>
                  )}
                </Menu.Dropdown>
              </Menu>
            </Group>

            <Stack gap="xs" mt="md">
              <Text size="sm" fw={600} c="dimmed">
                {t("qr.title")}
              </Text>
              {!point.isActive && <Text size="sm">{t("points.inactiveHint")}</Text>}
              {pointQrs.length === 0 && (
                <Text size="sm" c="dimmed">
                  {t("qr.empty")}
                </Text>
              )}
              {pointQrs.map((qr) => {
                const moduleOff = !activeModules.has(qr.module);
                return (
                  <Group
                    key={qr.id}
                    justify="space-between"
                    wrap="nowrap"
                    className={styles.board__qr}
                  >
                    <UnstyledButton
                      onClick={() => setShown(qr)}
                      className={styles.board__qrMain}
                      aria-label={t("qr.open")}
                    >
                      <ModuleIcon module={qr.module} size={18} />
                      <Stack gap={0} miw={0}>
                        <Text size="sm" fw={500} truncate>
                          {qr.label ?? purposeLabel(qr)}
                        </Text>
                        <Text size="xs" c="dimmed" truncate>
                          {moduleOff ? t("qr.moduleInactive") : qr.label ? purposeLabel(qr) : null}
                        </Text>
                      </Stack>
                    </UnstyledButton>
                    <Group gap="xs" wrap="nowrap">
                      {!qr.isActive && (
                        <Badge variant="outline" color="gray">
                          {t("qr.inactive")}
                        </Badge>
                      )}
                      <Menu position="bottom-end" withinPortal>
                        <Menu.Target>
                          <ActionIcon variant="subtle" color="gray" aria-label={t("qr.open")}>
                            <EllipsisVertical size={16} />
                          </ActionIcon>
                        </Menu.Target>
                        <Menu.Dropdown>
                          <Menu.Item onClick={() => setShown(qr)}>{t("qr.open")}</Menu.Item>
                          {qr.isActive && isSingle(qr) && (
                            <Menu.Item onClick={() => reissue(qr)}>{t("qr.reissue")}</Menu.Item>
                          )}
                          {/* Второй активный QR «один на точку» включить нельзя. */}
                          {(qr.isActive ||
                            !isSingle(qr) ||
                            !hasActive(pointQrs, qr.module, qr.purpose, qr.id)) && (
                            <Menu.Item
                              color={qr.isActive ? "red" : undefined}
                              onClick={() => toggleQr(qr)}
                            >
                              {qr.isActive ? t("qr.deactivate") : t("qr.activate")}
                            </Menu.Item>
                          )}
                        </Menu.Dropdown>
                      </Menu>
                    </Group>
                  </Group>
                );
              })}
              {point.isActive &&
                activePurposes.length > 0 &&
                availablePurposes(pointQrs).length === 0 && (
                  <Text size="sm" c="dimmed">
                    {t("qr.allIssued")}
                  </Text>
                )}
              {point.isActive &&
                (activePurposes.length === 0 || availablePurposes(pointQrs).length > 0) && (
                  <Button
                    variant="light"
                    leftSection={<QrIcon size={18} />}
                    onClick={() => setIssuingFor(point)}
                    className={styles.board__issue}
                  >
                    {t("qr.issue")}
                  </Button>
                )}
            </Stack>
          </Card>
        );
      })}

      {/* На телефоне основное действие — внизу, в зоне большого пальца. */}
      <div className={styles.board__mobileAction}>
        <Button
          fullWidth
          size="md"
          leftSection={<Plus size={18} />}
          onClick={() => setEditing("new")}
        >
          {t("points.add")}
        </Button>
      </div>

      <PointFormModal
        organizationId={organizationId}
        point={editing === "new" ? null : editing}
        opened={editing !== null}
        onClose={() => setEditing(null)}
      />
      {issuingFor && (
        <IssueQrModal
          organizationId={organizationId}
          slug={slug}
          point={issuingFor}
          purposes={availablePurposes(qrCodes.filter((qr) => qr.pointId === issuingFor.id))}
          opened
          onClose={() => setIssuingFor(null)}
        />
      )}
      <QrSheetModal
        qr={shown}
        pointName={pointName(shown?.pointId ?? null)}
        purposeLabel={shown ? purposeLabel(shown) : ""}
        onClose={() => setShown(null)}
      />
    </Stack>
  );
};

export default PointsBoard;
