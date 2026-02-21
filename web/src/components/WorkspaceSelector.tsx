import { useState } from "react";
import { Dropdown, Button, Space, Badge, Typography } from "antd";
import { SwapOutlined, PlusOutlined, SettingOutlined } from "@ant-design/icons";
import { useWorkspace } from "../contexts/WorkspaceContext";
import type { MenuProps } from "antd";

interface WorkspaceSelectorProps {
  onOpenManager: () => void;
}

export function WorkspaceSelector({ onOpenManager }: WorkspaceSelectorProps) {
  const { workspaces, activeWorkspace, switchWorkspace } = useWorkspace();

  const items: MenuProps["items"] = [
    ...workspaces.map((ws) => ({
      key: ws.id,
      label: (
        <Space>
          <Badge color={ws.color} />
          <span>{ws.name}</span>
          {ws.isDefault && (
            <Typography.Text type="secondary" style={{ fontSize: 11 }}>
              (default)
            </Typography.Text>
          )}
        </Space>
      ),
    })),
    { type: "divider" as const },
    {
      key: "_manage",
      label: (
        <Space>
          <SettingOutlined />
          <span>Gestionar workspaces</span>
        </Space>
      ),
    },
  ];

  const handleClick: MenuProps["onClick"] = ({ key }) => {
    if (key === "_manage") {
      onOpenManager();
    } else {
      switchWorkspace(key);
    }
  };

  return (
    <Dropdown menu={{ items, onClick: handleClick, selectedKeys: activeWorkspace ? [activeWorkspace.id] : [] }} trigger={["click"]}>
      <Button
        type="text"
        size="small"
        style={{
          width: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: "4px 8px",
          marginBottom: 8,
          borderRadius: 6,
          background: "#1a1a1a",
          border: "1px solid #303030",
        }}
      >
        <Space size={4}>
          <Badge color={activeWorkspace?.color ?? "#1890ff"} />
          <SwapOutlined style={{ fontSize: 12 }} />
        </Space>
      </Button>
    </Dropdown>
  );
}
