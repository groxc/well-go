import { notFound } from "next/navigation";
import { ModuleTheoryView } from "@/components/ModuleTheoryView";
import { MODULES, getModuleBySlug, getTasksByModule } from "@/data/course";

export function generateStaticParams() {
  return MODULES.map((m) => ({ slug: m.slug }));
}

export default async function ModulePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const courseModule = getModuleBySlug(slug);
  if (!courseModule) {
    notFound();
  }
  const tasks = getTasksByModule(slug);
  const nextModule =
    MODULES.find(
      (m) =>
        (m.courseId ?? "go-backend") === (courseModule.courseId ?? "go-backend") &&
        m.order === courseModule.order + 1
    ) ?? null;

  return (
    <ModuleTheoryView
      courseModule={courseModule}
      tasks={tasks}
      nextModule={nextModule}
    />
  );
}
