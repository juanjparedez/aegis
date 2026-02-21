import { useState, useCallback, useRef, useEffect, useMemo } from "react";
import { message, Slider, Switch, Select, Typography, Tooltip } from "antd";
import { CloseOutlined, SettingOutlined, ReloadOutlined } from "@ant-design/icons";
import { FileTree } from "./FileTree";
import { EditorTabs } from "./EditorTabs";
import { MonacoEditor, detectLanguage } from "./MonacoEditor";
import { TerminalPanel } from "./TerminalPanel";
import { IdeStatusBar } from "./IdeStatusBar";
import { IdeGitPanel } from "./IdeGitPanel";
import { DiffViewer } from "./DiffViewer";
import { useTerminalWs } from "../../hooks/useTerminal";
import { readFileContent, writeFileContent, fetchGitStatus, fetchGitDiff, type Project } from "../../services/api";
import type { OpenFile, GitStatus } from "../../types";

interface IdePanelProps {
  projects: Project[];
}

export interface DiffTab {
  path: string;
  original: string;
  modified: string;
  language: string;
}

export interface IdeConfig {
  fontSize: number;
  wordWrap: "on" | "off";
  minimap: boolean;
  autoComplete: boolean;
  tabSize: number;
  terminalFontSize: number;
  gitPollInterval: number;
}

const DEFAULT_CONFIG: IdeConfig = {
  fontSize: 14,
  wordWrap: "on",
  minimap: false,
  autoComplete: true,
  tabSize: 2,
  terminalFontSize: 14,
  gitPollInterval: 15,
};

const CONFIG_KEY = "aegis-ide-config";

function loadConfig(): IdeConfig {
  try {
    const saved = localStorage.getItem(CONFIG_KEY);
    if (saved) return { ...DEFAULT_CONFIG, ...JSON.parse(saved) };
  } catch { /* ignore */ }
  return { ...DEFAULT_CONFIG };
}

function saveConfig(config: IdeConfig) {
  localStorage.setItem(CONFIG_KEY, JSON.stringify(config));
}

const MIN_TREE_WIDTH = 150;
const MAX_TREE_WIDTH = 500;
const MIN_TERMINAL_HEIGHT = 100;
const MAX_TERMINAL_RATIO = 0.7;

