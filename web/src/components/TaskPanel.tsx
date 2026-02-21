import { useState, useEffect, useCallback } from "react";
import { Typography, Tag, Select, Input, Button, Space, Empty, Popconfirm, Collapse, Spin, Row, Col, Modal, message } from "antd";
import {
  ClockCircleOutlined,
  SyncOutlined,
  CheckCircleOutlined,
  DeleteOutlined,
  RobotOutlined,
  CopyOutlined,
  PlusOutlined,
  FileTextOutlined,
} from "@ant-design/icons";
import { TaskCreateModal } from "./TaskCreateModal";
import { MessageBubble } from "./MessageBubble";
import { useTaskAssist } from "../hooks/useTaskAssist";
import {
  fetchTasks,
  createTask,
  updateTask,
  deleteTask,
  type Task,
  type TaskStatus,
  type TaskPriority,
  type CreateTaskInput,
  type LLMInfo,
} from "../services/api";

interface TaskPanelProps {
  statusFilter?: TaskStatus;
  onChangeStatusFilter: (filter: "all" | "pending" | "in_progress" | "done") => void;
  showCreate: boolean;
  onOpenCreate: () => void;
  onCloseCreate: () => void;
  llms: LLMInfo[];
  selectedLLM: string;
  onSelectLLM: (llm: string) => void;
  sensitivity: string;
}

const STATUS_ICONS: Record<TaskStatus, React.ReactNode> = {
  pending: <ClockCircleOutlined style={{ color: "#faad14" }} />,
  in_progress: <SyncOutlined spin style={{ color: "#1668dc" }} />,
  done: <CheckCircleOutlined style={{ color: "#52c41a" }} />,
};

const PRIORITY_COLORS: Record<TaskPriority, string> = {
  low: "default",
  medium: "blue",
  high: "orange",
  urgent: "red",
};

function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function tokenize(text: string): Set<string> {
  return new Set(normalizeText(text).split(" ").filter((t) => t.length > 2));
}

function jaccard(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 && b.size === 0) return 1;
  let intersection = 0;
  for (const token of a) {
    if (b.has(token)) intersection++;
  }
  const union = new Set([...a, ...b]).size;
  return union === 0 ? 0 : intersection / union;
}

function daysSince(isoDate: string): number {
  const then = new Date(isoDate).getTime();
  const now = Date.now();
  return Math.max(0, Math.floor((now - then) / (1000 * 60 * 60 * 24)));
}

function priorityWeight(priority: TaskPriority): number {
  if (priority === "urgent") return 5;
  if (priority === "high") return 4;
  if (priority === "medium") return 3;
  return 1;
}

