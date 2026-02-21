import type { ReactNode } from "react";
import { Card, Button, Space, Typography, Badge } from "antd";
import { ReloadOutlined, CloseOutlined, HolderOutlined } from "@ant-design/icons";

const { Text } = Typography;

export type CardLevel = "hero" | "standard" | "compact";

interface DashboardCardProps {
  title: string;
  icon: ReactNode;
  level: CardLevel;
  refreshing?: boolean;
  onRefresh?: () => void;
  liveInterval?: number;
  editMode?: boolean;
  onRemove?: () => void;
  extra?: ReactNode;
  children: ReactNode;
}

const LEVEL_STYLES: Record<CardLevel, {
  background: string;
  borderLeft: string;
  titleSize: number;
  titleWeight: number;
  iconSize: number;
  padding: number;
  headerHeight: number;
}> = {
  hero: {
    background: "#1a1a1a",
    borderLeft: "3px solid #1668dc",
    titleSize: 16,
    titleWeight: 600,
    iconSize: 22,
    padding: 20,
    headerHeight: 48,
  },
  standard: {
    background: "#1c1c1c",
    borderLeft: "none",
    titleSize: 14,
    titleWeight: 600,
    iconSize: 18,
    padding: 16,
    headerHeight: 40,
  },
  compact: {
    background: "#1f1f1f",
    borderLeft: "none",
    titleSize: 13,
    titleWeight: 500,
    iconSize: 14,
    padding: 12,
    headerHeight: 32,
  },
};

export function DashboardCard({
  title,
  icon,
  level,
  refreshing,
  onRefresh,
  liveInterval,
  editMode,
  onRemove,
  extra,
  children,
}: DashboardCardProps) {
  const styles = LEVEL_STYLES[level];

  const headerContent = (
    <div style={{
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      height: styles.headerHeight,
      marginBottom: 8,
    }}>
      <Space size={8} align="center">
        {editMode && (
          <span className="drag-handle" style={{ cursor: "grab", color: "#555", fontSize: 16 }}>
            <HolderOutlined />
          </span>
        )}
        <span style={{ fontSize: styles.iconSize, display: "flex", alignItems: "center" }}>{icon}</span>
        <Text strong style={{ fontSize: styles.titleSize, fontWeight: styles.titleWeight }}>
          {title}
        </Text>
        {liveInterval && (
          <Badge status="processing" text={<Text type="secondary" style={{ fontSize: 10 }}>live</Text>} />
        )}
      </Space>
      <Space size={4}>
        {extra}
        {onRefresh && (
          <Button
            type="text"
            size="small"
            icon={<ReloadOutlined spin={refreshing} />}
            onClick={onRefresh}
            style={{ fontSize: 12 }}
          />
        )}
        {editMode && onRemove && (
          <Button
            type="text"
            size="small"
            danger
            icon={<CloseOutlined />}
            onClick={onRemove}
          />
        )}
      </Space>
    </div>
  );

  return (
    <Card
      bordered={false}
      style={{
        background: styles.background,
        borderLeft: styles.borderLeft,
        height: "100%",
        borderRadius: 8,
        ...(editMode ? { border: "1px dashed #1668dc", opacity: 0.95 } : {}),
      }}
      styles={{ body: { padding: styles.padding, height: "100%", display: "flex", flexDirection: "column" } }}
    >
      {headerContent}
      <div style={{ flex: 1, overflow: "hidden" }}>
        {children}
      </div>
    </Card>
  );
}
