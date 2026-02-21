import { useState, useEffect, useCallback, useMemo } from "react";
import { Drawer, Typography, Input, Select, Tag, Space, Button, Divider, Dropdown, Popconfirm, Progress, Card, message } from "antd";
import {
  DeleteOutlined,
  BranchesOutlined,
  MoreOutlined,
  BulbOutlined,
  RobotOutlined,
  CopyOutlined,
} from "@ant-design/icons";
import type { WorkspaceTask, Epic, TaskStatus, TaskPriority } from "../../types";
import type { Project, LLMInfo } from "../../services/api";
import { updateTask, deleteTask, fetchSubtasks, createTask } from "../../services/api";
import { useTaskAssist } from "../../hooks/useTaskAssist";
import { MessageBubble } from "../MessageBubble";
import { SubtaskList } from "./SubtaskList";
import { PRIORITY_COLORS } from "./taskUtils";
import { computePriorityScore, detectBlockers, getSemanticDuplicates, suggestSubtasks } from "../../utils/taskAnalytics";

const LABEL_STYLE: React.CSSProperties = {
  textTransform: "uppercase",
  fontWeight: 600,
  fontSize: 11,
  color: "#a3a3a3",
  letterSpacing: 0.5,
  display: "block",
  marginBottom: 4,
};

// --- Component ---

interface TaskDetailPanelProps {
  task: WorkspaceTask | null;
  allTasks?: WorkspaceTask[];
  epics: Epic[];
  projects: Project[];
  onClose: () => void;
  onUpdated: () => void;
  llms?: LLMInfo[];
  selectedLLM?: string;
  sensitivity?: string;
}

