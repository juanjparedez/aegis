import { useState, useEffect } from "react";
import { Button, Input, List, Breadcrumb, Space, Spin, Typography, message } from "antd";
import {
  FolderOutlined,
  FolderOpenOutlined,
  HomeOutlined,
  WindowsOutlined,
  RightOutlined,
  ArrowUpOutlined,
} from "@ant-design/icons";
import { fetchFilesystemRoots, browseFilesystem, type FolderRoot, type FolderEntry } from "../services/api";

const { Text } = Typography;

interface FolderBrowserProps {
  value?: string;
  onChange: (path: string) => void;
}

export function FolderBrowser({ value, onChange }: FolderBrowserProps) {
  const [roots, setRoots] = useState<FolderRoot[]>([]);
  const [currentPath, setCurrentPath] = useState<string>(value || "");
  const [entries, setEntries] = useState<FolderEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [manualPath, setManualPath] = useState("");

  useEffect(() => {
    fetchFilesystemRoots()
      .then(setRoots)
      .catch(() => message.error("No se pudieron cargar las raices del filesystem"));
  }, []);

  const navigateTo = async (path: string) => {
    setLoading(true);
    try {
      const result = await browseFilesystem(path);
      setEntries(result);
      setCurrentPath(path);
      onChange(path);
    } catch {
      message.error("No se pudo acceder a esa carpeta");
    } finally {
      setLoading(false);
    }
  };

  const handleManualGo = () => {
    if (manualPath.trim()) {
      navigateTo(manualPath.trim());
      setManualPath("");
    }
  };

  const navigateUp = () => {
    if (!currentPath || currentPath === "/") return;
    const parent = currentPath.replace(/\/[^/]+\/?$/, "") || "/";
    navigateTo(parent);
  };

  // Build breadcrumb segments from currentPath
  const breadcrumbItems = () => {
    if (!currentPath) return [];
    const parts = currentPath.split("/").filter(Boolean);
    const items: { title: React.ReactNode; path: string }[] = [
      { title: "/", path: "/" },
    ];
    let accumulated = "";
    for (const part of parts) {
      accumulated += "/" + part;
      const p = accumulated;
      items.push({ title: part, path: p });
    }
    return items;
  };

  return (
    <div style={{ border: "1px solid #303030", borderRadius: 6, overflow: "hidden" }}>
      {/* Root chips */}
      <div style={{ padding: "8px 12px", borderBottom: "1px solid #303030", background: "#1a1a1a" }}>
        <Space wrap size={4}>
          {roots.map((root) => (
            <Button
              key={root.path}
              size="small"
              type={currentPath === root.path ? "primary" : "default"}
              icon={root.type === "windows" ? <WindowsOutlined /> : <HomeOutlined />}
              onClick={() => navigateTo(root.path)}
            >
              {root.label}
            </Button>
          ))}
        </Space>
      </div>

      {/* Breadcrumb + Up button */}
      {currentPath && (
        <div style={{ padding: "6px 12px", borderBottom: "1px solid #303030", display: "flex", alignItems: "center", gap: 8 }}>
          <Button
            size="small"
            type="text"
            icon={<ArrowUpOutlined />}
            onClick={navigateUp}
            disabled={!currentPath || currentPath === "/"}
          />
          <Breadcrumb
            items={breadcrumbItems().map((item) => ({
              title: (
                <a onClick={() => navigateTo(item.path)} style={{ cursor: "pointer" }}>
                  {item.title}
                </a>
              ),
            }))}
          />
        </div>
      )}

      {/* Directory listing */}
      <div style={{ maxHeight: 250, overflowY: "auto", background: "#141414" }}>
        {loading ? (
          <div style={{ textAlign: "center", padding: 24 }}>
            <Spin size="small" />
          </div>
        ) : !currentPath ? (
          <div style={{ padding: "24px", textAlign: "center" }}>
            <Text type="secondary">Selecciona una raiz para comenzar a navegar</Text>
          </div>
        ) : entries.length === 0 ? (
          <div style={{ padding: "24px", textAlign: "center" }}>
            <Text type="secondary">Carpeta vacia (sin subdirectorios)</Text>
          </div>
        ) : (
          <List
            size="small"
            dataSource={entries}
            renderItem={(entry) => (
              <List.Item
                style={{ padding: "4px 12px", cursor: "pointer", borderBottom: "1px solid #222" }}
                onClick={() => navigateTo(entry.path)}
              >
                <Space>
                  {entry.hasChildren ? <FolderOutlined style={{ color: "#faad14" }} /> : <FolderOpenOutlined style={{ color: "#888" }} />}
                  <Text>{entry.name}</Text>
                  {entry.hasChildren && <RightOutlined style={{ fontSize: 10, color: "#555" }} />}
                </Space>
              </List.Item>
            )}
          />
        )}
      </div>

      {/* Manual path input */}
      <div style={{ padding: "8px 12px", borderTop: "1px solid #303030", background: "#1a1a1a" }}>
        <Space.Compact style={{ width: "100%" }}>
          <Input
            size="small"
            placeholder="Ruta manual: /home/user/project"
            value={manualPath}
            onChange={(e) => setManualPath(e.target.value)}
            onPressEnter={handleManualGo}
          />
          <Button size="small" type="primary" onClick={handleManualGo}>
            Ir
          </Button>
        </Space.Compact>
      </div>

      {/* Selected path */}
      {currentPath && (
        <div style={{ padding: "8px 12px", borderTop: "1px solid #303030", background: "#1f1f1f", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <Text type="secondary" style={{ fontSize: 12 }}>
            <FolderOpenOutlined /> {currentPath}
          </Text>
          <Button size="small" type="primary" onClick={() => onChange(currentPath)}>
            Seleccionar esta carpeta
          </Button>
        </div>
      )}
    </div>
  );
}
