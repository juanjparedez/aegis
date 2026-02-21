import { useState, useEffect } from "react";
import { Typography } from "antd";
import { ClockCircleOutlined } from "@ant-design/icons";
import dayjs from "dayjs";
import utc from "dayjs/plugin/utc";
import timezone from "dayjs/plugin/timezone";
import "dayjs/locale/es";

dayjs.extend(utc);
dayjs.extend(timezone);
dayjs.locale("es");

const { Title, Text } = Typography;

const TZ = "America/Argentina/Buenos_Aires";

export function ClockWidget() {
  const [currentTime, setCurrentTime] = useState(dayjs());

  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(dayjs()), 1000);
    return () => clearInterval(timer);
  }, []);

  const tzTime = currentTime.tz(TZ);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      <Title level={2} style={{ margin: 0, fontFamily: "monospace", lineHeight: 1 }}>
        {tzTime.format("HH:mm:ss")}
      </Title>
      <Text type="secondary" style={{ fontSize: 12 }}>
        {tzTime.format("dddd, D MMMM YYYY")}
      </Text>
    </div>
  );
}

export const clockWidgetMeta = {
  type: "clock",
  label: "Reloj",
  icon: <ClockCircleOutlined style={{ color: "#faad14" }} />,
  defaultLevel: "compact" as const,
  defaultSize: { w: 2, h: 2 },
  minSize: { w: 2, h: 2 },
  maxSize: { w: 4, h: 3 },
};
