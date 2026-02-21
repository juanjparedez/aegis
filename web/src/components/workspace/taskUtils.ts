import type { TaskStatus, TaskPriority } from "../../types";

export const PRIORITY_COLORS: Record<TaskPriority, string> = {
  urgent: "red",
  high: "orange",
  medium: "gold",
  low: "green",
};

export const STATUS_CONFIG: Record<TaskStatus, { color: string; label: string }> = {
  pending: { color: "#faad14", label: "Pendiente" },
  in_progress: { color: "#1668dc", label: "En Progreso" },
  done: { color: "#52c41a", label: "Hecho" },
};

export function isOverdue(dueDate: string | null): boolean {
  if (!dueDate) return false;
  return new Date(dueDate).getTime() < Date.now();
}

export function formatDueDate(dueDate: string | null): string | null {
  if (!dueDate) return null;
  const d = new Date(dueDate);
  return d.toLocaleDateString("es-AR", { day: "2-digit", month: "short" });
}
