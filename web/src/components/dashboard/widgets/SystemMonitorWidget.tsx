import { useState, useEffect, useCallback } from "react";
import { Typography, Progress, Space, Spin } from "antd";
import { DesktopOutlined } from "@ant-design/icons";
import { fetchSystemStatus, type SystemStatusResponse } from "../../../services/api";

const { Text } = Typography;

export function SystemMonitorWidget() {
  const [status, setStatus] = useState<SystemStatusResponse | null>(null);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchSystemStatus();
      setStatus(data);
    } catch (err) {
      console.error("Failed to fetch system status:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    const interval = setInterval(load, 30_000);
    return () => clearInterval(interval);
  }, [load]);

  // Expose refresh
  (SystemMonitorWidget as any).refresh = load;

  if (loading && !status) {
    return <div style={{ textAlign: "center", padding: 20 }}><Spin /></div>;
  }

  if (!status) {
    return <Text type="secondary">Sin datos</Text>;
  }

  const memPercent = Math.round((status.memory.used / status.memory.total) * 100);
  const diskPercent = Math.round((status.disk.used / status.disk.total) * 100);

  const formatBytes = (bytes: number) => {
    if (bytes >= 1e9) return `${(bytes / 1e9).toFixed(1)} GB`;
    if (bytes >= 1e6) return `${(bytes / 1e6).toFixed(0)} MB`;
    return `${(bytes / 1e3).toFixed(0)} KB`;
  };

  const formatUptime = (seconds: number) => {
    const days = Math.floor(seconds / 86400);
    const hours = Math.floor((seconds % 86400) / 3600);
    const mins = Math.floor((seconds % 3600) / 60);
    if (days > 0) return `${days}d ${hours}h`;
    if (hours > 0) return `${hours}h ${mins}m`;
    return `${mins}m`;
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <div>
        <Space style={{ width: "100%", justifyContent: "space-between" }}>
          <Text style={{ fontSize: 12 }}>CPU</Text>
          <Text type="secondary" style={{ fontSize: 11 }}>{status.cpu.count} cores</Text>
        </Space>
        <Progress
          percent={Math.round(status.cpu.usage)}
          size="small"
          strokeColor={status.cpu.usage > 80 ? "#ff4d4f" : status.cpu.usage > 50 ? "#faad14" : "#52c41a"}
        />
      </div>

      <div>
        <Space style={{ width: "100%", justifyContent: "space-between" }}>
          <Text style={{ fontSize: 12 }}>Memoria</Text>
          <Text type="secondary" style={{ fontSize: 11 }}>
            {formatBytes(status.memory.used)} / {formatBytes(status.memory.total)}
          </Text>
        </Space>
        <Progress
          percent={memPercent}
          size="small"
          strokeColor={memPercent > 85 ? "#ff4d4f" : memPercent > 60 ? "#faad14" : "#52c41a"}
        />
      </div>

      <div>
        <Space style={{ width: "100%", justifyContent: "space-between" }}>
          <Text style={{ fontSize: 12 }}>Disco</Text>
          <Text type="secondary" style={{ fontSize: 11 }}>
            {formatBytes(status.disk.used)} / {formatBytes(status.disk.total)}
          </Text>
        </Space>
        <Progress
          percent={diskPercent}
          size="small"
          strokeColor={diskPercent > 90 ? "#ff4d4f" : diskPercent > 70 ? "#faad14" : "#52c41a"}
        />
      </div>

      <Text type="secondary" style={{ fontSize: 10, textAlign: "right" }}>
        Uptime: {formatUptime(status.uptime)} | {status.platform}
      </Text>
    </div>
  );
}

export const systemMonitorWidgetMeta = {
  type: "systemMonitor",
  label: "Sistema",
  icon: <DesktopOutlined style={{ color: "#13c2c2" }} />,
  defaultLevel: "standard" as const,
  defaultSize: { w: 4, h: 4 },
  minSize: { w: 3, h: 3 },
};