export function IdePanel({ projects }: IdePanelProps) {
  const [selectedProjectPath, setSelectedProjectPath] = useState<string | null>(
    projects.length > 0 ? projects[0].path : null
  );
  const [openFiles, setOpenFiles] = useState<OpenFile[]>([]);
  const [activeFilePath, setActiveFilePath] = useState<string | null>(null);
  const [treeWidth, setTreeWidth] = useState(250);
  const [terminalHeight, setTerminalHeight] = useState(300);
  const [terminalCollapsed, setTerminalCollapsed] = useState(true);
  const [gitStatus, setGitStatus] = useState<GitStatus | null>(null);
  const [showGitPanel, setShowGitPanel] = useState(false);
  const [showConfig, setShowConfig] = useState(false);
  const [diffTabs, setDiffTabs] = useState<DiffTab[]>([]);
  const [saveFlash, setSaveFlash] = useState<string | null>(null);
  const [config, setConfig] = useState<IdeConfig>(loadConfig);
  const containerRef = useRef<HTMLDivElement>(null);
  const prevGitPathsRef = useRef<string>("");

  const ws = useTerminalWs();

  const updateConfig = useCallback((partial: Partial<IdeConfig>) => {
    setConfig((prev) => {
      const next = { ...prev, ...partial };
      saveConfig(next);
      return next;
    });
  }, []);

  const resetConfig = useCallback(() => {
    setConfig({ ...DEFAULT_CONFIG });
    saveConfig(DEFAULT_CONFIG);
  }, []);

  // Connect WS on mount
  useEffect(() => {
    ws.connect();
    return () => ws.disconnect();
  }, []);

  // Keyboard shortcuts
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.key === "`") {
        e.preventDefault();
        setTerminalCollapsed((prev) => !prev);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  // Fetch git status with configurable poll interval
  useEffect(() => {
    if (!selectedProjectPath) {
      setGitStatus(null);
      return;
    }
    const project = projects.find((p) => p.path === selectedProjectPath);
    if (!project) return;

    let mounted = true;
    const fetchStatus = () => {
      fetchGitStatus(project.id).then((status) => {
        if (mounted) setGitStatus(status);
      }).catch(() => {
        if (mounted) setGitStatus(null);
      });
    };

    fetchStatus();
    const interval = setInterval(fetchStatus, config.gitPollInterval * 1000);
    return () => { mounted = false; clearInterval(interval); };
  }, [selectedProjectPath, projects, config.gitPollInterval]);

  // Track git path changes to avoid unnecessary FileTree rebuilds
  const gitPathsFingerprint = useMemo(() => {
    if (!gitStatus) return "";
    const paths = [
      ...(gitStatus.staged || []).map((f) => `S:${f.path}`),
      ...(gitStatus.modified || []).map((f) => `M:${f.path}`),
      ...(gitStatus.untracked || []).map((u) => `U:${u}`),
      ...(gitStatus.conflicts || []).map((c) => `C:${c}`),
    ].sort().join("|");
    return paths;
  }, [gitStatus]);

  // Only pass gitStatus to FileTree when fingerprint actually changes
  const stableGitStatus = useMemo(() => {
    if (gitPathsFingerprint !== prevGitPathsRef.current) {
      prevGitPathsRef.current = gitPathsFingerprint;
      return gitStatus;
    }
    return gitStatus;
  }, [gitPathsFingerprint, gitStatus]);

  const activeFile = openFiles.find((f) => f.path === activeFilePath) || null;
  const activeDiff = diffTabs.find((d) => `diff:${d.path}` === activeFilePath) || null;
  const selectedProject = projects.find((p) => p.path === selectedProjectPath) || null;

  const openFile = useCallback(async (projectPath: string, relativePath: string, fileName: string) => {
    const fullPath = `${projectPath}/${relativePath}`;
    const existing = openFiles.find((f) => f.path === fullPath);
    if (existing) {
      setActiveFilePath(fullPath);
      return;
    }
    try {
      const content = await readFileContent(projectPath, relativePath);
      const language = detectLanguage(fileName);
      const newFile: OpenFile = { path: fullPath, projectPath, name: fileName, content, dirty: false, language };
      setOpenFiles((prev) => [...prev, newFile]);
      setActiveFilePath(fullPath);
    } catch {
      message.error(`Error al abrir ${fileName}`);
    }
  }, [openFiles]);

  const openDiffTab = useCallback(async (filePath: string) => {
    const diffKey = `diff:${filePath}`;
    if (diffTabs.find((d) => `diff:${d.path}` === diffKey)) {
      setActiveFilePath(diffKey);
      return;
    }
    const project = projects.find((p) => p.path === selectedProjectPath);
    if (!project) return;
    try {
      const diff = await fetchGitDiff(project.id, filePath);
      const fileName = filePath.split("/").pop() || filePath;
      const language = detectLanguage(fileName);
      setDiffTabs((prev) => [...prev, { path: filePath, original: diff.original || "", modified: diff.modified || "", language }]);
      setActiveFilePath(diffKey);
    } catch {
      message.error(`Error al obtener diff de ${filePath}`);
    }
  }, [diffTabs, selectedProjectPath, projects]);

  const closeFile = useCallback((path: string) => {
    if (path.startsWith("diff:")) {
      const diffPath = path.replace("diff:", "");
      setDiffTabs((prev) => prev.filter((d) => d.path !== diffPath));
    } else {
      setOpenFiles((prev) => prev.filter((f) => f.path !== path));
    }
    if (activeFilePath === path) {
      const allPaths = [
        ...openFiles.map((f) => f.path),
        ...diffTabs.map((d) => `diff:${d.path}`),
      ].filter((p) => p !== path);
      setActiveFilePath(allPaths.length > 0 ? allPaths[allPaths.length - 1] : null);
    }
  }, [activeFilePath, openFiles, diffTabs]);

  const handleContentChange = useCallback((content: string) => {
    if (!activeFilePath || activeFilePath.startsWith("diff:")) return;
    setOpenFiles((prev) =>
      prev.map((f) => f.path === activeFilePath ? { ...f, content, dirty: true } : f)
    );
  }, [activeFilePath]);

  const handleSave = useCallback(async () => {
    if (!activeFile || !activeFile.dirty) return;
    const relativePath = activeFile.path.replace(activeFile.projectPath + "/", "");
    try {
      await writeFileContent(activeFile.projectPath, relativePath, activeFile.content);
      setOpenFiles((prev) => prev.map((f) => f.path === activeFile.path ? { ...f, dirty: false } : f));
      setSaveFlash(activeFile.path);
      setTimeout(() => setSaveFlash(null), 500);
      message.success(`${activeFile.name} guardado`);
    } catch {
      message.error(`Error al guardar ${activeFile.name}`);
    }
  }, [activeFile]);

  // Draggable dividers
  const handleTreeDrag = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startWidth = treeWidth;
    const onMove = (ev: MouseEvent) => {
      const delta = ev.clientX - startX;
      setTreeWidth(Math.max(MIN_TREE_WIDTH, Math.min(MAX_TREE_WIDTH, startWidth + delta)));
    };
    const onUp = () => {
      document.removeEventListener("mousemove", onMove);
      document.removeEventListener("mouseup", onUp);
    };
    document.addEventListener("mousemove", onMove);
    document.addEventListener("mouseup", onUp);
  }, [treeWidth]);

  const handleTerminalDrag = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    const startY = e.clientY;
    const startHeight = terminalHeight;
    const containerHeight = containerRef.current?.clientHeight || 600;
    const onMove = (ev: MouseEvent) => {
      const delta = startY - ev.clientY;
      const maxH = containerHeight * MAX_TERMINAL_RATIO;
      setTerminalHeight(Math.max(MIN_TERMINAL_HEIGHT, Math.min(maxH, startHeight + delta)));
    };
    const onUp = () => {
      document.removeEventListener("mousemove", onMove);
      document.removeEventListener("mouseup", onUp);
    };
    document.addEventListener("mousemove", onMove);
    document.addEventListener("mouseup", onUp);
  }, [terminalHeight]);

  const defaultCwd = selectedProjectPath || projects[0]?.path || "/tmp";

  const allTabs = [
    ...openFiles.map((f) => ({ path: f.path, name: f.name, dirty: f.dirty, isDiff: false })),
    ...diffTabs.map((d) => ({ path: `diff:${d.path}`, name: `${d.path.split("/").pop()} (diff)`, dirty: false, isDiff: true })),
  ];

  const refreshGitStatus = useCallback(() => {
    const project = projects.find((p) => p.path === selectedProjectPath);
    if (!project) return;
    fetchGitStatus(project.id).then(setGitStatus).catch(() => {});
  }, [selectedProjectPath, projects]);

  const gitBadge = gitStatus
    ? (gitStatus.modified?.length || 0) + (gitStatus.untracked?.length || 0) + (gitStatus.staged?.length || 0)
    : 0;

  return (
    <div ref={containerRef} style={{ height: "100%", display: "flex", flexDirection: "column", background: "#0a0a0a", position: "relative" }}>
      {/* Top section: Sidebar + Editor */}
      <div style={{ flex: 1, display: "flex", overflow: "hidden", minHeight: 0 }}>
        {/* Activity bar */}
        <div style={{
          width: 36,
          flexShrink: 0,
          background: "#181818",
          borderRight: "1px solid #252525",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          paddingTop: 8,
          gap: 4,
        }}>
          <ActivityBarIcon
            icon="files"
            active={!showGitPanel && !showConfig}
            onClick={() => { setShowGitPanel(false); setShowConfig(false); }}
            title="Explorer"
          />
          <ActivityBarIcon
            icon="git"
            active={showGitPanel}
            onClick={() => { setShowGitPanel(true); setShowConfig(false); }}
            title="Source Control"
            badge={gitBadge || undefined}
          />
          <div style={{ flex: 1 }} />
          <ActivityBarIcon
            icon="settings"
            active={showConfig}
            onClick={() => setShowConfig((p) => !p)}
            title="Configuracion"
          />
          <div style={{ height: 8 }} />
        </div>

        {/* Sidebar: FileTree / GitPanel / Config */}
        <div style={{ width: treeWidth, flexShrink: 0, borderRight: "1px solid #252525", overflow: "hidden", display: "flex", flexDirection: "column" }}>
          {showConfig ? (
            <ConfigPanel config={config} onUpdate={updateConfig} onReset={resetConfig} onClose={() => setShowConfig(false)} />
          ) : showGitPanel ? (
            <IdeGitPanel
              projectId={selectedProject?.id || null}
              gitStatus={gitStatus}
              onRefresh={refreshGitStatus}
              onOpenDiff={openDiffTab}
            />
          ) : (
            <FileTree
              projects={projects}
              selectedProjectPath={selectedProjectPath}
              onSelectProject={setSelectedProjectPath}
              onOpenFile={openFile}
              gitStatus={stableGitStatus}
            />
          )}
        </div>

        {/* Tree resize handle */}
        <div
          onMouseDown={handleTreeDrag}
          style={{ width: 4, cursor: "col-resize", background: "transparent", flexShrink: 0 }}
          onMouseEnter={(e) => (e.currentTarget.style.background = "#1668dc")}
          onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
        />

        {/* Editor area */}
        <div style={{ flex: 1, display: "flex", flexDirection: "column", overflow: "hidden", minWidth: 0 }}>
          <EditorTabs
            files={allTabs}
            activeFilePath={activeFilePath}
            onSelectFile={setActiveFilePath}
            onCloseFile={closeFile}
            saveFlash={saveFlash}
          />
          {activeFilePath && !activeFilePath.startsWith("diff:") && (
            <div style={{
              padding: "2px 12px",
              fontSize: 11,
              color: "#666",
              background: "#141414",
              borderBottom: "1px solid #1a1a1a",
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
            }}>
              {activeFilePath.split("/").map((part, i, arr) => (
                <span key={i}>
                  {i > 0 && <span style={{ color: "#444", margin: "0 3px" }}>/</span>}
                  <span style={{ color: i === arr.length - 1 ? "#d4d4d4" : "#666" }}>{part}</span>
                </span>
              ))}
            </div>
          )}
          <div style={{ flex: 1, overflow: "hidden" }}>
            {activeDiff ? (
              <DiffViewer diff={activeDiff} />
            ) : (
              <MonacoEditor
                file={activeFile}
                onChange={handleContentChange}
                onSave={handleSave}
                config={config}
              />
            )}
          </div>
        </div>
      </div>

      {/* Terminal resize handle */}
      {!terminalCollapsed && (
        <div
          onMouseDown={handleTerminalDrag}
          style={{ height: 4, cursor: "row-resize", background: "#252525", flexShrink: 0 }}
          onMouseEnter={(e) => (e.currentTarget.style.background = "#1668dc")}
          onMouseLeave={(e) => (e.currentTarget.style.background = "#252525")}
        />
      )}

      {/* Terminal panel */}
      {!terminalCollapsed && (
        <div style={{ height: terminalHeight, flexShrink: 0, overflow: "hidden" }}>
          <TerminalPanel
            defaultCwd={defaultCwd}
            wsConnected={ws.connected}
            onWsConnect={ws.connect}
            wsSend={ws.send}
            wsAddHandler={ws.addHandler}
            fontSize={config.terminalFontSize}
          />
        </div>
      )}

      {/* Status bar */}
      <IdeStatusBar
        gitStatus={gitStatus}
        terminalCollapsed={terminalCollapsed}
        onToggleTerminal={() => setTerminalCollapsed((prev) => !prev)}
        projectId={selectedProject?.id}
        onBranchChanged={refreshGitStatus}
        config={config}
        onToggleConfig={() => setShowConfig((p) => !p)}
      />
    </div>
  );
}

