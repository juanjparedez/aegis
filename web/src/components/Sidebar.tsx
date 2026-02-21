import { useState, useEffect, useRef, useCallback } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { Badge, Tooltip, Input, Typography, Space, Tag } from "antd";
import {
  MessageOutlined,
  ProjectOutlined,
  FolderOpenOutlined,
  CodeOutlined,
  DashboardOutlined,
  ApiOutlined,
  RobotOutlined,
  SettingOutlined,
  SearchOutlined,
  CloseOutlined,
} from "@ant-design/icons";
import type { ActiveTab } from "../types";
import type { Project } from "../services/api";
import type { WorkspaceTask, Epic } from "../types";

interface SidebarProps {
  taskPendingCount: number;
  agentPendingCount: number;
  projects: Project[];
  tasks: WorkspaceTask[];
  epics: Epic[];
}

interface MenuItem {
  key: ActiveTab;
  path: string;
  icon: typeof MessageOutlined;
  label: string;
  hasFlyout?: boolean;
}

const MENU_ITEMS: MenuItem[] = [
  { key: "chat", path: "/chat", icon: MessageOutlined, label: "Chat" },
  { key: "tasks", path: "/tasks", icon: ProjectOutlined, label: "Tareas", hasFlyout: true },
  { key: "projects", path: "/projects", icon: FolderOpenOutlined, label: "Proyectos", hasFlyout: true },
  { key: "ide", path: "/ide", icon: CodeOutlined, label: "IDE" },
  { key: "dashboard", path: "/dashboard", icon: DashboardOutlined, label: "Dashboard" },
  { key: "connectors", path: "/connectors", icon: ApiOutlined, label: "Conectores" },
  { key: "agents", path: "/agents", icon: RobotOutlined, label: "Agentes" },
];

const BOTTOM_ITEMS: MenuItem[] = [
  { key: "config", path: "/config", icon: SettingOutlined, label: "Config" },
];

function pathToTab(pathname: string): ActiveTab {
  const segment = pathname.split("/")[1] || "chat";
  const validTabs: ActiveTab[] = ["chat", "tasks", "projects", "ide", "dashboard", "connectors", "agents", "config"];
  return validTabs.includes(segment as ActiveTab) ? (segment as ActiveTab) : "chat";
}

