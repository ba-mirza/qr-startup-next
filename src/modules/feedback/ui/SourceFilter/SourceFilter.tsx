"use client";

import { Select } from "@mantine/core";
import { useTranslations } from "next-intl";

import { useOrganizationPointsQuery } from "@/entities/point";
import { useOrganizationQrCodesQuery } from "@/entities/qr";
import { ModuleKey } from "@/shared/config/site";

import { FeedbackQrPurpose } from "../../model/keys";

type Value = { pointId: string | null; qrCodeId: string | null };

type Props = Value & {
  organizationId: string;
  onChange: (value: Value) => void;
};

// Фильтр по точке и QR опроса. QR показываем только выбранной точки.
const SourceFilter = ({ organizationId, pointId, qrCodeId, onChange }: Props) => {
  const t = useTranslations("feedback.filters");
  const points = useOrganizationPointsQuery(organizationId);
  const qrCodes = useOrganizationQrCodesQuery(organizationId);

  const surveyQrs = (qrCodes.data ?? []).filter(
    (qr) =>
      qr.module === ModuleKey.Feedback &&
      qr.purpose === FeedbackQrPurpose.Review &&
      (pointId === null || qr.pointId === pointId),
  );
  const pointName = (id: string | null) =>
    points.data?.find((point) => point.id === id)?.name ?? "";

  return (
    <>
      <Select
        label={t("point")}
        placeholder={t("allPoints")}
        data={(points.data ?? []).map((point) => ({ value: point.id, label: point.name }))}
        value={pointId}
        onChange={(next) =>
          onChange({
            pointId: next,
            qrCodeId:
              next && qrCodes.data?.find((qr) => qr.id === qrCodeId)?.pointId !== next
                ? null
                : qrCodeId,
          })
        }
        clearable
        searchable
      />
      <Select
        label={t("qr")}
        placeholder={t("allQr")}
        data={surveyQrs.map((qr) => ({
          value: qr.id,
          label: [qr.label ?? t("qrUnnamed"), pointId ? null : pointName(qr.pointId)]
            .filter(Boolean)
            .join(" · "),
        }))}
        value={qrCodeId}
        onChange={(next) => onChange({ pointId, qrCodeId: next })}
        clearable
        searchable
        disabled={!surveyQrs.length}
      />
    </>
  );
};

export default SourceFilter;