export function TaskDetailPanel({ task, allTasks = [], epics, projects, onClose, onUpdated, llms, selectedLLM, sensitivity }: TaskDetailPanelProps) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [subtasks, setSubtasks] = useState<WorkspaceTask[]>([]);
  const [assistPrompt, setAssistPrompt] = useState("");

  const { streaming, content, error: assistError, startAssist, cancel: cancelAssist } = useTaskAssist();

  useEffect(() => {
    if (task) {
      setTitle(task.title);
      setDescription(task.description);
      loadSubtasks(task.id);
      setAssistPrompt("");
    }
  }, [task?.id]);

  const loadSubtasks = async (parentId: string) => {
    try {
      const result = await fetchSubtasks(parentId);
      setSubtasks(result);
    } catch {
      setSubtasks([]);
    }
  };

  const handleSaveTitle = async () => {
    if (!task || title.trim() === task.title) return;
    try {
      await updateTask(task.id, { title: title.trim() });
      onUpdated();
    } catch {
      message.error("Error al actualizar título");
    }
  };

  const handleSaveDescription = async () => {
    if (!task || description === task.description) return;
    try {
      await updateTask(task.id, { description });
      onUpdated();
    } catch {
      message.error("Error al actualizar descripción");
    }
  };

  const handleChangeStatus = async (status: TaskStatus) => {
    if (!task) return;
    try {
      await updateTask(task.id, { status });
      onUpdated();
    } catch {
      message.error("Error al cambiar estado");
    }
  };

  const handleChangePriority = async (priority: TaskPriority) => {
    if (!task) return;
    try {
      await updateTask(task.id, { priority });
      onUpdated();
    } catch {
      message.error("Error al cambiar prioridad");
    }
  };

  const handleChangeEpic = async (epicId: string | null) => {
    if (!task) return;
    try {
      await updateTask(task.id, { epicId });
      onUpdated();
    } catch {
      message.error("Error al cambiar épica");
    }
  };

  const handleChangeProjects = async (projectIds: string[]) => {
    if (!task) return;
    try {
      await updateTask(task.id, { projectIds });
      onUpdated();
    } catch {
      message.error("Error al cambiar proyectos");
    }
  };

  const handleChangeGitBranch = async (gitBranch: string | null) => {
    if (!task) return;
    try {
      await updateTask(task.id, { gitBranch });
      onUpdated();
    } catch {
      message.error("Error al cambiar branch");
    }
  };

  const handleDelete = async () => {
    if (!task) return;
    try {
      await deleteTask(task.id);
      onClose();
      onUpdated();
    } catch {
      message.error("Error al eliminar tarea");
    }
  };

  const handleToggleSubtask = async (id: string, done: boolean) => {
    try {
      await updateTask(id, { status: done ? "done" : "pending" });
      if (task) loadSubtasks(task.id);
    } catch {
      message.error("Error al actualizar subtarea");
    }
  };

  const handleAddSubtask = async (subtaskTitle: string) => {
    if (!task) return;
    try {
      await createTask({ title: subtaskTitle, description: "", parentId: task.id });
      loadSubtasks(task.id);
    } catch {
      message.error("Error al crear subtarea");
    }
  };

  const handleCreateSuggestedSubtasks = useCallback(async () => {
    if (!task) return;
    const suggestions = suggestSubtasks(task);
    try {
      for (const st of suggestions) {
        await createTask({ title: st, description: "", parentId: task.id });
      }
      loadSubtasks(task.id);
      message.success("Subtareas sugeridas creadas");
    } catch {
      message.error("Error al crear subtareas sugeridas");
    }
  }, [task]);

  const handleAssist = useCallback(() => {
    if (!task || !selectedLLM) return;
    startAssist(task.id, {
      llm: selectedLLM,
      sensitivity: sensitivity || "work",
      prompt: assistPrompt || undefined,
    });
  }, [task, selectedLLM, sensitivity, assistPrompt, startAssist]);

  const handleCopyAssist = useCallback(() => {
    if (content) navigator.clipboard.writeText(content);
  }, [content]);

  // Insights
  const insights = useMemo(() => {
    if (!task) return null;
    const score = computePriorityScore(task);
    const blockers = detectBlockers(task);
    const duplicates = getSemanticDuplicates(task, allTasks);
    const suggestedPriority: TaskPriority = score >= 15 ? "urgent" : score >= 12 ? "high" : score >= 8 ? "medium" : "low";
    return { score, blockers, duplicates, suggestedPriority };
  }, [task, allTasks]);

  if (!task) return null;

  return (
    <Drawer
      open={!!task}
      onClose={onClose}
      title="Detalle de Tarea"
      width={500}
      extra={
        <Dropdown
          trigger={["click"]}
          menu={{
            items: [
              {
                key: "delete",
                label: (
                  <Popconfirm
                    title="Eliminar tarea"
                    description="Esta acción no se puede deshacer"
                    onConfirm={handleDelete}
                    okText="Eliminar"
                    cancelText="Cancelar"
                  >
                    <span style={{ color: "#ff4d4f" }}>
                      <DeleteOutlined /> Eliminar tarea
                    </span>
                  </Popconfirm>
                ),
                danger: true,
              },
            ],
          }}
        >
          <Button type="text" icon={<MoreOutlined />} size="small" />
        </Dropdown>
      }
    >
      <Space direction="vertical" style={{ width: "100%" }} size={20}>
        {/* Title */}
        <div>
          <Typography.Text style={LABEL_STYLE}>Título</Typography.Text>
          <Input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onBlur={handleSaveTitle}
            onPressEnter={handleSaveTitle}
          />
        </div>

        {/* Description */}
        <div>
          <Typography.Text style={LABEL_STYLE}>Descripción</Typography.Text>
          <Input.TextArea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            onBlur={handleSaveDescription}
            rows={3}
          />
        </div>

        {/* Status & Priority */}
        <Space size={12}>
          <div>
            <Typography.Text style={LABEL_STYLE}>Estado</Typography.Text>
            <Select
              value={task.status}
              onChange={handleChangeStatus}
              options={[
                { label: "Pendiente", value: "pending" },
                { label: "En Progreso", value: "in_progress" },
                { label: "Hecho", value: "done" },
              ]}
              style={{ width: 140 }}
            />
          </div>
          <div>
            <Typography.Text style={LABEL_STYLE}>Prioridad</Typography.Text>
            <Select
              value={task.priority}
              onChange={handleChangePriority}
              options={[
                { label: <Tag color={PRIORITY_COLORS.urgent} style={{ margin: 0 }}>Urgente</Tag>, value: "urgent" },
                { label: <Tag color={PRIORITY_COLORS.high} style={{ margin: 0 }}>Alta</Tag>, value: "high" },
                { label: <Tag color={PRIORITY_COLORS.medium} style={{ margin: 0 }}>Media</Tag>, value: "medium" },
                { label: <Tag color={PRIORITY_COLORS.low} style={{ margin: 0 }}>Baja</Tag>, value: "low" },
              ]}
              style={{ width: 140 }}
            />
          </div>
        </Space>

        {/* Epic */}
        <div>
          <Typography.Text style={LABEL_STYLE}>Épica</Typography.Text>
          <Select
            value={task.epicId || undefined}
            onChange={(val) => handleChangeEpic(val || null)}
            allowClear
            placeholder="Sin épica"
            style={{ width: "100%" }}
            options={epics.map((e) => ({
              label: (
                <Space>
                  <div style={{ width: 8, height: 8, borderRadius: "50%", background: e.color }} />
                  {e.title}
                </Space>
              ),
              value: e.id,
            }))}
          />
        </div>

        {/* Projects */}
        <div>
          <Typography.Text style={LABEL_STYLE}>Proyectos</Typography.Text>
          <Select
            mode="multiple"
            value={task.projectIds}
            onChange={handleChangeProjects}
            placeholder="Vincular proyectos"
            style={{ width: "100%" }}
            options={projects.map((p) => ({ label: p.name, value: p.id }))}
          />
        </div>

        {/* Git Branch */}
        <div>
          <Typography.Text style={LABEL_STYLE}>
            <BranchesOutlined /> Git Branch
          </Typography.Text>
          <Input
            value={task.gitBranch || ""}
            onChange={(e) => handleChangeGitBranch(e.target.value || null)}
            placeholder="feature/..."
          />
        </div>

        <Divider style={{ margin: "4px 0" }} />

        {/* Subtasks */}
        <div>
          <Typography.Text strong>Subtareas</Typography.Text>
          <SubtaskList
            subtasks={subtasks}
            onToggle={handleToggleSubtask}
            onAdd={handleAddSubtask}
          />
          {subtasks.length === 0 && (
            <Typography.Text type="secondary" style={{ fontSize: 12, display: "block", marginTop: 8 }}>
              Agregá subtareas para dividir el trabajo, o usá las sugerencias de IA abajo.
            </Typography.Text>
          )}
        </div>

        <Divider style={{ margin: "4px 0" }} />

        {/* Insights Card */}
        {insights && (
          <Card
            size="small"
            title={<><BulbOutlined style={{ color: "#1668dc" }} /> Insights inteligentes</>}
            style={{
              borderLeft: "3px solid #1668dc",
              background: "#1a1a1a",
            }}
            bodyStyle={{ padding: 12 }}
          >
            <Space direction="vertical" style={{ width: "100%" }} size={10}>
              {/* Priority score */}
              <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                <Progress
                  type="circle"
                  size={40}
                  percent={Math.min(100, insights.score * 5)}
                  format={() => insights.score}
                  strokeColor={insights.score >= 15 ? "#ff4d4f" : insights.score >= 10 ? "#fa8c16" : "#1668dc"}
                />
                <div>
                  <Typography.Text style={{ fontSize: 12, color: "#a3a3a3" }}>
                    Score prioridad: {insights.score} — sugerida:{" "}
                    <Tag color={PRIORITY_COLORS[insights.suggestedPriority]} style={{ fontSize: 11 }}>
                      {insights.suggestedPriority}
                    </Tag>
                  </Typography.Text>
                </div>
              </div>

              {/* Blockers */}
              <div>
                <Typography.Text style={{ fontSize: 12, color: "#a3a3a3" }}>Bloqueos:</Typography.Text>
                {insights.blockers.length === 0 ? (
                  <Tag color="green" style={{ marginLeft: 8, fontSize: 11 }}>Sin bloqueos</Tag>
                ) : (
                  <div style={{ marginTop: 4 }}>
                    {insights.blockers.map((b, idx) => (
                      <Tag key={idx} color="red" style={{ fontSize: 11, marginBottom: 2 }}>{b}</Tag>
                    ))}
                  </div>
                )}
              </div>

              {/* Duplicates */}
              <div>
                <Typography.Text style={{ fontSize: 12, color: "#a3a3a3" }}>Posibles duplicados:</Typography.Text>
                {insights.duplicates.length === 0 ? (
                  <Tag color="green" style={{ marginLeft: 8, fontSize: 11 }}>Sin duplicados</Tag>
                ) : (
                  <div style={{ marginTop: 4 }}>
                    {insights.duplicates.map((d) => (
                      <Tag key={d.task.id} color="gold" style={{ fontSize: 11, marginBottom: 2, cursor: "pointer" }}>
                        {d.task.title} ({Math.round(d.similarity * 100)}%)
                      </Tag>
                    ))}
                  </div>
                )}
              </div>

              {/* Suggest subtasks */}
              <Button
                size="small"
                icon={<BulbOutlined />}
                type="primary"
                onClick={handleCreateSuggestedSubtasks}
              >
                Crear subtareas sugeridas
              </Button>
            </Space>
          </Card>
        )}

        <Divider style={{ margin: "4px 0" }} />

        {/* AI Assist Card */}
        {selectedLLM && (
          <Card
            size="small"
            title={<><RobotOutlined style={{ color: "#1668dc" }} /> Asistente AEGIS</>}
            style={{
              border: "1px solid #1668dc",
              background: "#111827",
            }}
            bodyStyle={{ padding: 12 }}
          >
            <Space direction="vertical" style={{ width: "100%" }} size={8}>
              <Input.TextArea
                value={assistPrompt}
                onChange={(e) => setAssistPrompt(e.target.value)}
                placeholder="Prompt personalizado (opcional)"
                autoSize={{ minRows: 1, maxRows: 3 }}
                disabled={streaming}
                style={{ background: "#1f1f1f", borderColor: "#303030" }}
              />
              <Space>
                {streaming ? (
                  <Button danger onClick={cancelAssist}>Cancelar</Button>
                ) : (
                  <Button type="primary" icon={<RobotOutlined />} onClick={handleAssist}>
                    Enviar
                  </Button>
                )}
                {content && !streaming && (
                  <Button icon={<CopyOutlined />} onClick={handleCopyAssist}>
                    Copiar
                  </Button>
                )}
              </Space>
              {assistError && (
                <div style={{ padding: "8px 12px", background: "#2a1215", border: "1px solid #58181c", borderRadius: 6, color: "#e5737a", fontSize: 12 }}>
                  {assistError}
                </div>
              )}
              {(streaming || content) && (
                <MessageBubble role="assistant" content={content} streaming={streaming} />
              )}
            </Space>
          </Card>
        )}

        <Typography.Text type="secondary" style={{ fontSize: 11 }}>
          Creada: {task.createdAt}
        </Typography.Text>
      </Space>
    </Drawer>
  );
}