// --- Activity Bar Icon ---
function ActivityBarIcon({ icon, active, onClick, title, badge }: {
  icon: "files" | "git" | "settings";
  active: boolean;
  onClick: () => void;
  title: string;
  badge?: number;
}) {
  const svgPaths: Record<string, string> = {
    files: "M17.5 0h-9L7 1.5V6H2.5L1 7.5v15.07L2.5 24h12.07L16 22.57V18h4.7l1.3-1.43V4.5L17.5 0zm0 2.12l2.38 2.38H17.5V2.12zm-3 20.38h-12v-15H7v9.07L8.5 18h6v4.5zm6-6h-12v-15H16V6h4.5v10.5z",
    git: "M21.007 8.222A3.738 3.738 0 0 0 15.045 5.2a3.737 3.737 0 0 0 1.156 6.583 2.988 2.988 0 0 1-2.668 1.67h-2.99a4.456 4.456 0 0 0-2.989 1.165V7.559a3.737 3.737 0 1 0-1.494 0v8.883a3.737 3.737 0 1 0 1.654.28 2.99 2.99 0 0 1 2.83-2.066h2.988a4.482 4.482 0 0 0 4.223-3.089 3.736 3.736 0 0 0 3.25-3.345zM4.793 3.677a2.244 2.244 0 1 1 2.244 2.243A2.246 2.246 0 0 1 4.793 3.677zm2.244 18.645a2.244 2.244 0 1 1 2.244-2.243 2.246 2.246 0 0 1-2.244 2.243zm9.5-11.208a2.244 2.244 0 1 1 2.244-2.243 2.246 2.246 0 0 1-2.244 2.243z",
    settings: "M19.14 12.94c.04-.3.06-.61.06-.94 0-.32-.02-.64-.07-.94l2.03-1.58a.49.49 0 0 0 .12-.61l-1.92-3.32a.49.49 0 0 0-.59-.22l-2.39.96c-.5-.38-1.03-.7-1.62-.94l-.36-2.54a.484.484 0 0 0-.48-.41h-3.84c-.24 0-.43.17-.47.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96c-.22-.08-.47 0-.59.22L2.74 8.87c-.12.21-.08.47.12.61l2.03 1.58c-.05.3-.09.63-.09.94s.02.64.07.94l-2.03 1.58a.49.49 0 0 0-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.47-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32c.12-.22.07-.47-.12-.61l-2.01-1.58zM12 15.6A3.6 3.6 0 1 1 15.6 12 3.611 3.611 0 0 1 12 15.6z",
  };

  return (
    <Tooltip title={title} placement="right" mouseEnterDelay={0.5}>
      <div
        onClick={onClick}
        style={{
          width: 28,
          height: 28,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          cursor: "pointer",
          borderLeft: active ? "2px solid #1668dc" : "2px solid transparent",
          opacity: active ? 1 : 0.5,
          position: "relative",
          transition: "opacity 0.15s",
        }}
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill={active ? "#d4d4d4" : "#888"}>
          <path d={svgPaths[icon]} />
        </svg>
        {badge !== undefined && badge > 0 && (
          <span style={{
            position: "absolute",
            top: 0,
            right: -2,
            background: "#1668dc",
            color: "#fff",
            fontSize: 9,
            lineHeight: "14px",
            minWidth: 14,
            height: 14,
            borderRadius: 7,
            textAlign: "center",
            padding: "0 3px",
          }}>
            {badge > 99 ? "99+" : badge}
          </span>
        )}
      </div>
    </Tooltip>
  );
}

