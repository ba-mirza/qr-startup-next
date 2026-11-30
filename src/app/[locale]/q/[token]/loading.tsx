import { Container } from "@mantine/core";

import PageSkeleton from "@/shared/ui/PageSkeleton";

// Скан QR: страница ждёт RPC модуля (отметка), показываем заглушку сразу.
const PublicQrLoading = () => (
  <Container size="xs" py="xl">
    <PageSkeleton rows={2} />
  </Container>
);

export default PublicQrLoading;
