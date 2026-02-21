import { useState, useEffect } from "react";
import { Layout, Tag, Space, Badge } from "antd";
import { SafetyCertificateOutlined } from "@ant-design/icons";
import { useWorkspace } from "../contexts/WorkspaceContext";
import dayjs from "dayjs";
import utc from "dayjs/plugin/utc";
import timezone from "dayjs/plugin/timezone";
import "dayjs/locale/es";

dayjs.extend(utc);
dayjs.extend(timezone);
dayjs.locale("es");

const TZ = "America/Argentina/Buenos_Aires";

function HeaderClock() {
  const [now, setNow] = useState(() => dayjs().tz(TZ));

  useEffect(() => {
    const timer = setInterval(() => setNow(dayjs().tz(TZ)), 60_000);
    return () => clearInterval(timer);
  }, []);

  const formatted = now.format("HH:mm") + " \u00b7 " + now.format("ddd. D MMM");

  return (
    <span style={{ color: "#8c8c8c", fontSize: 13, fontFamily: "monospace" }}>
      {formatted}
    </span>
  );
}

interface HeaderProps {
  connected: boolean;
}

export function Header({ connected }: HeaderProps) {
  const { activeWorkspace } = useWorkspace();

  return (
    <Layout.Header
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        background: "#141414",
        borderBottom: "1px solid #303030",
        padding: "0 24px",
      }}
    >
      <Space size={16}>
        <Space>
          <SafetyCertificateOutlined style={{ fontSize: 24, color: "#1668dc" }} />
          <span style={{ fontSize: 20, fontWeight: 700, color: "#e5e5e5" }}>AEGIS</span>
        </Space>
        {activeWorkspace && (
          <Space size={6}>
            <Badge color={activeWorkspace.color} />
            <span style={{ color: "#8c8c8c", fontSize: 13 }}>{activeWorkspace.name}</span>
          </Space>
        )}
        <HeaderClock />
      </Space>
      <Tag color={connected ? "green" : "red"}>{connected ? "Connected" : "Disconnected"}</Tag>
    </Layout.Header>
  );
}
