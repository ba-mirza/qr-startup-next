import { Container } from "@mantine/core";

import PageSkeleton from "@/shared/ui/PageSkeleton";

const StaffLoading = () => (
  <Container size="xs" py="xl">
    <PageSkeleton rows={2} />
  </Container>
);

export default StaffLoading;