export function Sidebar({ taskPendingCount, agentPendingCount, projects, tasks, epics }: SidebarProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const activeTab = pathToTab(location.pathname);
  const [flyoutTab, setFlyoutTab] = useState<ActiveTab | null>(null);
  const [taskSearch, setTaskSearch] = useState("");
  const [projectSearch, setProjectSearch] = useState("");
  const flyoutRef = useRef<HTMLDivElement>(null);
  const railRef = useRef<HTMLDivElement>(null);

  // Close flyout on click outside
  useEffect(() => {
    if (!flyoutTab) return;
    const handleClick = (e: MouseEvent) => {
      if (
        flyoutRef.current && !flyoutRef.current.contains(e.target as Node) &&
        railRef.current && !railRef.current.contains(e.target as Node)
      ) {
        setFlyoutTab(null);
      }
    };
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [flyoutTab]);

  // Close flyout on route change
  useEffect(() => {
    setFlyoutTab(null);
  }, [location.pathname]);

  const handleItemClick = useCallback((item: MenuItem) => {
    if (item.hasFlyout) {
      // Toggle flyout if clicking same item, or open new flyout
      if (flyoutTab === item.key) {
        setFlyoutTab(null);
      } else {
        setFlyoutTab(item.key);
      }
      // Always navigate
      navigate(item.path);
    } else {
      setFlyoutTab(null);
      navigate(item.path);
    }
  }, [flyoutTab, navigate]);

  const getBadge = (key: ActiveTab) => {
    if (key === "tasks") return taskPendingCount;
    if (key === "agents") return agentPendingCount;
    return 0;
  };

  const filteredTasks = tasks.filter((t) =>
    !taskSearch || t.title.toLowerCase().includes(taskSearch.toLowerCase())
  ).slice(0, 30);

  const filteredProjects = projects.filter((p) =>
    !projectSearch || p.name.toLowerCase().includes(projectSearch.toLowerCase())
  );

  const STATUS_COLORS: Record<string, string> = {
    pending: "#faad14",
    in_progress: "#1668dc",
    done: "#52c41a",
  };

  const renderRailItem = (item: MenuItem) => {
    const Icon = item.icon;
    const isActive = activeTab === item.key;
    const badge = getBadge(item.key);

    return (
      <Tooltip key={item.key} title={item.label} placement="right" mouseEnterDelay={0.4}>
        <div
          onClick={() => handleItemClick(item)}
          style={{
            position: "relative",
            width: 40,
            height: 40,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            borderRadius: 10,
            cursor: "pointer",
            background: isActive ? "rgba(22, 104, 220, 0.12)" : "transparent",
            transition: "background 0.15s ease",
            margin: "2px 0",
          }}
          onMouseEnter={(e) => { if (!isActive) (e.currentTarget.style.background = "rgba(255,255,255,0.05)"); }}
          onMouseLeave={(e) => { if (!isActive) (e.currentTarget.style.background = "transparent"); }}
        >
          {/* Active indicator bar */}
          {isActive && (
            <div style={{
              position: "absolute",
              left: -6,
              top: 8,
              bottom: 8,
              width: 3,
              borderRadius: 2,
              background: "#1668dc",
            }} />
          )}
          <Badge count={badge} size="small" offset={[-2, 2]}>
            <Icon style={{
              fontSize: 18,
              color: isActive ? "#1668dc" : "#8c8c8c",
              transition: "color 0.15s ease",
            }} />
          </Badge>
        </div>
      </Tooltip>
    );
  };

  return (
    <div style={{ display: "flex", height: "100%", position: "relative" }}>
      {/* Rail */}
      <div
        ref={railRef}
        style={{
          width: 52,
          background: "#111111",
          borderRight: "1px solid #1f1f1f",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          padding: "8px 0",
          flexShrink: 0,
          zIndex: 10,
        }}
      >
        {/* Main items */}
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 2, flex: 1 }}>
          {MENU_ITEMS.map(renderRailItem)}
        </div>

        {/* Bottom items */}
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 2, paddingBottom: 4 }}>
          {BOTTOM_ITEMS.map(renderRailItem)}
        </div>
      </div>

      {/* Flyout panel */}
      <div
        ref={flyoutRef}
        style={{
          width: flyoutTab ? 260 : 0,
          overflow: "hidden",
          background: "#141414",
          borderRight: flyoutTab ? "1px solid #1f1f1f" : "none",
          transition: "width 0.2s ease",
          flexShrink: 0,
          display: "flex",
          flexDirection: "column",
        }}
      >
        {flyoutTab === "tasks" && (
          <div style={{ padding: 12, display: "flex", flexDirection: "column", height: "100%", minWidth: 260 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
              <Typography.Text style={{ color: "#e5e5e5", fontWeight: 600, fontSize: 13 }}>
                Tareas
              </Typography.Text>
              <CloseOutlined
                onClick={() => setFlyoutTab(null)}
                style={{ color: "#595959", fontSize: 12, cursor: "pointer" }}
              />
            </div>
            <Input
              size="small"
              prefix={<SearchOutlined style={{ color: "#595959" }} />}
              placeholder="Buscar tareas..."
              value={taskSearch}
              onChange={(e) => setTaskSearch(e.target.value)}
              style={{ marginBottom: 8, background: "#1a1a1a", borderColor: "#252525" }}
              allowClear
            />

            {/* Epic filters */}
            {epics.length > 0 && (
              <div style={{ display: "flex", flexWrap: "wrap", gap: 4, marginBottom: 8 }}>
                {epics.slice(0, 6).map((epic) => (
                  <Tag
                    key={epic.id}
                    style={{
                      cursor: "pointer",
                      fontSize: 11,
                      margin: 0,
                      background: "#1a1a1a",
                      borderColor: "#303030",
                      color: epic.color || "#8c8c8c",
                    }}
                    onClick={() => navigate(`/tasks?epic=${epic.id}`)}
                  >
                    {epic.title.length > 16 ? epic.title.slice(0, 16) + "..." : epic.title}
                  </Tag>
                ))}
              </div>
            )}

            {/* Task list */}
            <div style={{ flex: 1, overflowY: "auto" }}>
              {filteredTasks.map((task) => (
                <div
                  key={task.id}
                  onClick={() => { navigate(`/tasks/${task.id}`); setFlyoutTab(null); }}
                  style={{
                    padding: "8px 10px",
                    borderRadius: 6,
                    cursor: "pointer",
                    borderBottom: "1px solid #1a1a1a",
                    transition: "background 0.1s ease",
                  }}
                  onMouseEnter={(e) => (e.currentTarget.style.background = "rgba(255,255,255,0.03)")}
                  onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <div style={{
                      width: 6,
                      height: 6,
                      borderRadius: "50%",
                      background: STATUS_COLORS[task.status] || "#595959",
                      flexShrink: 0,
                    }} />
                    <Typography.Text
                      style={{ color: "#d9d9d9", fontSize: 12 }}
                      ellipsis={{ tooltip: task.title }}
                    >
                      {task.title}
                    </Typography.Text>
                  </div>
                </div>
              ))}
              {filteredTasks.length === 0 && (
                <Typography.Text style={{ color: "#595959", fontSize: 12, padding: 8, display: "block" }}>
                  No hay tareas
                </Typography.Text>
              )}
            </div>
          </div>
        )}

        {flyoutTab === "projects" && (
          <div style={{ padding: 12, display: "flex", flexDirection: "column", height: "100%", minWidth: 260 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
              <Typography.Text style={{ color: "#e5e5e5", fontWeight: 600, fontSize: 13 }}>
                Proyectos
              </Typography.Text>
              <CloseOutlined
                onClick={() => setFlyoutTab(null)}
                style={{ color: "#595959", fontSize: 12, cursor: "pointer" }}
              />
            </div>
            <Input
              size="small"
              prefix={<SearchOutlined style={{ color: "#595959" }} />}
              placeholder="Buscar proyectos..."
              value={projectSearch}
              onChange={(e) => setProjectSearch(e.target.value)}
              style={{ marginBottom: 8, background: "#1a1a1a", borderColor: "#252525" }}
              allowClear
            />

            <div style={{ flex: 1, overflowY: "auto" }}>
              {filteredProjects.map((project) => (
                <div
                  key={project.id}
                  onClick={() => { navigate(`/projects/${project.id}`); setFlyoutTab(null); }}
                  style={{
                    padding: "10px 10px",
                    borderRadius: 6,
                    cursor: "pointer",
                    borderBottom: "1px solid #1a1a1a",
                    transition: "background 0.1s ease",
                  }}
                  onMouseEnter={(e) => (e.currentTarget.style.background = "rgba(255,255,255,0.03)")}
                  onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
                >
                  <Space size={8}>
                    <FolderOpenOutlined style={{ color: "#dcb67a", fontSize: 14 }} />
                    <div>
                      <Typography.Text style={{ color: "#d9d9d9", fontSize: 12, display: "block" }}>
                        {project.name}
                      </Typography.Text>
                      {project.path && (
                        <Typography.Text style={{ color: "#595959", fontSize: 10 }}>
                          {project.path.length > 30 ? "..." + project.path.slice(-30) : project.path}
                        </Typography.Text>
                      )}
                    </div>
                  </Space>
                </div>
              ))}
              {filteredProjects.length === 0 && (
                <Typography.Text style={{ color: "#595959", fontSize: 12, padding: 8, display: "block" }}>
                  No hay proyectos
                </Typography.Text>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export { pathToTab };
