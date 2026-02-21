import { useState } from "react";
import { Typography } from "antd";
import type { WorkspaceTask, Epic, TaskStatus } from "../../types";
import type { Project } from "../../services/api";
import { KanbanCard } from "./KanbanCard";

const STATUS_LABELS: Record<TaskStatus, string> = {
  pending: "Pendiente",
  in_progress: "En Progreso",
  done: "Hecho",
};

const STATUS_COLORS: Record<TaskStatus, string> = {
  pending: "#faad14",
  in_progress: "#1890ff",
  done: "#52c41a",
};

interface KanbanColumnProps {
  status: TaskStatus;
  tasks: WorkspaceTask[];
  epics: Epic[];
  projects: Project[];
  subtaskCounts: Record<string, { total: number; done: number }>;
  onDrop: (taskId: string, status: TaskStatus, position: number) => void;
  onClickTask: (task: WorkspaceTask) => void;
}

export function KanbanColumn({ status, tasks, epics, projects, subtaskCounts, onDrop, onClickTask }: KanbanColumnProps) {
  const [dragOver, setDragOver] = useState(false);

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    setDragOver(true);
  };

  const handleDragLeave = () => {
    setDragOver(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const taskId = e.dataTransfer.getData("text/plain");
    if (taskId) {
      onDrop(taskId, status, tasks.length);
    }
  };

  return (
    <div
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      style={{
        flex: 1,
        minWidth: 280,
        background: dragOver ? "#151520" : "#111111",
        borderRadius: 12,
        padding: 12,
        border: dragOver ? "2px dashed #1668dc" : "2px solid transparent",
        transition: "all 0.2s",
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
      }}
    >
      {/* Column header */}
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10, flexShrink: 0 }}>
        <div style={{ width: 8, height: 8, borderRadius: "50%", background: STATUS_COLORS[status] }} />
        <Typography.Text style={{ fontSize: 13, fontWeight: 600, color: "#d9d9d9" }}>
          {STATUS_LABELS[status]}
        </Typography.Text>
        <Typography.Text style={{ fontSize: 12, color: "#555" }}>
          {tasks.length}
        </Typography.Text>
      </div>

      {/* Cards container - scrollable */}
      <div style={{ flex: 1, overflowY: "auto", minHeight: 40 }}>
        {tasks.length === 0 ? (
          <div style={{ padding: "24px 0", textAlign: "center" }}>
            <Typography.Text style={{ color: "#404040", fontSize: 12 }}>
              Sin tareas
            </Typography.Text>
          </div>
        ) : (
          tasks.map((task) => {
            const epic = task.epicId ? epics.find((e) => e.id === task.epicId) : undefined;
            const counts = subtaskCounts[task.id] || { total: 0, done: 0 };
            return (
              <KanbanCard
                key={task.id}
                task={task}
                epic={epic}
                projects={projects}
                subtaskCount={counts.total}
                subtaskDone={counts.done}
                onClick={() => onClickTask(task)}
              />
            );
          })
        )}
      </div>
    </div>
  );
}
