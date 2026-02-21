import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { Tree, Select, Input, Dropdown, Modal, message } from "antd";
import {
  FolderOutlined,
  FileOutlined,
  FileTextOutlined,
  Html5Outlined,
  FileMarkdownOutlined,
  ReloadOutlined,
} from "@ant-design/icons";
import {
  listProjectFiles,
  createFileOrDir,
  deleteFileOrDir,
  renameFileOrDir,
  type FileEntry,
  type Project,
} from "../../services/api";
import type { GitStatus } from "../../types";

interface TreeNode {
  title: React.ReactNode;
  key: string;
  isLeaf: boolean;
  icon: React.ReactNode;
  children?: TreeNode[];
  rawName: string;
}

interface FileTreeProps {
  projects: Project[];
  selectedProjectPath: string | null;
  onSelectProject: (projectPath: string) => void;
  onOpenFile: (projectPath: string, relativePath: string, fileName: string) => void;
  gitStatus?: GitStatus | null;
}

// File extension → color mapping
const EXT_COLORS: Record<string, string> = {
  ts: "#3178c6", tsx: "#3178c6",
  js: "#f1e05a", jsx: "#f1e05a",
  json: "#d4a72c", md: "#ffffff",
  css: "#d659ab", scss: "#d659ab", less: "#d659ab",
  html: "#e34c26", htm: "#e34c26",
  py: "#3572a5", rs: "#dea584", go: "#00add8",
  java: "#b07219", sql: "#e38c00",
  yml: "#cb171e", yaml: "#cb171e",
  sh: "#89e051", bash: "#89e051",
  svg: "#ffb13b", xml: "#0060ac",
};

// Git status colors
const GIT_COLORS: Record<string, { color: string; letter: string }> = {
  M: { color: "#e2b93d", letter: "M" },
  A: { color: "#73c991", letter: "A" },
  D: { color: "#f44747", letter: "D" },
  R: { color: "#73c991", letter: "R" },
  C: { color: "#f44747", letter: "C" },
  "?": { color: "#73c991", letter: "U" },
  U: { color: "#f44747", letter: "C" },
};

function getFileIcon(name: string, isLeaf: boolean) {
  if (!isLeaf) return <FolderOutlined style={{ color: "#dcb67a" }} />;

  const ext = name.split(".").pop()?.toLowerCase() || "";
  const color = EXT_COLORS[ext] || "#888";

  if (ext === "md") return <FileMarkdownOutlined style={{ color }} />;
  if (ext === "html" || ext === "htm") return <Html5Outlined style={{ color }} />;
  if (["ts", "tsx", "js", "jsx", "json", "css", "scss", "py", "rs", "go", "java", "sql", "yml", "yaml", "sh"].includes(ext)) {
    return <FileTextOutlined style={{ color }} />;
  }

  return <FileOutlined style={{ color: "#888" }} />;
}

function getGitInfo(filePath: string, gitStatus: GitStatus | null): { color: string; letter: string } | null {
  if (!gitStatus) return null;

  const staged = gitStatus.staged?.find((f) => f.path === filePath);
  if (staged) return GIT_COLORS[staged.status] || GIT_COLORS.A;

  const modified = gitStatus.modified?.find((f) => f.path === filePath);
  if (modified) return GIT_COLORS[modified.status] || GIT_COLORS.M;

  if (gitStatus.untracked?.includes(filePath)) return GIT_COLORS["?"];
  if (gitStatus.conflicts?.includes(filePath)) return GIT_COLORS.U;

  return null;
}

/** Build a fingerprint from git status paths to detect real changes */
function gitFingerprint(gitStatus: GitStatus | null): string {
  if (!gitStatus) return "";
  const parts: string[] = [];
  gitStatus.staged?.forEach((f) => parts.push(`s:${f.path}:${f.status}`));
  gitStatus.modified?.forEach((f) => parts.push(`m:${f.path}:${f.status}`));
  gitStatus.untracked?.forEach((p) => parts.push(`u:${p}`));
  gitStatus.conflicts?.forEach((p) => parts.push(`c:${p}`));
  return parts.sort().join("|");
}

