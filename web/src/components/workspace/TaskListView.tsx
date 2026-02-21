import { Table, Tag, Tooltip, Empty } from "antd";
import { BranchesOutlined, CalendarOutlined } from "@ant-design/icons";
import type { WorkspaceTask, Epic, TaskStatus, TaskPriority } from "../../types";
import type { Project } from "../../services/api";
import type { ColumnsType } from "antd/es/table";
import { PRIORITY_COLORS, STATUS_CONFIG, isOverdue, formatDueDate } from "./taskUtils";

const STATUS_ORDER: TaskStatus[] = ["pending", "in_progress", "done"];

const PRIORITY_SHORT: Record<TaskPriority, string> = {
  urgent: "URG",
  high: "ALT",
  medium: "MED",
  low: "BAJ",
};

const PRIORITY_HEX: Record<string, string> = {
  red: "#ff4d4f",
  orange: "#fa8c16",
  gold: "#fadb14",
  green: "#52c41a",
};

interface TaskListViewProps {
  tasks: WorkspaceTask[];
  epics: Epic[];
  projects: Project[];
  subtaskCounts: Record<string, { total: number; done: number }>;
  onClickTask: (task: WorkspaceTask) => void;
  onUpdateStatus: (taskId: string, status: TaskStatus) => void;
  onUpdatePriority: (taskId: string, priority: TaskPriority) => void;
}

export function TaskListView({ tasks, epics, projects, subtaskCounts, onClickTask, onUpdateStatus, onUpdatePriority }: TaskListViewProps) {
  const cycleStatus = (task: WorkspaceTask) => {
    const idx = STATUS_ORDER.indexOf(task.status);
    const next = STATUS_ORDER[(idx + 1) % STATUS_ORDER.length];
    onUpdateStatus(task.id, next);
  };

  const cyclePriority = (task: WorkspaceTask) => {
    const order: TaskPriority[] = ["low", "medium", "high", "urgent"];
    const idx = order.indexOf(task.priority);
    const next = order[(idx + 1) % order.length];
    onUpdatePriority(task.id, next);
  };

  const columns: ColumnsType<WorkspaceTask> = [
    {
      title: "",
      key: "statusDot",
      width: 32,
      render: (_: unknown, record) => (
        <Tooltip title={`${STATUS_CONFIG[record.status].label} — click para cambiar`}>
          <div
            onClick={(e) => { e.stopPropagation(); cycleStatus(record); }}
            style={{
              width: 10,
              height: 10,
              borderRadius: "50%",
              background: STATUS_CONFIG[record.status].color,
              cursor: "pointer",
              transition: "transform 0.15s",
              margin: "0 auto",
            }}
            onMouseEnter={(e) => { (e.target as HTMLElement).style.transform = "scale(1.3)"; }}
            onMouseLeave={(e) => { (e.target as HTMLElement).style.transform = "scale(1)"; }}
          />
        </Tooltip>
      ),
    },
    {
      title: "TITULO",
      dataIndex: "title",
      key: "title",
      sorter: (a, b) => a.title.localeCompare(b.title),
      render: (title: string, record) => {
        const epic = record.epicId ? epics.find((e) => e.id === record.epicId) : undefined;
        const counts = subtaskCounts[record.id];
        return (
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            {epic && <div style={{ width: 3, height: 14, background: epic.color, borderRadius: 2, flexShrink: 0 }} />}
            <span
              onClick={() => onClickTask(record)}
              style={{ cursor: "pointer", color: "#d9d9d9", fontSize: 13 }}
            >
              {title}
            </span>
            {record.gitBranch && (
              <Tooltip title={record.gitBranch}>
                <BranchesOutlined style={{ fontSize: 11, color: "#444", flexShrink: 0 }} />
              </Tooltip>
            )}
            {counts && counts.total > 0 && (
              <span style={{ fontSize: 10, color: "#555", flexShrink: 0 }}>
                {counts.done}/{counts.total}
              </span>
            )}
          </div>
        );
      },
    },
    {
      title: "PRIORIDAD",
      dataIndex: "priority",
      key: "priority",
      width: 80,
      sorter: (a, b) => {
        const order = { urgent: 0, high: 1, medium: 2, low: 3 };
        return order[a.priority] - order[b.priority];
      },
      render: (priority: TaskPriority, record) => {
        const colorName = PRIORITY_COLORS[priority];
        const hex = PRIORITY_HEX[colorName] || "#888";
        return (
          <Tooltip title="Click para cambiar">
            <Tag
              onClick={(e) => { e.stopPropagation(); cyclePriority(record); }}
              style={{
                cursor: "pointer",
                margin: 0,
                fontSize: 10,
                fontWeight: 600,
                letterSpacing: 0.5,
                padding: "0 6px",
                lineHeight: "18px",
                background: `${hex}15`,
                color: hex,
                borderColor: `${hex}30`,
              }}
            >
              {PRIORITY_SHORT[priority]}
            </Tag>
          </Tooltip>
        );
      },
    },
    {
      title: "VENCIMIENTO",
      dataIndex: "dueDate",
      key: "dueDate",
      width: 110,
      sorter: (a, b) => {
        if (!a.dueDate && !b.dueDate) return 0;
        if (!a.dueDate) return 1;
        if (!b.dueDate) return -1;
        return new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime();
      },
      render: (dueDate: string | null) => {
        const formatted = formatDueDate(dueDate);
        if (!formatted) return null;
        const overdue = isOverdue(dueDate);
        return (
          <span style={{ fontSize: 11, color: overdue ? "#ff4d4f" : "#666", fontWeight: overdue ? 600 : 400 }}>
            <CalendarOutlined style={{ fontSize: 10, marginRight: 3 }} />
            {formatted}
          </span>
        );
      },
    },
    {
      title: "PROYECTO",
      key: "projects",
      width: 140,
      render: (_: unknown, record) => (
        <div style={{ display: "flex", gap: 4 }}>
          {record.projectIds.slice(0, 2).map((pid) => {
            const proj = projects.find((p) => p.id === pid);
            return proj ? (
              <span key={pid} style={{
                fontSize: 10,
                color: "#777",
                background: "#1a1a1a",
                padding: "1px 6px",
                borderRadius: 4,
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
                maxWidth: 100,
                display: "inline-block",
              }}>
                {proj.name}
              </span>
            ) : null;
          })}
        </div>
      ),
    },
  ];

  if (tasks.length === 0) {
    return (
      <div style={{ padding: 48, textAlign: "center" }}>
        <Empty
          image={Empty.PRESENTED_IMAGE_SIMPLE}
          description="No hay tareas que coincidan con los filtros"
        />
      </div>
    );
  }

  return (
    <Table<WorkspaceTask>
      columns={columns}
      dataSource={tasks}
      rowKey="id"
      size="small"
      pagination={false}
      style={{ padding: "8px 16px" }}
      className="aegis-task-table"
      onRow={(record) => ({
        onClick: () => onClickTask(record),
        style: { cursor: "pointer" },
      })}
    />
  );
}