export function TaskPanel({
  statusFilter,
  onChangeStatusFilter,
  showCreate,
  onOpenCreate,
  onCloseCreate,
  llms,
  selectedLLM,
  onSelectLLM,
  sensitivity,
}: TaskPanelProps) {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [selectedTask, setSelectedTask] = useState<Task | null>(null);
  const [loading, setLoading] = useState(false);
  const [assistPrompt, setAssistPrompt] = useState("");
  const [showJsonImport, setShowJsonImport] = useState(false);
  const [jsonInput, setJsonInput] = useState("");
  const [messageApi, contextHolder] = message.useMessage();

  const getSemanticDuplicates = useCallback((task: Task) => {
    const base = tokenize(`${task.title} ${task.description}`);
    return tasks
      .filter((other) => other.id !== task.id)
      .map((other) => {
        const otherTokens = tokenize(`${other.title} ${other.description}`);
        const similarity = jaccard(base, otherTokens);
        return { task: other, similarity };
      })
      .filter((item) => item.similarity >= 0.35)
      .sort((a, b) => b.similarity - a.similarity)
      .slice(0, 3);
  }, [tasks]);

  const suggestNextMinimalStep = useCallback((task: Task): string => {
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
  }, []);

  const detectBlockers = useCallback((task: Task): string[] => {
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
  }, []);

  const computePriorityScore = useCallback((task: Task) => {
    const urgency = task.dueDate
      ? Math.max(0, 10 - Math.min(10, daysSince(task.dueDate) * -1))
      : 3;
    const impact = priorityWeight(task.priority) * 2;
    const agePressure = task.status !== "done" ? Math.min(5, daysSince(task.updatedAt || task.createdAt)) : 0;
    const score = impact + urgency + agePressure;
    return Math.round(score);
  }, []);

  const suggestSubtasks = useCallback((task: Task): string[] => {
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
  }, []);

  const staleTaskAlerts = tasks
    .filter((task) => task.status !== "done")
    .map((task) => ({ task, staleDays: daysSince(task.updatedAt || task.createdAt) }))
    .filter((entry) => entry.staleDays >= 3)
    .sort((a, b) => b.staleDays - a.staleDays)
    .slice(0, 5);

  const { streaming, content, error: assistError, startAssist, cancel: cancelAssist } = useTaskAssist();

  const loadTasks = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchTasks(statusFilter);
      setTasks(data);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    loadTasks();
  }, [loadTasks]);

  const handleCreate = async (input: CreateTaskInput) => {
    try {
      const task = await createTask(input);
      setTasks((prev) => [task, ...prev]);
      setSelectedTask(task);
      onCloseCreate();
    } catch {
      // ignore
    }
  };

  const handleJsonImport = async () => {
    try {
      const parsed = JSON.parse(jsonInput);
      const items = Array.isArray(parsed) ? parsed : [parsed];
      let count = 0;

      for (const item of items) {
        if (!item.title || !item.description) {
          continue; // Skip invalid items
        }
        await createTask({
          title: item.title,
          description: item.description,
          priority: item.priority || "medium",
          category: item.category,
          dueDate: item.dueDate
        });
        count++;
      }

      messageApi.success(`${count} tareas importadas correctamente`);
      setShowJsonImport(false);
      setJsonInput("");
      loadTasks();
    } catch (err) {
      messageApi.error("Error al parsear JSON: " + (err as Error).message);
    }
  };

  const handleStatusChange = async (status: TaskStatus) => {
    if (!selectedTask) return;
    try {
      const updated = await updateTask(selectedTask.id, { status });
      setSelectedTask(updated);
      setTasks((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
    } catch {
      // ignore
    }
  };

  const handlePriorityChange = async (priority: TaskPriority) => {
    if (!selectedTask) return;
    try {
      const updated = await updateTask(selectedTask.id, { priority });
      setSelectedTask(updated);
      setTasks((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
    } catch {
      // ignore
    }
  };

  const handleDelete = async () => {
    if (!selectedTask) return;
    try {
      await deleteTask(selectedTask.id);
      setTasks((prev) => prev.filter((t) => t.id !== selectedTask.id));
      setSelectedTask(null);
    } catch {
      // ignore
    }
  };

  const handleAssist = () => {
    if (!selectedTask) return;
    startAssist(selectedTask.id, {
      llm: selectedLLM,
      sensitivity,
      prompt: assistPrompt || undefined,
    });
  };

  const handleCopyAssist = () => {
    if (content) {
      navigator.clipboard.writeText(content);
    }
  };

  const handleApplySuggestedPriority = async (task: Task, suggested: TaskPriority) => {
    try {
      const updated = await updateTask(task.id, { priority: suggested });
      setTasks((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
      if (selectedTask?.id === updated.id) setSelectedTask(updated);
      messageApi.success(`Prioridad actualizada a ${suggested}`);
    } catch {
      messageApi.error("No pude actualizar la prioridad");
    }
  };

  const handleCreateSuggestedSubtasks = async (task: Task) => {
    const subtasks = suggestSubtasks(task);
    try {
      for (const title of subtasks) {
        await createTask({
          title: `${task.title}: ${title}`,
          description: `Subtarea sugerida automáticamente para: ${task.title}`,
          priority: task.priority,
          category: task.category || task.title,
        });
      }
      messageApi.success("Subtareas creadas");
      loadTasks();
    } catch {
      messageApi.error("No pude crear subtareas");
    }
  };

  return (
    <>
      {contextHolder}
      {/* Header con botón y filtro */}
      <div style={{ padding: "16px 24px", borderBottom: "1px solid #303030" }}>
        <Row gutter={16} align="middle">
          <Col flex="auto">
            <Typography.Title level={4} style={{ margin: 0 }}>
              Tareas
            </Typography.Title>
          </Col>
          <Col>
            <Select
              value={statusFilter || "all"}
              onChange={(val) => onChangeStatusFilter(val as any)}
              style={{ width: 140 }}
              options={[
                { label: "Todas", value: "all" },
                { label: "Pendientes", value: "pending" },
                { label: "En progreso", value: "in_progress" },
                { label: "Listas", value: "done" },
              ]}
            />
          </Col>
          <Col>
            <Space>
              <Button icon={<FileTextOutlined />} onClick={() => setShowJsonImport(true)}>
                Importar JSON
              </Button>
              <Button type="primary" icon={<PlusOutlined />} onClick={onOpenCreate}>
                Nueva tarea
              </Button>
            </Space>
          </Col>
        </Row>
      </div>

      <div style={{ display: "flex", height: "calc(100% - 73px)" }}>
        {/* Task list (left) */}
        <div
          style={{
            width: 320,
            borderRight: "1px solid #303030",
            overflowY: "auto",
            background: "#0f0f0f",
          }}
        >
          {loading ? (
            <div style={{ padding: 24, textAlign: "center" }}><Spin /></div>
          ) : tasks.length === 0 ? (
            <Empty
              description="No hay tareas"
              image={Empty.PRESENTED_IMAGE_SIMPLE}
              style={{ marginTop: 48 }}
            />
          ) : (
            tasks.map((task) => (
              <div
                key={task.id}
                onClick={() => setSelectedTask(task)}
                style={{
                  padding: "12px 16px",
                  borderBottom: "1px solid #1f1f1f",
                  cursor: "pointer",
                  background: selectedTask?.id === task.id ? "#1f1f1f" : "transparent",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  {STATUS_ICONS[task.status]}
                  <Typography.Text
                    ellipsis
                    style={{ flex: 1, color: "#e5e5e5", fontWeight: 500 }}
                  >
                    {task.title}
                  </Typography.Text>
                </div>
                <div style={{ marginTop: 4, display: "flex", gap: 4 }}>
                  <Tag color={PRIORITY_COLORS[task.priority]} style={{ fontSize: 11 }}>
                    {task.priority}
                  </Tag>
                  {task.category && (
                    <Tag style={{ fontSize: 11 }}>{task.category}</Tag>
                  )}
                </div>
              </div>
            ))
          )}
        </div>

        {/* Task detail (right) */}
        <div style={{ flex: 1, overflowY: "auto", padding: "16px 24px" }}>
          {staleTaskAlerts.length > 0 && (
            <div style={{ marginBottom: 12, border: "1px solid #7f1d1d", borderRadius: 8, padding: 10, background: "#2a1215" }}>
              <Typography.Text style={{ color: "#ff9c9c", fontWeight: 500 }}>Alertas de estancamiento</Typography.Text>
              <div style={{ marginTop: 6, display: "flex", flexDirection: "column", gap: 4 }}>
                {staleTaskAlerts.map(({ task, staleDays }) => (
                  <Typography.Text key={task.id} style={{ color: "#ffb3b3", fontSize: 12 }}>
                    {task.title} · {staleDays} días sin actualización
                  </Typography.Text>
                ))}
              </div>
            </div>
          )}

          {!selectedTask ? (
            <Empty
              description="Seleccioná una tarea para ver su detalle"
              image={Empty.PRESENTED_IMAGE_SIMPLE}
              style={{ marginTop: 80 }}
            />
          ) : (
            <Space direction="vertical" style={{ width: "100%" }} size="middle">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <Typography.Title level={4} style={{ margin: 0, color: "#e5e5e5" }}>
                  {selectedTask.title}
                </Typography.Title>
                <Popconfirm
                  title="Eliminar tarea"
                  description="Esta acción no se puede deshacer"
                  onConfirm={handleDelete}
                  okText="Eliminar"
                  cancelText="Cancelar"
                >
                  <Button danger icon={<DeleteOutlined />} size="small">
                    Eliminar
                  </Button>
                </Popconfirm>
              </div>

              <div style={{ display: "flex", gap: 16 }}>
                <div>
                  <Typography.Text type="secondary" style={{ fontSize: 12, display: "block", marginBottom: 4 }}>
                    ESTADO
                  </Typography.Text>
                  <Select<TaskStatus>
                    value={selectedTask.status}
                    onChange={handleStatusChange}
                    style={{ width: 140 }}
                    options={[
                      { label: "Pendiente", value: "pending" },
                      { label: "En progreso", value: "in_progress" },
                      { label: "Lista", value: "done" },
                    ]}
                  />
                </div>
                <div>
                  <Typography.Text type="secondary" style={{ fontSize: 12, display: "block", marginBottom: 4 }}>
                    PRIORIDAD
                  </Typography.Text>
                  <Select<TaskPriority>
                    value={selectedTask.priority}
                    onChange={handlePriorityChange}
                    style={{ width: 120 }}
                    options={[
                      { label: "Baja", value: "low" },
                      { label: "Media", value: "medium" },
                      { label: "Alta", value: "high" },
                      { label: "Urgente", value: "urgent" },
                    ]}
                  />
                </div>
              </div>

              {/* Smart insights */}
              <div style={{ border: "1px solid #303030", borderRadius: 8, padding: 12, background: "#111111" }}>
                <Typography.Text style={{ color: "#e5e5e5", fontWeight: 500 }}>Insights inteligentes</Typography.Text>

                {(() => {
                  const duplicates = getSemanticDuplicates(selectedTask);
                  const blockers = detectBlockers(selectedTask);
                  const score = computePriorityScore(selectedTask);
                  const nextStep = suggestNextMinimalStep(selectedTask);
                  const suggestedPriority: TaskPriority = score >= 15 ? "urgent" : score >= 12 ? "high" : score >= 8 ? "medium" : "low";

                  return (
                    <div style={{ marginTop: 10, display: "flex", flexDirection: "column", gap: 10 }}>
                      <div>
                        <Typography.Text style={{ color: "#8c8c8c", fontSize: 12 }}>
                          Score prioridad (impacto/urgencia/esfuerzo): {score} → sugerida: {suggestedPriority}
                        </Typography.Text>
                        {suggestedPriority !== selectedTask.priority && (
                          <div style={{ marginTop: 6 }}>
                            <Button size="small" onClick={() => handleApplySuggestedPriority(selectedTask, suggestedPriority)}>
                              Aplicar prioridad sugerida
                            </Button>
                          </div>
                        )}
                      </div>

                      <div>
                        <Typography.Text style={{ color: "#8c8c8c", fontSize: 12 }}>
                          Siguiente paso mínimo:
                        </Typography.Text>
                        <div>
                          <Typography.Text style={{ color: "#d9d9d9", fontSize: 12 }}>{nextStep}</Typography.Text>
                        </div>
                      </div>

                      <div>
                        <Typography.Text style={{ color: "#8c8c8c", fontSize: 12 }}>
                          Bloqueos detectados:
                        </Typography.Text>
                        {blockers.length === 0 ? (
                          <div><Typography.Text style={{ color: "#73d13d", fontSize: 12 }}>Sin bloqueos obvios.</Typography.Text></div>
                        ) : (
                          <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
                            {blockers.map((b, idx) => (
                              <Typography.Text key={idx} style={{ color: "#ffb3b3", fontSize: 12 }}>• {b}</Typography.Text>
                            ))}
                          </div>
                        )}
                      </div>

                      <div>
                        <Typography.Text style={{ color: "#8c8c8c", fontSize: 12 }}>
                          Posibles duplicadas:
                        </Typography.Text>
                        {duplicates.length === 0 ? (
                          <div><Typography.Text style={{ color: "#73d13d", fontSize: 12 }}>No se detectaron duplicados semánticos.</Typography.Text></div>
                        ) : (
                          <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
                            {duplicates.map((d) => (
                              <Typography.Text key={d.task.id} style={{ color: "#ffd591", fontSize: 12 }}>
                                • {d.task.title} ({Math.round(d.similarity * 100)}% similar)
                              </Typography.Text>
                            ))}
                          </div>
                        )}
                      </div>

                      <div>
                        <Space>
                          <Button size="small" onClick={() => handleCreateSuggestedSubtasks(selectedTask)}>
                            Crear subtareas sugeridas
                          </Button>
                        </Space>
                      </div>
                    </div>
                  );
                })()}
              </div>

              {selectedTask.category && (
                <div>
                  <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                    Categoría: <Tag>{selectedTask.category}</Tag>
                  </Typography.Text>
                </div>
              )}

              {selectedTask.dueDate && (
                <div>
                  <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                    Fecha límite: {selectedTask.dueDate}
                  </Typography.Text>
                </div>
              )}

              <div>
                <Typography.Text type="secondary" style={{ fontSize: 12, display: "block", marginBottom: 4 }}>
                  DESCRIPCIÓN
                </Typography.Text>
                <div
                  style={{
                    background: "#1f1f1f",
                    border: "1px solid #303030",
                    borderRadius: 8,
                    padding: "12px 16px",
                    whiteSpace: "pre-wrap",
                  }}
                >
                  <Typography.Text style={{ color: "#e5e5e5" }}>
                    {selectedTask.description}
                  </Typography.Text>
                </div>
              </div>

              {/* AI Assist section */}
              <Collapse
                items={[
                  {
                    key: "assist",
                    label: (
                      <Space>
                        <RobotOutlined style={{ color: "#1668dc" }} />
                        <span>Pedir ayuda a AEGIS</span>
                      </Space>
                    ),
                    children: (
                      <Space direction="vertical" style={{ width: "100%" }} size="small">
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
                              Generar
                            </Button>
                          )}
                          {content && !streaming && (
                            <Button icon={<CopyOutlined />} onClick={handleCopyAssist}>
                              Copiar
                            </Button>
                          )}
                        </Space>
                        {assistError && (
                          <div
                            style={{
                              padding: "8px 16px",
                              background: "#2a1215",
                              border: "1px solid #58181c",
                              borderRadius: 8,
                              color: "#e5737a",
                            }}
                          >
                            {assistError}
                          </div>
                        )}
                        {(streaming || content) && (
                          <MessageBubble
                            role="assistant"
                            content={content}
                            streaming={streaming}
                          />
                        )}
                      </Space>
                    ),
                  },
                ]}
                style={{ background: "#141414", border: "1px solid #303030" }}
              />

              <Typography.Text type="secondary" style={{ fontSize: 11 }}>
                Creada: {selectedTask.createdAt}
              </Typography.Text>
            </Space>
          )}
        </div>

        <TaskCreateModal
          open={showCreate}
          onClose={onCloseCreate}
          onCreate={handleCreate}
        />

        <Modal
          title="Importar tareas (JSON)"
          open={showJsonImport}
          onCancel={() => setShowJsonImport(false)}
          onOk={handleJsonImport}
          okText="Importar"
          cancelText="Cancelar"
        >
          <Input.TextArea
            value={jsonInput}
            onChange={(e) => setJsonInput(e.target.value)}
            placeholder='[{"title": "Ejemplo", "description": "...", "priority": "high"}]'
            autoSize={{ minRows: 4, maxRows: 10 }}
          />
        </Modal>
      </div>
    </>
  );
}