export function FileTree({ projects, selectedProjectPath, onSelectProject, onOpenFile, gitStatus }: FileTreeProps) {
  const [treeData, setTreeData] = useState<TreeNode[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchText, setSearchText] = useState("");
  const [contextMenuTarget, setContextMenuTarget] = useState<string | null>(null);
  const prevGitFingerprint = useRef("");

  const buildTreeNode = useCallback((entry: FileEntry, _relativePath: string, parentPath: string): TreeNode => {
    const key = parentPath ? `${parentPath}/${entry.name}` : entry.name;
    const gitInfo = getGitInfo(key, gitStatus || null);

    const titleContent = (
      <span style={{
        color: gitInfo?.color || undefined,
        textDecoration: gitInfo?.letter === "D" ? "line-through" : undefined,
      }}>
        {entry.name}
        {gitInfo && (
          <span style={{
            color: gitInfo.color,
            fontSize: 10,
            marginLeft: 6,
            fontWeight: 600,
          }}>
            {gitInfo.letter}
          </span>
        )}
      </span>
    );

    return {
      title: titleContent,
      key,
      isLeaf: entry.type === "file",
      icon: getFileIcon(entry.name, entry.type === "file"),
      rawName: entry.name,
    };
  }, [gitStatus]);

  const loadDir = useCallback(async (projectPath: string, relativePath: string): Promise<TreeNode[]> => {
    const entries = await listProjectFiles(projectPath, relativePath);
    const sorted = entries.sort((a, b) => {
      if (a.type === b.type) return a.name.localeCompare(b.name);
      return a.type === "directory" ? -1 : 1;
    });

    return sorted.map((entry) => buildTreeNode(entry, relativePath, relativePath));
  }, [buildTreeNode]);

  // Load root when project changes
  useEffect(() => {
    if (!selectedProjectPath) {
      setTreeData([]);
      return;
    }
    setLoading(true);
    loadDir(selectedProjectPath, "").then((nodes) => {
      setTreeData(nodes);
      setLoading(false);
    }).catch(() => setLoading(false));
  }, [selectedProjectPath, loadDir]);

  // Rebuild tree titles ONLY when git status actually changes (fingerprint comparison)
  useEffect(() => {
    if (!gitStatus || treeData.length === 0) return;
    const fp = gitFingerprint(gitStatus);
    if (fp === prevGitFingerprint.current) return; // no real change
    prevGitFingerprint.current = fp;
    setTreeData((prev) => rebuildGitTitles(prev, gitStatus));
  }, [gitStatus]);

  const handleManualRefresh = useCallback(() => {
    if (!selectedProjectPath) return;
    setLoading(true);
    loadDir(selectedProjectPath, "").then((nodes) => {
      setTreeData(nodes);
      setLoading(false);
    }).catch(() => setLoading(false));
  }, [selectedProjectPath, loadDir]);

  const onLoadData = useCallback(async (node: any) => {
    if (!selectedProjectPath || node.children) return;

    const children = await loadDir(selectedProjectPath, node.key);
    setTreeData((prev) => updateTreeData(prev, node.key, children));
  }, [selectedProjectPath, loadDir]);

  const handleSelect = useCallback((_: any, info: any) => {
    const node = info.node;
    if (node.isLeaf && selectedProjectPath) {
      onOpenFile(selectedProjectPath, node.key, node.rawName || node.key.split("/").pop());
    }
  }, [selectedProjectPath, onOpenFile]);

  // Search/filter logic
  const filteredTree = useMemo(() => {
    if (!searchText.trim()) return treeData;
    return filterTree(treeData, searchText.toLowerCase());
  }, [treeData, searchText]);

  // Context menu
  const contextMenuItems = useMemo(() => [
    { key: "newFile", label: "Nuevo archivo" },
    { key: "newFolder", label: "Nueva carpeta" },
    { type: "divider" as const },
    { key: "rename", label: "Renombrar" },
    { key: "delete", label: "Eliminar", danger: true },
    { type: "divider" as const },
    { key: "copyPath", label: "Copiar ruta" },
  ], []);

  const handleContextMenu = useCallback(async (info: { key: string }) => {
    if (!selectedProjectPath || !contextMenuTarget) return;
    const targetPath = contextMenuTarget;

    switch (info.key) {
      case "newFile": {
        const name = window.prompt("Nombre del archivo:");
        if (!name) return;
        const newPath = targetPath ? `${targetPath}/${name}` : name;
        try {
          await createFileOrDir(selectedProjectPath, newPath, "file");
          const parentPath = targetPath;
          const children = await loadDir(selectedProjectPath, parentPath);
          setTreeData((prev) => updateTreeData(prev, parentPath, children));
          message.success(`Archivo ${name} creado`);
        } catch {
          message.error("Error al crear archivo");
        }
        break;
      }
      case "newFolder": {
        const name = window.prompt("Nombre de la carpeta:");
        if (!name) return;
        const newPath = targetPath ? `${targetPath}/${name}` : name;
        try {
          await createFileOrDir(selectedProjectPath, newPath, "directory");
          const parentPath = targetPath;
          const children = await loadDir(selectedProjectPath, parentPath);
          setTreeData((prev) => updateTreeData(prev, parentPath, children));
          message.success(`Carpeta ${name} creada`);
        } catch {
          message.error("Error al crear carpeta");
        }
        break;
      }
      case "rename": {
        const oldName = targetPath.split("/").pop() || targetPath;
        const newName = window.prompt("Nuevo nombre:", oldName);
        if (!newName || newName === oldName) return;
        const parentDir = targetPath.includes("/") ? targetPath.split("/").slice(0, -1).join("/") : "";
        const newPath = parentDir ? `${parentDir}/${newName}` : newName;
        try {
          await renameFileOrDir(selectedProjectPath, targetPath, newPath);
          const children = await loadDir(selectedProjectPath, parentDir);
          if (parentDir) {
            setTreeData((prev) => updateTreeData(prev, parentDir, children));
          } else {
            setTreeData(children);
          }
          message.success(`Renombrado a ${newName}`);
        } catch {
          message.error("Error al renombrar");
        }
        break;
      }
      case "delete": {
        Modal.confirm({
          title: "Eliminar",
          content: `¿Eliminar "${targetPath.split("/").pop()}"?`,
          okText: "Eliminar",
          okButtonProps: { danger: true },
          cancelText: "Cancelar",
          onOk: async () => {
            try {
              await deleteFileOrDir(selectedProjectPath, targetPath);
              const parentDir = targetPath.includes("/") ? targetPath.split("/").slice(0, -1).join("/") : "";
              const children = await loadDir(selectedProjectPath, parentDir);
              if (parentDir) {
                setTreeData((prev) => updateTreeData(prev, parentDir, children));
              } else {
                setTreeData(children);
              }
              message.success("Eliminado");
            } catch {
              message.error("Error al eliminar");
            }
          },
        });
        break;
      }
      case "copyPath": {
        navigator.clipboard.writeText(targetPath);
        message.success("Ruta copiada");
        break;
      }
    }
  }, [selectedProjectPath, contextMenuTarget, loadDir]);

  return (
    <div style={{ height: "100%", display: "flex", flexDirection: "column", background: "#141414" }}>
      <div style={{ padding: "8px", borderBottom: "1px solid #252525" }}>
        <Select
          size="small"
          placeholder="Proyecto"
          value={selectedProjectPath || undefined}
          onChange={onSelectProject}
          style={{ width: "100%", marginBottom: 4 }}
          options={projects.map((p) => ({ value: p.path, label: p.name }))}
          popupMatchSelectWidth={false}
        />
        <div style={{ display: "flex", gap: 4 }}>
          <Input
            size="small"
            placeholder="Buscar archivos..."
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            allowClear
            style={{ background: "#1a1a1a", border: "1px solid #333", flex: 1 }}
          />
          <button
            onClick={handleManualRefresh}
            title="Refrescar"
            style={{
              background: "transparent",
              border: "1px solid #333",
              borderRadius: 4,
              color: "#888",
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              width: 24,
              height: 24,
              padding: 0,
              flexShrink: 0,
            }}
          >
            <ReloadOutlined style={{ fontSize: 11 }} />
          </button>
        </div>
      </div>
      <div style={{ flex: 1, overflow: "auto", padding: "4px 0" }}>
        {loading ? (
          <div style={{ display: "flex", justifyContent: "center", padding: 20, color: "#555", fontSize: 12 }}>
            Cargando...
          </div>
        ) : (
          <Dropdown
            menu={{ items: contextMenuItems, onClick: handleContextMenu }}
            trigger={["contextMenu"]}
          >
            <div>
              <Tree.DirectoryTree
                treeData={filteredTree}
                loadData={onLoadData}
                onSelect={handleSelect}
                onRightClick={(info) => setContextMenuTarget(info.node.key as string)}
                showIcon
                style={{ background: "transparent", color: "#d4d4d4" }}
              />
            </div>
          </Dropdown>
        )}
      </div>
    </div>
  );
}

