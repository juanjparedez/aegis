import { useState, useEffect } from "react";
import { Modal, Typography, Progress, List, Tag, Space, Divider } from "antd";
import type { Epic, WorkspaceTask, EpicProgress } from "../../types";
import type { Project } from "../../services/api";
import { fetchEpicProgress, fetchEpicTasks } from "../../services/api";

const PRIORITY_COLORS: Record<string, string> = {
  urgent: "red",
  high: "orange",
  medium: "blue",
  low: "default",
};

const STATUS_LABELS: Record<string, string> = {
  pending: "Pendiente",
  in_progress: "En Progreso",
  done: "Hecho",
};

interface EpicDetailModalProps {
  epic: Epic | null;
  projects: Project[];
  onClose: () => void;
  onClickTask: (task: WorkspaceTask) => void;
}

export function EpicDetailModal({ epic, projects, onClose, onClickTask }: EpicDetailModalProps) {
  const [progress, setProgress] = useState<EpicProgress | null>(null);
  const [tasks, setTasks] = useState<WorkspaceTask[]>([]);

  useEffect(() => {
    if (epic) {
      fetchEpicProgress(epic.id).then(setProgress).catch(() => setProgress(null));
      fetchEpicTasks(epic.id).then(setTasks).catch(() => setTasks([]));
    }
  }, [epic?.id]);

  if (!epic) return null;

  const percent = progress && progress.total > 0 ? Math.round((progress.done / progress.total) * 100) : 0;
  const linkedProjects = projects.filter((p) => epic.projectIds.includes(p.id));

  return (
    <Modal
      title={
        <Space>
          <div style={{ width: 12, height: 12, borderRadius: "50%", background: epic.color }} />
          {epic.title}
        </Space>
      }
      open={!!epic}
      onCancel={onClose}
      footer={null}
      width={560}
    >
      <Typography.Paragraph type="secondary">{epic.description}</Typography.Paragraph>

      <Space size={8} style={{ marginBottom: 16 }}>
        <Tag color={PRIORITY_COLORS[epic.priority]}>{epic.priority}</Tag>
        <Tag>{epic.status}</Tag>
        {epic.label && <Tag color="purple">{epic.label}</Tag>}
      </Space>

      {linkedProjects.length > 0 && (
        <div style={{ marginBottom: 16 }}>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>Proyectos:</Typography.Text>
          <Space size={4} style={{ marginLeft: 8 }}>
            {linkedProjects.map((p) => <Tag key={p.id}>{p.name}</Tag>)}
          </Space>
        </div>
      )}

      <Divider style={{ margin: "12px 0" }} />

      <Typography.Text strong>Progreso</Typography.Text>
      {progress && (
        <div style={{ marginTop: 8, marginBottom: 16 }}>
          <Progress percent={percent} format={() => `${progress.done}/${progress.total}`} />
          <Space size={16} style={{ marginTop: 4 }}>
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              Pendientes: {progress.pending}
            </Typography.Text>
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              En progreso: {progress.inProgress}
            </Typography.Text>
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              Hechas: {progress.done}
            </Typography.Text>
          </Space>
        </div>
      )}

      <Typography.Text strong>Tareas ({tasks.length})</Typography.Text>
      <List
        size="small"
        dataSource={tasks}
        renderItem={(task) => (
          <List.Item
            style={{ cursor: "pointer", padding: "6px 8px" }}
            onClick={() => { onClose(); onClickTask(task); }}
          >
            <Space>
              <Tag color={task.status === "done" ? "green" : task.status === "in_progress" ? "blue" : "default"}>
                {STATUS_LABELS[task.status]}
              </Tag>
              <Typography.Text>{task.title}</Typography.Text>
            </Space>
          </List.Item>
        )}
        locale={{ emptyText: "Sin tareas vinculadas" }}
        style={{ marginTop: 8 }}
      />
    </Modal>
  );
}