// --- Config Panel ---
function ConfigPanel({ config, onUpdate, onReset, onClose }: {
  config: IdeConfig;
  onUpdate: (partial: Partial<IdeConfig>) => void;
  onReset: () => void;
  onClose: () => void;
}) {
  return (
    <div style={{ height: "100%", display: "flex", flexDirection: "column", background: "#141414" }}>
      <div style={{ padding: "10px 12px", borderBottom: "1px solid #252525", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <Typography.Text style={{ color: "#d4d4d4", fontSize: 12, fontWeight: 600, textTransform: "uppercase", letterSpacing: 0.5 }}>
          Configuracion
        </Typography.Text>
        <CloseOutlined onClick={onClose} style={{ color: "#666", fontSize: 11, cursor: "pointer" }} />
      </div>

      <div style={{ flex: 1, overflow: "auto", padding: 12 }}>
        {/* Editor section */}
        <SectionHeader>Editor</SectionHeader>

        <ConfigRow label="Tamano de fuente">
          <Slider
            min={10} max={22} value={config.fontSize}
            onChange={(v) => onUpdate({ fontSize: v })}
            style={{ width: 100 }}
            tooltip={{ formatter: (v) => `${v}px` }}
          />
        </ConfigRow>

        <ConfigRow label="Tab size">
          <Select
            size="small"
            value={config.tabSize}
            onChange={(v) => onUpdate({ tabSize: v })}
            options={[{ label: "2", value: 2 }, { label: "4", value: 4 }]}
            style={{ width: 60 }}
          />
        </ConfigRow>

        <ConfigRow label="Word wrap">
          <Switch
            size="small"
            checked={config.wordWrap === "on"}
            onChange={(v) => onUpdate({ wordWrap: v ? "on" : "off" })}
          />
        </ConfigRow>

        <ConfigRow label="Minimap">
          <Switch size="small" checked={config.minimap} onChange={(v) => onUpdate({ minimap: v })} />
        </ConfigRow>

        <ConfigRow label="Autocompletado">
          <Switch size="small" checked={config.autoComplete} onChange={(v) => onUpdate({ autoComplete: v })} />
        </ConfigRow>

        {/* Terminal section */}
        <SectionHeader>Terminal</SectionHeader>

        <ConfigRow label="Tamano de fuente">
          <Slider
            min={10} max={20} value={config.terminalFontSize}
            onChange={(v) => onUpdate({ terminalFontSize: v })}
            style={{ width: 100 }}
            tooltip={{ formatter: (v) => `${v}px` }}
          />
        </ConfigRow>

        {/* Git section */}
        <SectionHeader>Git</SectionHeader>

        <ConfigRow label="Poll interval">
          <Slider
            min={5} max={60} step={5} value={config.gitPollInterval}
            onChange={(v) => onUpdate({ gitPollInterval: v })}
            style={{ width: 100 }}
            tooltip={{ formatter: (v) => `${v}s` }}
          />
        </ConfigRow>

        {/* Reset */}
        <div style={{ marginTop: 16, borderTop: "1px solid #252525", paddingTop: 12 }}>
          <div
            onClick={onReset}
            style={{ color: "#888", fontSize: 11, cursor: "pointer", display: "flex", alignItems: "center", gap: 4 }}
            onMouseEnter={(e) => (e.currentTarget.style.color = "#d4d4d4")}
            onMouseLeave={(e) => (e.currentTarget.style.color = "#888")}
          >
            <ReloadOutlined style={{ fontSize: 10 }} /> Restablecer defaults
          </div>
        </div>
      </div>
    </div>
  );
}

function SectionHeader({ children }: { children: React.ReactNode }) {
  return (
    <Typography.Text style={{
      display: "block",
      color: "#888",
      fontSize: 10,
      fontWeight: 600,
      textTransform: "uppercase",
      letterSpacing: 0.5,
      marginTop: 12,
      marginBottom: 6,
    }}>
      {children}
    </Typography.Text>
  );
}

function ConfigRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "4px 0" }}>
      <Typography.Text style={{ color: "#ccc", fontSize: 12 }}>{label}</Typography.Text>
      {children}
    </div>
  );
}