function updateTreeData(list: TreeNode[], key: string, children: TreeNode[]): TreeNode[] {
  return list.map((node) => {
    if (node.key === key) {
      return { ...node, children };
    }
    if (node.children) {
      return { ...node, children: updateTreeData(node.children, key, children) };
    }
    return node;
  });
}

function filterTree(nodes: TreeNode[], search: string): TreeNode[] {
  const result: TreeNode[] = [];
  for (const node of nodes) {
    if (node.rawName.toLowerCase().includes(search)) {
      result.push(node);
    } else if (node.children) {
      const filtered = filterTree(node.children, search);
      if (filtered.length > 0) {
        result.push({ ...node, children: filtered });
      }
    }
  }
  return result;
}

function rebuildGitTitles(nodes: TreeNode[], gitStatus: GitStatus): TreeNode[] {
  return nodes.map((node) => {
    const gitInfo = getGitInfo(node.key, gitStatus);
    const newTitle = (
      <span style={{
        color: gitInfo?.color || undefined,
        textDecoration: gitInfo?.letter === "D" ? "line-through" : undefined,
      }}>
        {node.rawName}
        {gitInfo && (
          <span style={{
            color: gitInfo.color,
            fontSize: 10,
            marginLeft: 6,
            fontWeight: 600,
          }}>
            {gitInfo.letter}
          </span>
        )}
      </span>
    );

    return {
      ...node,
      title: newTitle,
      icon: getFileIcon(node.rawName, node.isLeaf),
      children: node.children ? rebuildGitTitles(node.children, gitStatus) : undefined,
    };
  });
}
