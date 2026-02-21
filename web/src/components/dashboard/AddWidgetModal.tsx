import { Modal, List, Button, Tag, Space, Typography, Empty } from "antd";
import { PlusOutlined } from "@ant-design/icons";
import { WIDGET_REGISTRY, type WidgetMeta } from "./widgetRegistry";
import type { DashboardWidgetConfig } from "./useDashboardConfig";
import type { LayoutItem } from "react-grid-layout";

const { Text } = Typography;

interface AddWidgetModalProps {
  open: boolean;
  onClose: () => void;
  currentWidgets: DashboardWidgetConfig[];
  onAdd: (widget: DashboardWidgetConfig, layout: LayoutItem) => void;
}

export function AddWidgetModal({ open, onClose, currentWidgets, onAdd }: AddWidgetModalProps) {
  const visibleTypes = new Set(
    currentWidgets.filter((w) => w.visible).map((w) => w.type)
  );

  const available = WIDGET_REGISTRY.filter((meta) => !visibleTypes.has(meta.type));

  const handleAdd = (meta: WidgetMeta) => {
    // Check if widget existed before (was hidden)
    const existing = currentWidgets.find((w) => w.type === meta.type && !w.visible);

    if (existing) {
      // Re-enable it by calling onAdd with existing config
      onAdd(
        { ...existing, visible: true },
        { i: existing.id, x: 0, y: Infinity, w: meta.defaultSize.w, h: meta.defaultSize.h, minW: meta.minSize.w, minH: meta.minSize.h }
      );
    } else {
      const id = `${meta.type}-${Date.now()}`;
      onAdd(
        { id, type: meta.type, level: meta.defaultLevel, visible: true, settings: {} },
        { i: id, x: 0, y: Infinity, w: meta.defaultSize.w, h: meta.defaultSize.h, minW: meta.minSize.w, minH: meta.minSize.h }
      );
    }
  };

  return (
    <Modal
      title="Agregar Widget"
      open={open}
      onCancel={onClose}
      footer={null}
      width={480}
    >
      {available.length === 0 ? (
        <Empty description="Todos los widgets ya estan visibles" image={Empty.PRESENTED_IMAGE_SIMPLE} />
      ) : (
        <List
          dataSource={available}
          renderItem={(meta) => (
            <List.Item
              actions={[
                <Button
                  type="primary"
                  size="small"
                  icon={<PlusOutlined />}
                  onClick={() => handleAdd(meta)}
                >
                  Agregar
                </Button>,
              ]}
            >
              <List.Item.Meta
                avatar={<span style={{ fontSize: 24 }}>{meta.icon}</span>}
                title={<Text style={{ color: "#d9d9d9" }}>{meta.label}</Text>}
                description={
                  <Space size={4}>
                    <Tag>{meta.defaultLevel}</Tag>
                    <Text type="secondary" style={{ fontSize: 11 }}>
                      {meta.defaultSize.w}x{meta.defaultSize.h}
                    </Text>
                  </Space>
                }
              />
            </List.Item>
          )}
        />
      )}
    </Modal>
  );
}
