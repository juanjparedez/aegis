import { useState, useEffect, useRef, useCallback } from "react";
import { Badge, Typography, Input } from "antd";
import { SwapOutlined } from "@ant-design/icons";
import { useWorkspace } from "../contexts/WorkspaceContext";

interface WorkspaceQuickSwitchProps {
  open: boolean;
  onClose: () => void;
}

export function WorkspaceQuickSwitch({ open, onClose }: WorkspaceQuickSwitchProps) {
  const { workspaces, activeWorkspaceId, switchWorkspace } = useWorkspace();
  const [search, setSearch] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<any>(null);

  const filtered = workspaces.filter((ws) =>
    ws.name.toLowerCase().includes(search.toLowerCase())
  );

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

  const handleSelect = useCallback((id: string) => {
    switchWorkspace(id);
    onClose();
  }, [switchWorkspace, onClose]);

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
        handleSelect(filtered[selectedIndex].id);
      }
    }
  }, [filtered, selectedIndex, handleSelect, onClose]);

  if (!open) return null;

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
        paddingTop: "15vh",
      }}
      onClick={onClose}
    >
      <div
        style={{
          width: 420,
          maxHeight: 400,
          background: "#1a1a1a",
          border: "1px solid #303030",
          borderRadius: 12,
          overflow: "hidden",
          boxShadow: "0 8px 32px rgba(0, 0, 0, 0.5)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ padding: "12px 16px", borderBottom: "1px solid #303030" }}>
          <Input
            ref={inputRef}
            prefix={<SwapOutlined style={{ color: "#8c8c8c" }} />}
            placeholder="Cambiar workspace..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={handleKeyDown}
            variant="borderless"
            style={{ background: "transparent", color: "#e5e5e5", fontSize: 15 }}
          />
        </div>
        <div style={{ maxHeight: 320, overflowY: "auto", padding: "4px 0" }}>
          {filtered.length === 0 ? (
            <div style={{ padding: "16px", textAlign: "center", color: "#8c8c8c" }}>
              No se encontraron workspaces
            </div>
          ) : (
            filtered.map((ws, index) => (
              <div
                key={ws.id}
                onClick={() => handleSelect(ws.id)}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 12,
                  padding: "10px 16px",
                  cursor: "pointer",
                  background: index === selectedIndex ? "#252525" : "transparent",
                  borderLeft: ws.id === activeWorkspaceId ? `3px solid ${ws.color}` : "3px solid transparent",
                }}
                onMouseEnter={() => setSelectedIndex(index)}
              >
                <Badge color={ws.color} />
                <div style={{ flex: 1 }}>
                  <Typography.Text strong style={{ color: "#e5e5e5", fontSize: 14 }}>
                    {ws.name}
                  </Typography.Text>
                  {ws.description && (
                    <div style={{ color: "#8c8c8c", fontSize: 12 }}>{ws.description}</div>
                  )}
                </div>
                {ws.id === activeWorkspaceId && (
                  <Typography.Text type="secondary" style={{ fontSize: 11 }}>actual</Typography.Text>
                )}
              </div>
            ))
          )}
        </div>
        <div style={{ padding: "8px 16px", borderTop: "1px solid #303030", display: "flex", gap: 16 }}>
          <Typography.Text type="secondary" style={{ fontSize: 11 }}>
            <kbd style={{ background: "#303030", padding: "1px 4px", borderRadius: 3, fontSize: 10 }}>
              {"↑↓"}
            </kbd> navegar
          </Typography.Text>
          <Typography.Text type="secondary" style={{ fontSize: 11 }}>
            <kbd style={{ background: "#303030", padding: "1px 4px", borderRadius: 3, fontSize: 10 }}>
              Enter
            </kbd> seleccionar
          </Typography.Text>
          <Typography.Text type="secondary" style={{ fontSize: 11 }}>
            <kbd style={{ background: "#303030", padding: "1px 4px", borderRadius: 3, fontSize: 10 }}>
              Esc
            </kbd> cerrar
          </Typography.Text>
        </div>
      </div>
    </div>
  );
}
