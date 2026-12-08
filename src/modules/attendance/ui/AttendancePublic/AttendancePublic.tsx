import { Card, Container } from "@mantine/core";

import { createServerSupabase } from "@/shared/api/supabase/server";
import type { ModulePublicPageProps } from "@/shared/lib/module-contract";

import { attendanceApi } from "../../api/attendance";
import AttendanceCapture from "../AttendanceCapture";
import ScanErrorCard from "../ScanErrorCard";
import ScanResultCard from "../ScanResultCard";

// Страница скана QR точки: открытие уже и есть отметка. Если владелец включил проверку
// геолокации, сервер вернёт requirements — координаты соберёт браузер (AttendanceCapture).
const AttendancePublic = async ({ token }: ModulePublicPageProps) => {
  const result = await attendanceApi.scan(await createServerSupabase(), token);

  return (
    <Container size="xs" py="xl">
      <Card withBorder radius="lg" padding="xl">
        {result.ok ? (
          <ScanResultCard result={result} />
        ) : result.error === "requirements" ? (
          <AttendanceCapture token={token} requirements={result} />
        ) : (
          <ScanErrorCard error={result.error} organizationSlug={result.organizationSlug} />
        )}
      </Card>
    </Container>
  );
};

export default AttendancePublic;
