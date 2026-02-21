import { useState, useEffect, useCallback } from "react";
import { Card, List, Button, Tag, Space, Typography, Popconfirm, message, Tooltip } from "antd";
import { PlusOutlined, SyncOutlined, DeleteOutlined, HistoryOutlined, SlackOutlined, ApiOutlined } from "@ant-design/icons";
import { useWorkspace } from "../../contexts/WorkspaceContext";
import { fetchConnectors, deleteConnector, syncConnector } from "../../services/api";
import type { Connector } from "../../types";
import { ConnectorForm } from "./ConnectorForm";
import { ConnectorSyncHistory } from "./ConnectorSyncHistory";

const TYPE_ICONS: Record<string, React.ReactNode> = {
  slack: <SlackOutlined />,
  jira: <ApiOutlined />,
  asana: <ApiOutlined />,
};

const STATUS_COLORS: Record<string, string> = {
  active: "green",
  paused: "orange",
  error: "red",
};

export function ConnectorList() {
  const { activeWorkspaceId } = useWorkspace();
  const [connectors, setConnectors] = useState<Connector[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [syncing, setSyncing] = useState<string | null>(null);
  const [historyConnectorId, setHistoryConnectorId] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const data = await fetchConnectors(activeWorkspaceId);
      setConnectors(data);
    } catch {
      message.error("Error cargando conectores");
    } finally {
      setLoading(false);
    }
  }, [activeWorkspaceId]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const handleDelete = async (id: string) => {
    try {
      await deleteConnector(id);
      setConnectors((prev) => prev.filter((c) => c.id !== id));
      message.success("Conector eliminado");
    } catch {
      message.error("Error eliminando conector");
    }
  };

  const handleSync = async (id: string) => {
    setSyncing(id);
    try {
      const result = await syncConnector(id);
      message.success(`Sync completado: ${result.itemsFetched} items, ${result.itemsCreated} creados`);
      refresh();
    } catch {
      message.error("Error sincronizando");
    } finally {
      setSyncing(null);
    }
  };

  return (
    <div style={{ padding: 24 }}>
      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 16 }}>
        <Typography.Title level={4} style={{ margin: 0, color: "#e5e5e5" }}>
          Conectores
        </Typography.Title>
        <Button type="primary" icon={<PlusOutlined />} onClick={() => setShowForm(true)}>
          Nuevo Conector
        </Button>
      </div>

      <List
        loading={loading}
        dataSource={connectors}
        locale={{ emptyText: "No hay conectores configurados" }}
        renderItem={(connector) => (
          <Card
            size="small"
            style={{ marginBottom: 8, background: "#1a1a1a", borderColor: "#303030" }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <Space>
                {TYPE_ICONS[connector.type] ?? <ApiOutlined />}
                <Typography.Text strong style={{ color: "#e5e5e5" }}>
                  {connector.name}
                </Typography.Text>
                <Tag>{connector.type.toUpperCase()}</Tag>
                <Tag color={STATUS_COLORS[connector.status]}>{connector.status}</Tag>
              </Space>
              <Space>
                {connector.lastSyncAt && (
                  <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                    Ultimo sync: {new Date(connector.lastSyncAt).toLocaleString()}
                  </Typography.Text>
                )}
                <Tooltip title="Sincronizar">
                  <Button
                    type="text"
                    size="small"
                    icon={<SyncOutlined spin={syncing === connector.id} />}
                    onClick={() => handleSync(connector.id)}
                    disabled={syncing !== null}
                  />
                </Tooltip>
                <Tooltip title="Historial">
                  <Button
                    type="text"
                    size="small"
                    icon={<HistoryOutlined />}
                    onClick={() => setHistoryConnectorId(connector.id)}
                  />
                </Tooltip>
                <Popconfirm title="Eliminar conector?" onConfirm={() => handleDelete(connector.id)}>
                  <Button type="text" size="small" danger icon={<DeleteOutlined />} />
                </Popconfirm>
              </Space>
            </div>
            {connector.lastError && (
              <Typography.Text type="danger" style={{ fontSize: 12, display: "block", marginTop: 4 }}>
                Error: {connector.lastError}
              </Typography.Text>
            )}
          </Card>
        )}
      />

      <ConnectorForm
        open={showForm}
        onClose={() => setShowForm(false)}
        onCreated={() => {
          setShowForm(false);
          refresh();
        }}
      />

      <ConnectorSyncHistory
        connectorId={historyConnectorId}
        onClose={() => setHistoryConnectorId(null)}
      />
    </div>
  );
}
