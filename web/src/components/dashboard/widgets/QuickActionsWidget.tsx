import { Button, Space } from "antd";
import {
  PlusOutlined,
  MessageOutlined,
  AppstoreOutlined,
  FolderOpenOutlined,
  ThunderboltOutlined,
} from "@ant-design/icons";
import type { ActiveTab } from "../../../types";

interface QuickActionsWidgetProps {
  onNavigate: (tab: ActiveTab) => void;
}

const ACTIONS: { label: string; icon: React.ReactNode; tab: ActiveTab; color: string }[] = [
  { label: "Chat", icon: <MessageOutlined />, tab: "chat", color: "#1890ff" },
  { label: "Tareas", icon: <AppstoreOutlined />, tab: "tasks", color: "#722ed1" },
  { label: "Proyectos", icon: <FolderOpenOutlined />, tab: "projects", color: "#13c2c2" },
];

export function QuickActionsWidget({ onNavigate }: QuickActionsWidgetProps) {
  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
      {ACTIONS.map((action) => (
        <Button
          key={action.tab}
          type="default"
          icon={action.icon}
          onClick={() => onNavigate(action.tab)}
          style={{
            borderColor: "#303030",
            background: "#1a1a1a",
            flex: "1 1 calc(50% - 4px)",
            height: 40,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 6,
          }}
        >
          {action.label}
        </Button>
      ))}
    </div>
  );
}

export const quickActionsWidgetMeta = {
  type: "quickActions",
  label: "Acciones Rapidas",
  icon: <ThunderboltOutlined style={{ color: "#faad14" }} />,
  defaultLevel: "compact" as const,
  defaultSize: { w: 3, h: 2 },
  minSize: { w: 2, h: 2 },
};
