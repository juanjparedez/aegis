import { useState, useEffect, useCallback, useMemo } from "react";
import { Layout, Button, Select, Segmented, Typography, Drawer, Input, Tag, Modal, Dropdown, Tooltip, message } from "antd";
import {
  PlusOutlined,
  AppstoreOutlined,
  UnorderedListOutlined,
  FlagOutlined,
  BranchesOutlined,
  SearchOutlined,
  WarningOutlined,
  FileTextOutlined,
  CloseOutlined,
  FilterOutlined,
  MoreOutlined,
} from "@ant-design/icons";
import type { WorkspaceTask, Epic, WorkspaceView, TaskStatus, TaskPriority } from "../../types";
import type { Project, LLMInfo } from "../../services/api";
import { fetchTasks, fetchEpics, createTask, updateTask, reorderTask } from "../../services/api";
import { getStaleTaskAlerts } from "../../utils/taskAnalytics";
import { KanbanBoard } from "./KanbanBoard";
import { TaskListView } from "./TaskListView";
import { TaskDetailPanel } from "./TaskDetailPanel";
import { EpicCreateModal } from "./EpicCreateModal";
import { EpicDetailModal } from "./EpicDetailModal";
import { GitPanel } from "./GitPanel";

const STATUS_QUICK: { key: TaskStatus; label: string; color: string }[] = [
  { key: "pending", label: "Pendiente", color: "#faad14" },
  { key: "in_progress", label: "En Progreso", color: "#1668dc" },
  { key: "done", label: "Hecho", color: "#52c41a" },
];

const PRIORITY_QUICK: { key: TaskPriority; label: string; color: string }[] = [
  { key: "urgent", label: "Urgente", color: "#ff4d4f" },
  { key: "high", label: "Alta", color: "#fa8c16" },
  { key: "medium", label: "Media", color: "#fadb14" },
  { key: "low", label: "Baja", color: "#52c41a" },
];

interface WorkspacePanelProps {
  projects: Project[];
  llms?: LLMInfo[];
  selectedLLM?: string;
  sensitivity?: string;
  openTaskId?: string | null;
  onClearOpenTaskId?: () => void;
}

