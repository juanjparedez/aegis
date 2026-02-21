import { useState, useEffect, useCallback } from "react";
import { Typography, Input, Button, Space, Statistic, Tag, Alert, Spin, Empty, Row, Col } from "antd";
import { CloudOutlined, ReloadOutlined, ThunderboltOutlined } from "@ant-design/icons";
import { fetchWeather, type WeatherResponse } from "../../../services/api";

const { Title, Text } = Typography;

export function WeatherWidget() {
  const [location, setLocation] = useState("Buenos Aires");
  const [loading, setLoading] = useState(false);
  const [weather, setWeather] = useState<WeatherResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (loc: string) => {
    if (!loc.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const data = await fetchWeather(loc);
      setWeather(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error fetching weather");
      setWeather(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load(location);
  }, []);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      <Space size={4}>
        <Input
          size="small"
          placeholder="Ciudad"
          value={location}
          onChange={(e) => setLocation(e.target.value)}
          onPressEnter={() => load(location)}
          style={{ flex: 1 }}
        />
        <Button type="text" size="small" icon={<ReloadOutlined />} onClick={() => load(location)} loading={loading} />
      </Space>

      {error && (
        <Alert message={error} type="error" showIcon closable onClose={() => setError(null)} />
      )}

      {loading && !weather && (
        <div style={{ textAlign: "center", padding: 16 }}><Spin /></div>
      )}

      {weather && (
        <Space direction="vertical" size={8} style={{ width: "100%" }}>
          {weather.maxThreatLevel !== "NONE" && (
            <Alert
              message={`Amenaza nivel ${weather.maxThreatLevel}`}
              type="warning"
              showIcon
              icon={<ThunderboltOutlined />}
              style={{ padding: "4px 12px" }}
            />
          )}
          <div style={{ textAlign: "center" }}>
            <Title level={1} style={{ margin: 0 }}>{weather.average.temperature}°C</Title>
            <Text type="secondary">Sensacion: {weather.average.feelsLike}°C</Text>
          </div>
          <Row gutter={[8, 8]}>
            <Col span={12}>
              <Statistic title="Humedad" value={weather.average.humidity} suffix="%" valueStyle={{ fontSize: 16 }} />
            </Col>
            <Col span={12}>
              <Statistic title="Viento" value={weather.average.windSpeed} suffix="km/h" valueStyle={{ fontSize: 16 }} />
            </Col>
          </Row>
          <div>
            <Text strong style={{ fontSize: 12 }}>Fuentes:</Text>
            <div style={{ marginTop: 4 }}>
              {weather.sources.map(s => (
                <Tag key={s.provider} color="default" style={{ fontSize: 11 }}>{s.provider}: {s.temperature}°</Tag>
              ))}
            </div>
          </div>
        </Space>
      )}

      {!weather && !loading && !error && (
        <Empty description="Busca una ciudad" image={Empty.PRESENTED_IMAGE_SIMPLE} />
      )}
    </div>
  );
}

export const weatherWidgetMeta = {
  type: "weather",
  label: "Clima",
  icon: <CloudOutlined style={{ color: "#1890ff" }} />,
  defaultLevel: "standard" as const,
  defaultSize: { w: 4, h: 5 },
  minSize: { w: 3, h: 3 },
};
