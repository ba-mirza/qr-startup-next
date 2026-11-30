import { Skeleton, Stack } from "@mantine/core";

import styles from "./PageSkeleton.module.sass";

type Props = { rows?: number };

// Заглушка страницы для loading.tsx: показывается сразу после клика, пока сервер рендерит.
const PageSkeleton = ({ rows = 3 }: Props) => (
  <Stack gap="lg" className={styles.skeleton} aria-busy>
    <Skeleton height={32} width="40%" radius="md" />
    {Array.from({ length: rows }, (_, index) => (
      <Skeleton key={index} height={72} radius="md" />
    ))}
  </Stack>
);

export default PageSkeleton;