export function WorkspacePanel({ projects, llms, selectedLLM, sensitivity, openTaskId, onClearOpenTaskId }: WorkspacePanelProps) {
  const [tasks, setTasks] = useState<WorkspaceTask[]>([]);
  const [epics, setEpics] = useState<Epic[]>([]);
  const [view, setView] = useState<WorkspaceView>("kanban");
  const [selectedTask, setSelectedTask] = useState<WorkspaceTask | null>(null);
  const [selectedEpic, setSelectedEpic] = useState<Epic | null>(null);
  const [filterEpicId, setFilterEpicId] = useState<string | undefined>();
  const [filterProjectId, setFilterProjectId] = useState<string | undefined>();
  const [showCreateTask, setShowCreateTask] = useState(false);
  const [showCreateEpic, setShowCreateEpic] = useState(false);
  const [showGit, setShowGit] = useState(false);
  const [gitProjectId, setGitProjectId] = useState<string | undefined>();
  const [subtaskCounts, setSubtaskCounts] = useState<Record<string, { total: number; done: number }>>({});

  const [searchText, setSearchText] = useState("");
  const [quickStatusFilter, setQuickStatusFilter] = useState<TaskStatus | null>(null);
  const [quickPriorityFilter, setQuickPriorityFilter] = useState<TaskPriority | null>(null);

  const [newTaskTitle, setNewTaskTitle] = useState("");
  const [newTaskDesc, setNewTaskDesc] = useState("");
  const [showStaleAlerts, setShowStaleAlerts] = useState(true);
  const [showJsonImport, setShowJsonImport] = useState(false);
  const [jsonInput, setJsonInput] = useState("");

  const loadData = useCallback(async () => {
    try {
      const [tasksData, epicsData] = await Promise.all([
        fetchTasks(),
        fetchEpics(),
      ]);
      setTasks(tasksData);
      setEpics(epicsData);

      const counts: Record<string, { total: number; done: number }> = {};
      for (const task of tasksData) {
        if (task.parentId) {
          if (!counts[task.parentId]) counts[task.parentId] = { total: 0, done: 0 };
          counts[task.parentId].total++;
          if (task.status === "done") counts[task.parentId].done++;
        }
      }
      setSubtaskCounts(counts);
    } catch {
      message.error("Error cargando datos");
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (openTaskId && tasks.length > 0) {
      const found = tasks.find((t) => t.id === openTaskId);
      if (found) setSelectedTask(found);
      onClearOpenTaskId?.();
    }
  }, [openTaskId, tasks, onClearOpenTaskId]);

  const filteredTasks = tasks.filter((t) => {
    if (t.parentId) return false;
    if (filterEpicId && t.epicId !== filterEpicId) return false;
    if (filterProjectId && !t.projectIds.includes(filterProjectId)) return false;
    if (searchText && !t.title.toLowerCase().includes(searchText.toLowerCase())) return false;
    if (quickStatusFilter && t.status !== quickStatusFilter) return false;
    if (quickPriorityFilter && t.priority !== quickPriorityFilter) return false;
    return true;
  });

  const staleAlerts = useMemo(() => getStaleTaskAlerts(tasks), [tasks]);

  const activeFilterCount = [quickStatusFilter, quickPriorityFilter, filterEpicId, filterProjectId].filter(Boolean).length;

  const handleJsonImport = async () => {
    try {
      const parsed = JSON.parse(jsonInput);
      const items = Array.isArray(parsed) ? parsed : [parsed];
      let count = 0;
      for (const item of items) {
        if (!item.title || !item.description) continue;
        await createTask({
          title: item.title,
          description: item.description,
          priority: item.priority || "medium",
          dueDate: item.dueDate,
          epicId: filterEpicId,
          projectIds: filterProjectId ? [filterProjectId] : undefined,
        });
        count++;
      }
      message.success(`${count} tareas importadas`);
      setShowJsonImport(false);
      setJsonInput("");
      loadData();
    } catch (err) {
      message.error("Error al parsear JSON: " + (err as Error).message);
    }
  };

  const handleDrop = async (taskId: string, status: TaskStatus, position: number) => {
    try {
      await reorderTask(taskId, status, position);
      loadData();
    } catch {
      message.error("Error al mover tarea");
    }
  };

  const handleClickTask = (task: WorkspaceTask) => {
    setSelectedTask(task);
  };

  const handleUpdateStatus = async (taskId: string, status: TaskStatus) => {
    try {
      await updateTask(taskId, { status });
      loadData();
    } catch {
      message.error("Error al actualizar estado");
    }
  };

  const handleUpdatePriority = async (taskId: string, priority: TaskPriority) => {
    try {
      await updateTask(taskId, { priority });
      loadData();
    } catch {
      message.error("Error al actualizar prioridad");
    }
  };

  const handleCreateTask = async () => {
    if (!newTaskTitle.trim()) return;
    try {
      await createTask({
        title: newTaskTitle.trim(),
        description: newTaskDesc.trim() || newTaskTitle.trim(),
        epicId: filterEpicId,
        projectIds: filterProjectId ? [filterProjectId] : undefined,
      });
      setNewTaskTitle("");
      setNewTaskDesc("");
      setShowCreateTask(false);
      loadData();
    } catch {
      message.error("Error al crear tarea");
    }
  };

  const handleOpenGit = (pid: string) => {
    setGitProjectId(pid);
    setShowGit(true);
  };

  const clearAllFilters = () => {
    setQuickStatusFilter(null);
    setQuickPriorityFilter(null);
    setFilterEpicId(undefined);
    setFilterProjectId(undefined);
    setSearchText("");
  };

  // Filter dropdown content
  const filterDropdownItems = useMemo(() => {
    const items: any[] = [
      { key: "status-header", label: <Typography.Text type="secondary" style={{ fontSize: 11, textTransform: "uppercase" }}>Estado</Typography.Text>, disabled: true },
      ...STATUS_QUICK.map((s) => ({
        key: `status-${s.key}`,
        label: (
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <div style={{ width: 8, height: 8, borderRadius: "50%", background: s.color }} />
            {s.label}
            {quickStatusFilter === s.key && <span style={{ marginLeft: "auto", color: "#1668dc" }}>✓</span>}
          </div>
        ),
        onClick: () => setQuickStatusFilter(quickStatusFilter === s.key ? null : s.key),
      })),
      { type: "divider" as const },
      { key: "priority-header", label: <Typography.Text type="secondary" style={{ fontSize: 11, textTransform: "uppercase" }}>Prioridad</Typography.Text>, disabled: true },
      ...PRIORITY_QUICK.map((p) => ({
        key: `priority-${p.key}`,
        label: (
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <div style={{ width: 8, height: 8, borderRadius: "50%", background: p.color }} />
            {p.label}
            {quickPriorityFilter === p.key && <span style={{ marginLeft: "auto", color: "#1668dc" }}>✓</span>}
          </div>
        ),
        onClick: () => setQuickPriorityFilter(quickPriorityFilter === p.key ? null : p.key),
      })),
    ];

    if (epics.length > 0) {
      items.push(
        { type: "divider" as const },
        { key: "epic-header", label: <Typography.Text type="secondary" style={{ fontSize: 11, textTransform: "uppercase" }}>Epica</Typography.Text>, disabled: true },
        ...epics.filter((e) => e.status !== "archived").map((e) => ({
          key: `epic-${e.id}`,
          label: (
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <div style={{ width: 8, height: 8, borderRadius: "50%", background: e.color }} />
              {e.title.length > 28 ? e.title.slice(0, 28) + "..." : e.title}
              {filterEpicId === e.id && <span style={{ marginLeft: "auto", color: "#1668dc" }}>✓</span>}
            </div>
          ),
          onClick: () => setFilterEpicId(filterEpicId === e.id ? undefined : e.id),
        })),
      );
    }

    if (projects.length > 0) {
      items.push(
        { type: "divider" as const },
        { key: "project-header", label: <Typography.Text type="secondary" style={{ fontSize: 11, textTransform: "uppercase" }}>Proyecto</Typography.Text>, disabled: true },
        ...projects.map((p) => ({
          key: `project-${p.id}`,
          label: (
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              {p.name}
              {filterProjectId === p.id && <span style={{ marginLeft: "auto", color: "#1668dc" }}>✓</span>}
            </div>
          ),
          onClick: () => setFilterProjectId(filterProjectId === p.id ? undefined : p.id),
        })),
      );
    }

    if (activeFilterCount > 0) {
      items.push(
        { type: "divider" as const },
        { key: "clear", label: <Typography.Text type="danger" style={{ fontSize: 12 }}>Limpiar filtros</Typography.Text>, onClick: clearAllFilters },
      );
    }

    return items;
  }, [quickStatusFilter, quickPriorityFilter, filterEpicId, filterProjectId, epics, projects, activeFilterCount]);

  // Actions dropdown
  const actionItems = useMemo(() => [
    { key: "task", icon: <PlusOutlined />, label: "Nueva Tarea", onClick: () => setShowCreateTask(true) },
    { key: "epic", icon: <FlagOutlined />, label: "Nueva Epica", onClick: () => setShowCreateEpic(true) },
    { type: "divider" as const },
    { key: "import", icon: <FileTextOutlined />, label: "Importar JSON", onClick: () => setShowJsonImport(true) },
    ...(projects.length > 0 ? [
      { type: "divider" as const },
      ...projects.map((p) => ({
        key: `git-${p.id}`,
        icon: <BranchesOutlined />,
        label: `Git: ${p.name}`,
        onClick: () => handleOpenGit(p.id),
      })),
    ] : []),
  ], [projects]);

  // Active epics for the secondary bar
  const activeEpics = useMemo(() =>
    epics.filter((e) => e.status !== "archived").map((epic) => {
      const epicTasks = tasks.filter((t) => t.epicId === epic.id && !t.parentId);
      const done = epicTasks.filter((t) => t.status === "done").length;
      return { ...epic, tasksDone: done, tasksTotal: epicTasks.length };
    }),
  [epics, tasks]);

  const showSecondaryBar = (showStaleAlerts && staleAlerts.length > 0) || activeEpics.length > 0;

  return (
    <div style={{ height: "100%", display: "flex", flexDirection: "column", background: "#0a0a0a" }}>
      {/* Compact header — single bar */}
      <div style={{
        padding: "10px 16px",
        borderBottom: "1px solid #1f1f1f",
        display: "flex",
        alignItems: "center",
        gap: 12,
        flexShrink: 0,
      }}>
        {/* Left: Title + View Toggle */}
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <Typography.Text style={{ fontSize: 15, fontWeight: 600, color: "#e5e5e5", whiteSpace: "nowrap" }}>
            Tareas
          </Typography.Text>
          <Typography.Text style={{ fontSize: 12, color: "#595959" }}>
            {filteredTasks.length}
          </Typography.Text>
          <Segmented
            size="small"
            value={view}
            onChange={(val) => setView(val as WorkspaceView)}
            options={[
              { label: <><AppstoreOutlined /> Kanban</>, value: "kanban" },
              { label: <><UnorderedListOutlined /> Lista</>, value: "list" },
            ]}
          />
        </div>

        {/* Center: Search */}
        <Input
          prefix={<SearchOutlined style={{ color: "#555" }} />}
          placeholder="Buscar..."
          value={searchText}
          onChange={(e) => setSearchText(e.target.value)}
          allowClear
          size="small"
          style={{ maxWidth: 260, flex: 1 }}
        />

        {/* Right: Filters + Actions */}
        <div style={{ display: "flex", alignItems: "center", gap: 6, marginLeft: "auto" }}>
          <Dropdown menu={{ items: filterDropdownItems }} trigger={["click"]} overlayStyle={{ maxHeight: 400, overflow: "auto" }}>
            <Button size="small" icon={<FilterOutlined />} type={activeFilterCount > 0 ? "primary" : "default"}>
              Filtros{activeFilterCount > 0 ? ` (${activeFilterCount})` : ""}
            </Button>
          </Dropdown>
          <Dropdown menu={{ items: actionItems }} trigger={["click"]}>
            <Button size="small" icon={<PlusOutlined />} type="primary">
              Nuevo
            </Button>
          </Dropdown>
        </div>
      </div>

      {/* Secondary bar: stale alerts + epic pills */}
      {showSecondaryBar && (
        <div style={{
          padding: "6px 16px",
          borderBottom: "1px solid #1a1a1a",
          display: "flex",
          alignItems: "center",
          gap: 10,
          overflowX: "auto",
          flexShrink: 0,
        }}>
          {/* Stale alerts inline */}
          {showStaleAlerts && staleAlerts.length > 0 && (
            <Tooltip title={staleAlerts.map((a) => `${a.task.title} (${a.staleDays}d)`).join("\n")}>
              <Tag
                color="error"
                style={{ cursor: "help", margin: 0, flexShrink: 0 }}
                closable
                onClose={() => setShowStaleAlerts(false)}
              >
                <WarningOutlined /> {staleAlerts.length} estancada{staleAlerts.length > 1 ? "s" : ""}
              </Tag>
            </Tooltip>
          )}

          {/* Divider if both */}
          {showStaleAlerts && staleAlerts.length > 0 && activeEpics.length > 0 && (
            <div style={{ width: 1, height: 16, background: "#252525", flexShrink: 0 }} />
          )}

          {/* Epic pills */}
          {activeEpics.map((epic) => (
            <Tag
              key={epic.id}
              style={{
                cursor: "pointer",
                margin: 0,
                background: filterEpicId === epic.id ? "rgba(22, 104, 220, 0.15)" : "#141414",
                borderColor: filterEpicId === epic.id ? "#1668dc" : "#252525",
                color: filterEpicId === epic.id ? "#4a90d9" : "#a3a3a3",
                flexShrink: 0,
                fontSize: 12,
              }}
              onClick={() => setFilterEpicId(filterEpicId === epic.id ? undefined : epic.id)}
              onDoubleClick={() => setSelectedEpic(epic)}
            >
              <span style={{ display: "inline-block", width: 6, height: 6, borderRadius: "50%", background: epic.color, marginRight: 4 }} />
              {epic.title.length > 24 ? epic.title.slice(0, 24) + "..." : epic.title}
              <span style={{ color: "#595959", marginLeft: 4 }}>
                {epic.tasksDone}/{epic.tasksTotal}
              </span>
            </Tag>
          ))}
        </div>
      )}

      {/* Main content */}
      <div style={{ overflow: "auto", flex: 1 }}>
        {view === "kanban" ? (
          <KanbanBoard
            tasks={filteredTasks}
            epics={epics}
            projects={projects}
            subtaskCounts={subtaskCounts}
            onDrop={handleDrop}
            onClickTask={handleClickTask}
          />
        ) : (
          <TaskListView
            tasks={filteredTasks}
            epics={epics}
            projects={projects}
            subtaskCounts={subtaskCounts}
            onClickTask={handleClickTask}
            onUpdateStatus={handleUpdateStatus}
            onUpdatePriority={handleUpdatePriority}
          />
        )}
      </div>

      {/* Task detail drawer */}
      <TaskDetailPanel
        task={selectedTask}
        allTasks={tasks}
        epics={epics}
        projects={projects}
        onClose={() => setSelectedTask(null)}
        onUpdated={() => { loadData(); if (selectedTask) setSelectedTask((prev) => prev ? { ...prev } : null); }}
        llms={llms}
        selectedLLM={selectedLLM}
        sensitivity={sensitivity}
      />

      {/* Create task modal */}
      <Drawer
        title="Nueva Tarea"
        open={showCreateTask}
        onClose={() => setShowCreateTask(false)}
        width={400}
        extra={<Button type="primary" onClick={handleCreateTask}>Crear</Button>}
      >
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <div>
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>Titulo</Typography.Text>
            <input
              className="ant-input"
              value={newTaskTitle}
              onChange={(e) => setNewTaskTitle(e.target.value)}
              placeholder="Titulo de la tarea"
              onKeyDown={(e) => e.key === "Enter" && handleCreateTask()}
              style={{ width: "100%", padding: "4px 11px", background: "#141414", border: "1px solid #303030", borderRadius: 6, color: "#fff" }}
            />
          </div>
          <div>
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>Descripcion</Typography.Text>
            <textarea
              className="ant-input"
              value={newTaskDesc}
              onChange={(e) => setNewTaskDesc(e.target.value)}
              placeholder="Descripcion (opcional)"
              rows={3}
              style={{ width: "100%", padding: "4px 11px", background: "#141414", border: "1px solid #303030", borderRadius: 6, color: "#fff", resize: "vertical" }}
            />
          </div>
        </div>
      </Drawer>

      {/* Epic create modal */}
      <EpicCreateModal
        open={showCreateEpic}
        projects={projects}
        onClose={() => setShowCreateEpic(false)}
        onCreated={loadData}
      />

      {/* Epic detail modal */}
      <EpicDetailModal
        epic={selectedEpic}
        projects={projects}
        onClose={() => setSelectedEpic(null)}
        onClickTask={handleClickTask}
      />

      {/* Git drawer */}
      <Drawer
        title="Git"
        open={showGit}
        onClose={() => setShowGit(false)}
        width={520}
      >
        {gitProjectId && (
          <GitPanel
            projectId={gitProjectId}
            projectName={projects.find((p) => p.id === gitProjectId)?.name || ""}
          />
        )}
      </Drawer>

      {/* JSON import modal */}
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
  );
}
