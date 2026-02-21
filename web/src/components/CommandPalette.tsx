import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { Input, Typography, Tag } from "antd";
import {
  SearchOutlined,
  CheckSquareOutlined,
  FlagOutlined,
  FolderOutlined,
  AppstoreOutlined,
  PlusOutlined,
  MessageOutlined,
  DashboardOutlined,
  RobotOutlined,
  SettingOutlined,
} from "@ant-design/icons";
import type { WorkspaceTask, Epic, Workspace } from "../types";
import type { Project } from "../services/api";

type ActiveTab = "chat" | "tasks" | "projects" | "dashboard" | "ide" | "connectors" | "agents" | "config";

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  tasks: WorkspaceTask[];
  epics: Epic[];
  projects: Project[];
  workspaces: Workspace[];
  onSelectTask: (task: WorkspaceTask) => void;
  onSelectEpic: (epic: Epic) => void;
  onNavigate: (tab: ActiveTab) => void;
  onCreateTask: () => void;
  onCreateEpic: () => void;
  onSwitchWorkspace: (id: string) => void;
}

interface PaletteItem {
  id: string;
  type: "task" | "epic" | "project" | "workspace" | "action";
  label: string;
  description?: string;
  icon: React.ReactNode;
  color?: string;
  action: () => void;
}

