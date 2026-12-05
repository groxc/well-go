import { notFound } from "next/navigation";
import { TaskWorkbench } from "@/components/TaskWorkbench";
import { TASKS, getAdjacentTasks, getModuleBySlug, getTaskById } from "@/data/course";

export function generateStaticParams() {
  return TASKS.map((t) => ({ id: t.id }));
}

export default async function TaskPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const task = getTaskById(id);
  if (!task) {
    notFound();
  }
  const courseModule = getModuleBySlug(task.moduleSlug);
  if (!courseModule) {
    notFound();
  }
  const { prev, next } = getAdjacentTasks(id);

  return (
    <TaskWorkbench
      task={task}
      courseModule={courseModule}
      prevTask={prev}
      nextTask={next}
    />
  );
}
