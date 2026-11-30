import PageSkeleton from "@/shared/ui/PageSkeleton";

// Граница загрузки внутри кабинета: меню остаётся, вместо страницы — заглушка.
// Next.js заранее загружает её для ссылок меню, поэтому клик откликается сразу.
const DashboardLoading = () => <PageSkeleton />;

export default DashboardLoading;
