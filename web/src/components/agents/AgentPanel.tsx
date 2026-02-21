import { useState, useEffect, useCallback } from "react";
import { Card, List, Button, Tag, Space, Typography, message, Badge } from "antd";
import { PlusOutlined, RobotOutlined } from "@ant-design/icons";
import { useWorkspace } from "../../contexts/WorkspaceContext";
import { fetchAgents } from "../../services/api";
import type { AgentSession } from "../../types";
import { AgentDetail } from "./AgentDetail";
import { CreateAgentDialog } from "./CreateAgentDialog";

const STATUS_COLORS: Record<string, string> = {
  planning: "blue",
  awaiting_approval: "orange",
  executing: "processing",
  paused: "default",
  completed: "green",
  failed: "red",
  cancelled: "default",
};

const STATUS_LABELS: Record<string, string> = {
  planning: "Planificando",
  awaiting_approval: "Esperando aprobacion",
  executing: "Ejecutando",
  paused: "Pausado",
  completed: "Completado",
  failed: "Fallido",
  cancelled: "Cancelado",
};

export function AgentPanel() {
  const { activeWorkspaceId } = useWorkspace();
  const [sessions, setSessions] = useState<AgentSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const data = await fetchAgents(activeWorkspaceId);
      setSessions(data);
    } catch {
      message.error("Error cargando agentes");
    } finally {
      setLoading(false);
    }
  }, [activeWorkspaceId]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  if (selectedId) {
    return (
      <AgentDetail
        sessionId={selectedId}
        onBack={() => { setSelectedId(null); refresh(); }}
      />
    );
  }

  return (
    <div style={{ padding: 24 }}>
      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 16 }}>
        <Typography.Title level={4} style={{ margin: 0, color: "#e5e5e5" }}>
          <RobotOutlined style={{ marginRight: 8 }} />
          Agentes
        </Typography.Title>
        <Button type="primary" icon={<PlusOutlined />} onClick={() => setShowCreate(true)}>
          Nuevo Agente
        </Button>
      </div>

      <List
        loading={loading}
        dataSource={sessions}
        locale={{ emptyText: "No hay agentes activos" }}
        renderItem={(session) => (
          <Card
            size="small"
            hoverable
            style={{ marginBottom: 8, background: "#1a1a1a", borderColor: "#303030", cursor: "pointer" }}
            onClick={() => setSelectedId(session.id)}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <Space>
                <RobotOutlined style={{ color: "#1890ff" }} />
                <Typography.Text strong style={{ color: "#e5e5e5" }}>
                  {session.name}
                </Typography.Text>
                <Tag color={STATUS_COLORS[session.status]}>
                  {STATUS_LABELS[session.status] ?? session.status}
                </Tag>
                <Tag>{session.llm}</Tag>
              </Space>
              <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                {new Date(session.updatedAt).toLocaleString()}
              </Typography.Text>
            </div>
          </Card>
        )}
      />

      <CreateAgentDialog
        open={showCreate}
        onClose={() => setShowCreate(false)}
        onCreated={() => { setShowCreate(false); refresh(); }}
      />
    </div>
  );
}