export function CommandPalette({
  open,
  onClose,
  tasks,
  epics,
  projects,
  workspaces,
  onSelectTask,
  onSelectEpic,
  onNavigate,
  onCreateTask,
  onCreateEpic,
  onSwitchWorkspace,
}: CommandPaletteProps) {
  const [search, setSearch] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<any>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const quickActions: PaletteItem[] = useMemo(() => [
    { id: "act-new-task", type: "action", label: "Nueva Tarea", icon: <PlusOutlined />, action: () => { onCreateTask(); onClose(); } },
    { id: "act-new-epic", type: "action", label: "Nueva Épica", icon: <FlagOutlined />, action: () => { onCreateEpic(); onClose(); } },
    { id: "act-chat", type: "action", label: "Ir a Chat", icon: <MessageOutlined />, action: () => { onNavigate("chat"); onClose(); } },
    { id: "act-dashboard", type: "action", label: "Ir a Dashboard", icon: <DashboardOutlined />, action: () => { onNavigate("dashboard"); onClose(); } },
    { id: "act-agents", type: "action", label: "Ir a Agentes", icon: <RobotOutlined />, action: () => { onNavigate("agents"); onClose(); } },
    { id: "act-config", type: "action", label: "Ir a Configuración", icon: <SettingOutlined />, action: () => { onNavigate("config"); onClose(); } },
  ], [onCreateTask, onCreateEpic, onNavigate, onClose]);

  const allItems: PaletteItem[] = useMemo(() => {
    const items: PaletteItem[] = [];

    // Tasks
    for (const task of tasks.filter((t) => !t.parentId).slice(0, 50)) {
      const taskProjectNames = task.projectIds
        ?.map((pid) => projects.find((p) => p.id === pid)?.name)
        .filter(Boolean);
      const desc = taskProjectNames?.length
        ? `${task.status} · ${taskProjectNames.join(", ")}`
        : task.status;
      items.push({
        id: `task-${task.id}`,
        type: "task",
        label: task.title,
        description: desc,
        icon: <CheckSquareOutlined />,
        action: () => { onSelectTask(task); onClose(); },
      });
    }

    // Epics
    for (const epic of epics) {
      items.push({
        id: `epic-${epic.id}`,
        type: "epic",
        label: epic.title,
        description: epic.status,
        icon: <FlagOutlined />,
        color: epic.color,
        action: () => { onSelectEpic(epic); onClose(); },
      });
    }

    // Projects
    for (const project of projects) {
      items.push({
        id: `proj-${project.id}`,
        type: "project",
        label: project.name,
        description: project.path,
        icon: <FolderOutlined />,
        action: () => { onNavigate("projects"); onClose(); },
      });
    }

    // Workspaces
    for (const ws of workspaces) {
      items.push({
        id: `ws-${ws.id}`,
        type: "workspace",
        label: ws.name,
        description: ws.description || undefined,
        icon: <AppstoreOutlined />,
        color: ws.color,
        action: () => { onSwitchWorkspace(ws.id); onClose(); },
      });
    }

    return items;
  }, [tasks, epics, projects, workspaces, onSelectTask, onSelectEpic, onNavigate, onSwitchWorkspace, onClose]);

  const filtered = useMemo(() => {
    const raw = search.trim();
    if (!raw) return quickActions;

    // ">" prefix: only show quick actions (VSCode pattern)
    if (raw.startsWith(">")) {
      const actionQuery = raw.slice(1).trim().toLowerCase();
      if (!actionQuery) return quickActions;
      return quickActions.filter((item) => item.label.toLowerCase().includes(actionQuery));
    }

    const q = raw.toLowerCase();

    // Check if query matches a project name → include all tasks linked to that project
    const matchedProject = projects.find((p) => p.name.toLowerCase().includes(q));
    let projectTaskItems: PaletteItem[] = [];
    if (matchedProject) {
      projectTaskItems = allItems.filter(
        (item) => item.type === "task" && tasks.find((t) => `task-${t.id}` === item.id && t.projectIds?.includes(matchedProject.id))
      );
    }

    const matched = allItems.filter((item) => item.label.toLowerCase().includes(q));
    const actionMatched = quickActions.filter((item) => item.label.toLowerCase().includes(q));

    // Merge: project-linked tasks first (deduplicated), then regular matches, then actions
    const seen = new Set<string>();
    const result: PaletteItem[] = [];
    for (const item of [...projectTaskItems, ...matched, ...actionMatched]) {
      if (!seen.has(item.id)) {
        seen.add(item.id);
        result.push(item);
      }
    }
    return result.slice(0, 20);
  }, [search, allItems, quickActions, projects, tasks]);

  useEffect(() => {
    if (open) {
      setSearch("");
      setSelectedIndex(0);
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [open]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [search]);

  // Scroll selected item into view
  useEffect(() => {
    if (!listRef.current) return;
    const el = listRef.current.children[selectedIndex] as HTMLElement | undefined;
    el?.scrollIntoView({ block: "nearest" });
  }, [selectedIndex]);

  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      onClose();
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      setSelectedIndex((prev) => Math.min(prev + 1, filtered.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelectedIndex((prev) => Math.max(prev - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (filtered[selectedIndex]) {
        filtered[selectedIndex].action();
      }
    }
  }, [filtered, selectedIndex, onClose]);

  if (!open) return null;

  const TYPE_LABELS: Record<string, { label: string; color: string }> = {
    task: { label: "Tarea", color: "#1668dc" },
    epic: { label: "Épica", color: "#722ed1" },
    project: { label: "Proyecto", color: "#13c2c2" },
    workspace: { label: "Workspace", color: "#fa8c16" },
    action: { label: "Acción", color: "#52c41a" },
  };

  return (
    <div
      style={{
        position: "fixed",
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        background: "rgba(0, 0, 0, 0.6)",
        zIndex: 1000,
        display: "flex",
        justifyContent: "center",
        paddingTop: "12vh",
      }}
      onClick={onClose}
    >
      <div
        style={{
          width: 520,
          maxHeight: 450,
          background: "#1a1a1a",
          border: "1px solid #303030",
          borderRadius: 12,
          overflow: "hidden",
          boxShadow: "0 8px 32px rgba(0, 0, 0, 0.5)",
          display: "flex",
          flexDirection: "column",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ padding: "12px 16px", borderBottom: "1px solid #303030" }}>
          <Input
            ref={inputRef}
            prefix={<SearchOutlined style={{ color: "#8c8c8c" }} />}
            placeholder="Buscar tareas, épicas, proyectos, acciones..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={handleKeyDown}
            variant="borderless"
            style={{ background: "transparent", color: "#e5e5e5", fontSize: 15 }}
          />
        </div>
        <div ref={listRef} style={{ flex: 1, overflowY: "auto", padding: "4px 0" }}>
          {filtered.length === 0 ? (
            <div style={{ padding: "16px", textAlign: "center", color: "#8c8c8c" }}>
              No se encontraron resultados
            </div>
          ) : (
            filtered.map((item, index) => {
              const typeInfo = TYPE_LABELS[item.type];
              return (
                <div
                  key={item.id}
                  onClick={() => item.action()}
                  onMouseEnter={() => setSelectedIndex(index)}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 10,
                    padding: "8px 16px",
                    cursor: "pointer",
                    background: index === selectedIndex ? "#252525" : "transparent",
                  }}
                >
                  <span style={{ color: item.color || "#8c8c8c", fontSize: 16 }}>{item.icon}</span>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <Typography.Text ellipsis style={{ color: "#e5e5e5", fontSize: 13, display: "block" }}>
                      {item.label}
                    </Typography.Text>
                    {item.description && (
                      <Typography.Text ellipsis type="secondary" style={{ fontSize: 11, display: "block" }}>
                        {item.description}
                      </Typography.Text>
                    )}
                  </div>
                  <Tag style={{ fontSize: 10, borderColor: typeInfo.color, color: typeInfo.color, background: "transparent" }}>
                    {typeInfo.label}
                  </Tag>
                </div>
              );
            })
          )}
        </div>
        <div style={{ padding: "8px 16px", borderTop: "1px solid #303030", display: "flex", gap: 16 }}>
          <Typography.Text type="secondary" style={{ fontSize: 11 }}>
            <kbd style={{ background: "#303030", padding: "1px 4px", borderRadius: 3, fontSize: 10 }}>{"↑↓"}</kbd> navegar
          </Typography.Text>
          <Typography.Text type="secondary" style={{ fontSize: 11 }}>
            <kbd style={{ background: "#303030", padding: "1px 4px", borderRadius: 3, fontSize: 10 }}>Enter</kbd> ejecutar
          </Typography.Text>
          <Typography.Text type="secondary" style={{ fontSize: 11 }}>
            <kbd style={{ background: "#303030", padding: "1px 4px", borderRadius: 3, fontSize: 10 }}>Esc</kbd> cerrar
          </Typography.Text>
        </div>
      </div>
    </div>
  );
}
