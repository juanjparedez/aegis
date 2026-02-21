import { useState, useEffect, useCallback } from "react";
import { Typography, List, Tag, Space, Spin, Empty, Button, Modal } from "antd";
import { AlertOutlined } from "@ant-design/icons";
import { fetchAlerts, type AlertItem } from "../../../services/api";
import dayjs from "dayjs";
import relativeTime from "dayjs/plugin/relativeTime";

dayjs.extend(relativeTime);

const { Text } = Typography;

const MAX_VISIBLE = 3;

const SEVERITY_COLORS: Record<string, string> = {
  rojo: "#ff4d4f",
  naranja: "#fa8c16",
  amarillo: "#fadb14",
  verde: "#52c41a",
  red: "#ff4d4f",
  orange: "#fa8c16",
  yellow: "#fadb14",
  green: "#52c41a",
};

function AlertListItem({ item }: { item: AlertItem }) {
  return (
    <List.Item style={{ borderBottom: "1px solid #303030", padding: "6px 0" }}>
      <List.Item.Meta
        title={
          <Space size={6}>
            <Tag
              color={SEVERITY_COLORS[item.severity.toLowerCase()] || "#1890ff"}
              style={{ fontSize: 10, margin: 0, lineHeight: "18px" }}
            >
              {item.severity.toUpperCase()}
            </Tag>
            <Text style={{ color: "#d9d9d9", fontSize: 12 }}>{item.title}</Text>
          </Space>
        }
        description={
          <Space size={8}>
            {item.zone && (
              <Text type="secondary" style={{ fontSize: 11 }}>{item.zone}</Text>
            )}
            {item.pubDate && (
              <Text type="secondary" style={{ fontSize: 10 }}>
                {dayjs(item.pubDate).fromNow()}
              </Text>
            )}
          </Space>
        }
      />
    </List.Item>
  );
}

export function AlertsWidget() {
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchAlerts();
      setAlerts(data.items);
    } catch (err) {
      console.error("Failed to fetch alerts:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    const interval = setInterval(load, 300_000); // 5 min
    return () => clearInterval(interval);
  }, [load]);

  (AlertsWidget as any).refresh = load;

  if (loading && alerts.length === 0) {
    return <div style={{ textAlign: "center", padding: 20 }}><Spin /></div>;
  }

  if (alerts.length === 0) {
    return <Empty description="Sin alertas activas" image={Empty.PRESENTED_IMAGE_SIMPLE} />;
  }

  const visible = alerts.slice(0, MAX_VISIBLE);
  const hasMore = alerts.length > MAX_VISIBLE;

  return (
    <>
      <List
        size="small"
        dataSource={visible}
        renderItem={(item) => <AlertListItem item={item} />}
      />
      {hasMore && (
        <Button
          type="link"
          size="small"
          onClick={() => setModalOpen(true)}
          style={{ padding: "4px 0 0", fontSize: 12 }}
        >
          Ver {alerts.length - MAX_VISIBLE} alertas m\u00e1s...
        </Button>
      )}
      <Modal
        title="Alertas"
        open={modalOpen}
        onCancel={() => setModalOpen(false)}
        footer={null}
        width={600}
      >
        <div style={{ maxHeight: 400, overflow: "auto" }}>
          <List
            size="small"
            dataSource={alerts}
            renderItem={(item) => <AlertListItem item={item} />}
          />
        </div>
      </Modal>
    </>
  );
}

export const alertsWidgetMeta = {
  type: "alerts",
  label: "Alertas",
  icon: <AlertOutlined style={{ color: "#ff4d4f" }} />,
  defaultLevel: "standard" as const,
  defaultSize: { w: 4, h: 4 },
  minSize: { w: 3, h: 3 },
};
