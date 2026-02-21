import { useState, useEffect } from "react";
import { Drawer, List, Tag, Typography, Space } from "antd";
import { fetchConnectorHistory } from "../../services/api";
import type { SyncLogEntry } from "../../types";

interface ConnectorSyncHistoryProps {
  connectorId: string | null;
  onClose: () => void;
}

const STATUS_COLORS: Record<string, string> = {
  running: "blue",
  success: "green",
  failed: "red",
};

export function ConnectorSyncHistory({ connectorId, onClose }: ConnectorSyncHistoryProps) {
  const [entries, setEntries] = useState<SyncLogEntry[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!connectorId) return;
    setLoading(true);
    fetchConnectorHistory(connectorId)
      .then(setEntries)
      .catch(() => setEntries([]))
      .finally(() => setLoading(false));
  }, [connectorId]);

  return (
    <Drawer
      title="Historial de Sincronizacion"
      open={!!connectorId}
      onClose={onClose}
      width={420}
    >
      <List
        loading={loading}
        dataSource={entries}
        locale={{ emptyText: "Sin historial" }}
        renderItem={(entry) => (
          <List.Item>
            <List.Item.Meta
              title={
                <Space>
                  <Tag color={STATUS_COLORS[entry.status]}>{entry.status}</Tag>
                  <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                    {new Date(entry.startedAt).toLocaleString()}
                  </Typography.Text>
                </Space>
              }
              description={
                <Space direction="vertical" size={2}>
                  <span>
                    Fetched: {entry.itemsFetched} | Created: {entry.itemsCreated} | Updated: {entry.itemsUpdated}
                  </span>
                  {entry.error && (
                    <Typography.Text type="danger" style={{ fontSize: 12 }}>
                      {entry.error}
                    </Typography.Text>
                  )}
                  {entry.completedAt && (
                    <Typography.Text type="secondary" style={{ fontSize: 11 }}>
                      Completado: {new Date(entry.completedAt).toLocaleString()}
                    </Typography.Text>
                  )}
                </Space>
              }
            />
          </List.Item>
        )}
      />
    </Drawer>
  );
}
