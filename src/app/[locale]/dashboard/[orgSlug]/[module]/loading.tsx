import PageSkeleton from "@/shared/ui/PageSkeleton";

// Переход между вкладками модуля: шапка с вкладками остаётся, страница — заглушка.
const ModuleLoading = () => <PageSkeleton rows={3} />;

export default ModuleLoading;
