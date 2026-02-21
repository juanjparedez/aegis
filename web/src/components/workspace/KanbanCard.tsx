import { useState } from "react";
import { Tooltip } from "antd";
import { BranchesOutlined, CalendarOutlined } from "@ant-design/icons";
import type { WorkspaceTask, Epic } from "../../types";
import type { Project } from "../../services/api";
import { PRIORITY_COLORS, isOverdue, formatDueDate } from "./taskUtils";

const PRIORITY_LABELS: Record<string, string> = {
  urgent: "Urgente",
  high: "Alta",
  medium: "Media",
  low: "Baja",
};

interface KanbanCardProps {
  task: WorkspaceTask;
  epic?: Epic;
  projects: Project[];
  subtaskCount: number;
  subtaskDone: number;
  onClick: () => void;
}

export function KanbanCard({ task, epic, projects, subtaskCount, subtaskDone, onClick }: KanbanCardProps) {
  const [hovered, setHovered] = useState(false);
  const dueDateFormatted = formatDueDate(task.dueDate);
  const overdue = isOverdue(task.dueDate);
  const subtaskPct = subtaskCount > 0 ? Math.round((subtaskDone / subtaskCount) * 100) : 0;

  return (
    <div
      onClick={onClick}
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData("text/plain", task.id);
        e.dataTransfer.effectAllowed = "move";
      }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        marginBottom: 6,
        background: hovered ? "#1e1e1e" : "#1a1a1a",
        border: `1px solid ${hovered ? "#353535" : "#252525"}`,
        borderLeft: epic ? `3px solid ${epic.color}` : `1px solid ${hovered ? "#353535" : "#252525"}`,
        borderRadius: 10,
        padding: "10px 12px",
        cursor: "grab",
        transition: "all 0.15s ease",
      }}
    >
      {/* Row 1: Priority dot + label ... due date */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 6 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <div style={{
            width: 7,
            height: 7,
            borderRadius: "50%",
            background: PRIORITY_COLORS[task.priority] === "red" ? "#ff4d4f"
              : PRIORITY_COLORS[task.priority] === "orange" ? "#fa8c16"
              : PRIORITY_COLORS[task.priority] === "gold" ? "#fadb14"
              : "#52c41a",
            flexShrink: 0,
          }} />
          <span style={{ fontSize: 11, color: "#666", textTransform: "lowercase" }}>
            {PRIORITY_LABELS[task.priority]}
          </span>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          {task.gitBranch && (
            <Tooltip title={task.gitBranch}>
              <BranchesOutlined style={{ fontSize: 11, color: "#555" }} />
            </Tooltip>
          )}
          {dueDateFormatted && (
            <span style={{
              fontSize: 11,
              color: overdue ? "#ff4d4f" : "#555",
              fontWeight: overdue ? 600 : 400,
              display: "flex",
              alignItems: "center",
              gap: 3,
            }}>
              <CalendarOutlined style={{ fontSize: 10 }} />
              {dueDateFormatted}
            </span>
          )}
        </div>
      </div>

      {/* Row 2: Title */}
      <div style={{
        fontSize: 13,
        fontWeight: 500,
        color: "#e0e0e0",
        lineHeight: 1.4,
        marginBottom: (subtaskCount > 0 || task.projectIds.length > 0) ? 8 : 0,
        display: "-webkit-box",
        WebkitLineClamp: 2,
        WebkitBoxOrient: "vertical" as const,
        overflow: "hidden",
      }}>
        {task.title}
      </div>

      {/* Row 3: Project tags + subtask progress */}
      {(task.projectIds.length > 0 || subtaskCount > 0) && (
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
          <div style={{ display: "flex", gap: 4, overflow: "hidden", flex: 1 }}>
            {task.projectIds.slice(0, 2).map((pid) => {
              const proj = projects.find((p) => p.id === pid);
              return proj ? (
                <span key={pid} style={{
                  fontSize: 10,
                  color: "#888",
                  background: "#222",
                  padding: "1px 6px",
                  borderRadius: 4,
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  maxWidth: 120,
                }}>
                  {proj.name}
                </span>
              ) : null;
            })}
          </div>
          {subtaskCount > 0 && (
            <div style={{ display: "flex", alignItems: "center", gap: 4, flexShrink: 0 }}>
              <div style={{
                width: 40,
                height: 3,
                background: "#252525",
                borderRadius: 2,
                overflow: "hidden",
              }}>
                <div style={{
                  width: `${subtaskPct}%`,
                  height: "100%",
                  background: subtaskPct === 100 ? "#52c41a" : "#1668dc",
                  borderRadius: 2,
                  transition: "width 0.2s",
                }} />
              </div>
              <span style={{ fontSize: 10, color: "#666" }}>{subtaskDone}/{subtaskCount}</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
