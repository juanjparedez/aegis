import type { WorkspaceTask, Epic, TaskStatus } from "../../types";
import type { Project } from "../../services/api";
import { KanbanColumn } from "./KanbanColumn";

const COLUMNS: TaskStatus[] = ["pending", "in_progress", "done"];

interface KanbanBoardProps {
  tasks: WorkspaceTask[];
  epics: Epic[];
  projects: Project[];
  subtaskCounts: Record<string, { total: number; done: number }>;
  onDrop: (taskId: string, status: TaskStatus, position: number) => void;
  onClickTask: (task: WorkspaceTask) => void;
}

export function KanbanBoard({ tasks, epics, projects, subtaskCounts, onDrop, onClickTask }: KanbanBoardProps) {
  return (
    <div style={{ display: "flex", gap: 12, padding: 12, overflow: "auto", height: "100%" }}>
      {COLUMNS.map((status) => (
        <KanbanColumn
          key={status}
          status={status}
          tasks={tasks.filter((t) => t.status === status).sort((a, b) => a.position - b.position)}
          epics={epics}
          projects={projects}
          subtaskCounts={subtaskCounts}
          onDrop={onDrop}
          onClickTask={onClickTask}
        />
      ))}
    </div>
  );
}
