import type { WorkspaceTask, TaskPriority } from "../types";

export function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function tokenize(text: string): Set<string> {
  return new Set(normalizeText(text).split(" ").filter((t) => t.length > 2));
}

export function jaccard(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 && b.size === 0) return 1;
  let intersection = 0;
  for (const token of a) {
    if (b.has(token)) intersection++;
  }
  const union = new Set([...a, ...b]).size;
  return union === 0 ? 0 : intersection / union;
}

export function daysSince(isoDate: string): number {
  const then = new Date(isoDate).getTime();
  return Math.max(0, Math.floor((Date.now() - then) / (1000 * 60 * 60 * 24)));
}

export function priorityWeight(priority: TaskPriority): number {
  if (priority === "urgent") return 5;
  if (priority === "high") return 4;
  if (priority === "medium") return 3;
  return 1;
}

export function computePriorityScore(task: WorkspaceTask): number {
  const urgency = task.dueDate
    ? Math.max(0, 10 - Math.min(10, daysSince(task.dueDate) * -1))
    : 3;
  const impact = priorityWeight(task.priority) * 2;
  const agePressure = task.status !== "done" ? Math.min(5, daysSince(task.updatedAt || task.createdAt)) : 0;
  return Math.round(impact + urgency + agePressure);
}

export function detectBlockers(task: WorkspaceTask): string[] {
  const blockers: string[] = [];
  const text = normalizeText(`${task.title} ${task.description}`);
  const staleDays = daysSince(task.updatedAt || task.createdAt);

  if (task.status !== "done" && staleDays >= 3) {
    blockers.push(`Sin avances visibles hace ${staleDays} días.`);
  }
  if (/esperando|blocked|bloquead|dependencia|dependenc|review pendiente|awaiting/.test(text)) {
    blockers.push("Dependencia externa detectada en la descripción.");
  }
  if (!task.dueDate && (task.priority === "high" || task.priority === "urgent")) {
    blockers.push("Prioridad alta sin fecha límite definida.");
  }
  return blockers;
}

export function getSemanticDuplicates(task: WorkspaceTask, allTasks: WorkspaceTask[]): { task: WorkspaceTask; similarity: number }[] {
  const base = tokenize(`${task.title} ${task.description}`);
  return allTasks
    .filter((other) => other.id !== task.id && !other.parentId)
    .map((other) => ({
      task: other,
      similarity: jaccard(base, tokenize(`${other.title} ${other.description}`)),
    }))
    .filter((item) => item.similarity >= 0.35)
    .sort((a, b) => b.similarity - a.similarity)
    .slice(0, 3);
}

export function suggestSubtasks(task: WorkspaceTask): string[] {
  const text = normalizeText(`${task.title} ${task.description}`);
  if (/debug|error|bug|fix|exception/.test(text)) {
    return [
      "Reproducir bug con caso mínimo",
      "Aislar causa raíz y archivo afectado",
      "Aplicar fix y validar con test específico",
    ];
  }
  if (/feature|implement|api|endpoint|integracion/.test(text)) {
    return [
      "Definir contrato de entrada/salida",
      "Implementar versión mínima funcional",
      "Agregar validaciones y caso de prueba principal",
    ];
  }
  if (/document|readme|arquitectura/.test(text)) {
    return [
      "Escribir estructura principal del documento",
      "Completar sección de contexto y decisiones",
      "Revisión final y ejemplos de uso",
    ];
  }
  return [
    "Definir alcance exacto y criterio de done",
    "Ejecutar primer paso técnico verificable",
    "Registrar resultado y siguientes pasos",
  ];
}

export function suggestNextMinimalStep(task: WorkspaceTask): string {
  const text = normalizeText(`${task.title} ${task.description}`);
  if (/debug|error|bug|fix|exception|stack/.test(text)) {
    return "Reproducir el problema con un caso mínimo y registrar el error exacto.";
  }
  if (/investig|research|analiz|benchmark/.test(text)) {
    return "Definir 3 fuentes concretas y extraer hallazgos accionables en una nota breve.";
  }
  if (/document|readme|arquitectura|adr/.test(text)) {
    return "Crear un borrador inicial con secciones vacías y completar al menos una sección hoy.";
  }
  if (/deploy|release|infra|ci|pipeline/.test(text)) {
    return "Validar checklist de pre-release en entorno local y marcar el primer ítem completado.";
  }
  return "Dividir la tarea en un entregable de 15-30 minutos y completarlo ahora.";
}

export function getStaleTaskAlerts(tasks: WorkspaceTask[], limit = 5): { task: WorkspaceTask; staleDays: number }[] {
  return tasks
    .filter((task) => task.status !== "done" && !task.parentId)
    .map((task) => ({ task, staleDays: daysSince(task.updatedAt || task.createdAt) }))
    .filter((entry) => entry.staleDays >= 3)
    .sort((a, b) => b.staleDays - a.staleDays)
    .slice(0, limit);
}
