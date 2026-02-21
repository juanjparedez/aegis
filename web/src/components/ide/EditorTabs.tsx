import { Tabs, Modal } from "antd";
import { DiffOutlined } from "@ant-design/icons";

interface TabInfo {
  path: string;
  name: string;
  dirty: boolean;
  isDiff?: boolean;
}

interface EditorTabsProps {
  files: TabInfo[];
  activeFilePath: string | null;
  onSelectFile: (path: string) => void;
  onCloseFile: (path: string) => void;
  saveFlash?: string | null;
}

const EXT_ICON_COLORS: Record<string, string> = {
  ts: "#3178c6", tsx: "#3178c6",
  js: "#f1e05a", jsx: "#f1e05a",
  json: "#d4a72c", md: "#fff",
  css: "#d659ab", scss: "#d659ab",
  html: "#e34c26", py: "#3572a5",
  rs: "#dea584", go: "#00add8",
  sql: "#e38c00", yml: "#cb171e", yaml: "#cb171e",
  sh: "#89e051",
};

function getExtColor(name: string): string {
  const ext = name.split(".").pop()?.toLowerCase() || "";
  return EXT_ICON_COLORS[ext] || "#888";
}

export function EditorTabs({ files, activeFilePath, onSelectFile, onCloseFile, saveFlash }: EditorTabsProps) {
  const handleEdit = (targetKey: React.MouseEvent | React.KeyboardEvent | string, action: "add" | "remove") => {
    if (action !== "remove") return;
    const path = targetKey as string;
    const file = files.find((f) => f.path === path);

    if (file?.dirty) {
      Modal.confirm({
        title: "Cambios sin guardar",
        content: `"${file.name}" tiene cambios sin guardar. ¿Cerrar de todas formas?`,
        okText: "Cerrar sin guardar",
        cancelText: "Cancelar",
        onOk: () => onCloseFile(path),
      });
    } else {
      onCloseFile(path);
    }
  };

  if (files.length === 0) return null;

  const items = files.map((file) => ({
    key: file.path,
    label: (
      <span style={{
        display: "flex",
        alignItems: "center",
        gap: 5,
        fontSize: 12,
        transition: "color 0.3s",
        ...(saveFlash === file.path ? { color: "#73c991" } : {}),
      }}>
        {file.isDiff ? (
          <DiffOutlined style={{ fontSize: 11, color: "#569cd6" }} />
        ) : (
          <span style={{
            width: 6,
            height: 6,
            borderRadius: "50%",
            background: getExtColor(file.name),
            flexShrink: 0,
          }} />
        )}
        <span>{file.name}</span>
        {file.dirty && (
          <span style={{
            width: 7,
            height: 7,
            borderRadius: "50%",
            background: "#e06c75",
            flexShrink: 0,
            marginLeft: -2,
          }} />
        )}
      </span>
    ),
    closable: true,
  }));

  return (
    <Tabs
      type="editable-card"
      activeKey={activeFilePath || undefined}
      onChange={onSelectFile}
      onEdit={handleEdit}
      hideAdd
      size="small"
      style={{ marginBottom: 0 }}
      tabBarStyle={{
        margin: 0,
        background: "#1e1e1e",
        borderBottom: "1px solid #303030",
        paddingLeft: 4,
        height: 32,
        minHeight: 32,
      }}
      items={items}
    />
  );
}
