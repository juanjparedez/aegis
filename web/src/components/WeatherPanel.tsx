import { useState, useEffect } from "react";
import {
  Card,
  Space,
  Typography,
  Input,
  Button,
  Row,
  Col,
  Statistic,
  Tag,
  Alert,
  Spin,
  Select,
} from "antd";
import {
  CloudOutlined,
  SearchOutlined,
  ReloadOutlined,
  ThunderboltOutlined,
  ClockCircleOutlined,
} from "@ant-design/icons";
import { fetchWeather, type WeatherResponse } from "../services/api";
import dayjs from "dayjs";
import utc from "dayjs/plugin/utc";
import timezone from "dayjs/plugin/timezone";

dayjs.extend(utc);
dayjs.extend(timezone);

const { Title, Text } = Typography;

export function WeatherPanel() {
  const [location, setLocation] = useState("Buenos Aires");
  const [loading, setLoading] = useState(false);
  const [weather, setWeather] = useState<WeatherResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [currentTime, setCurrentTime] = useState(dayjs());
  const [selectedTimezone, setSelectedTimezone] = useState(dayjs.tz.guess());

  const timezones = [
    { value: dayjs.tz.guess(), label: `Local (${dayjs.tz.guess()})` },
    { value: "America/New_York", label: "New York (EST)" },
    { value: "Europe/London", label: "London (GMT)" },
    { value: "Asia/Tokyo", label: "Tokyo (JST)" },
    { value: "Australia/Sydney", label: "Sydney (AEDT)" },
    { value: "UTC", label: "UTC" },
  ];

  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(dayjs());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const loadWeather = async (loc: string) => {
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
  };

  // Load on mount
  useEffect(() => {
    loadWeather(location);
  }, []);

  const handleSearch = () => {
    loadWeather(location);
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") {
      handleSearch();
    }
  };

  return (
    <>
      {/* Header */}
      <div style={{ padding: "16px 24px", borderBottom: "1px solid #303030" }}>
        <Row gutter={16} align="middle">
          <Col flex="auto">
            <Space align="center">
              <CloudOutlined style={{ fontSize: 24, color: "#1890ff" }} />
              <Title level={4} style={{ margin: 0 }}>
                Clima Multi-Fuente
              </Title>
              <Tag color="blue">PUBLIC</Tag>
            </Space>
          </Col>
          <Col flex="400px">
            <Input
              placeholder="Buscar ciudad..."
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              onKeyPress={handleKeyPress}
              prefix={<SearchOutlined style={{ color: "#666" }} />}
              suffix={
                <Button
                  type="text"
                  icon={<ReloadOutlined />}
                  onClick={handleSearch}
                  loading={loading}
                />
              }
            />
          </Col>
        </Row>
      </div>

      {/* Content */}
      <div style={{ padding: "24px", overflowY: "auto", height: "calc(100% - 73px)" }}>
        <Space direction="vertical" size="large" style={{ width: "100%" }}>
          {/* Header */}
          <Space align="center" style={{ width: "100%", justifyContent: "space-between" }}>
            <Space>
              <CloudOutlined style={{ fontSize: 24, color: "#1890ff" }} />
              <Title level={3} style={{ margin: 0 }}>
                Clima Multi-Fuente
              </Title>
            </Space>
            <Tag color="blue">PUBLIC</Tag>
          </Space>

          {/* Global Time Card */}
          <Card bordered={false} style={{ background: "#1c1c1c" }}>
            <Row align="middle" justify="space-between">
              <Col>
                <Space direction="vertical" size={0}>
                  <Space align="center">
                    <ClockCircleOutlined style={{ fontSize: 24, color: "#faad14" }} />
                    <Text strong style={{ fontSize: 16, color: "#faad14" }}>
                      Hora Mundial
                    </Text>
                  </Space>
                  <Title level={2} style={{ margin: "8px 0 0 0", fontFamily: "monospace" }}>
                    {currentTime.tz(selectedTimezone).format("HH:mm:ss")}
                  </Title>
                  <Text type="secondary">
                    {currentTime.tz(selectedTimezone).format("dddd, D MMMM YYYY")}
                  </Text>
                </Space>
              </Col>
              <Col>
                <Select
                  value={selectedTimezone}
                  onChange={setSelectedTimezone}
                  style={{ width: 200 }}
                  options={timezones}
                />
              </Col>
            </Row>
          </Card>

          {/* Search */}
          <Input
            size="large"
            placeholder="Buscar ciudad..."
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            onKeyPress={handleKeyPress}
            prefix={<SearchOutlined style={{ color: "#666" }} />}
            suffix={
              <Button
                type="text"
                icon={<ReloadOutlined />}
                onClick={handleSearch}
                loading={loading}
              />
            }
          />

          {/* Error */}
          {error && (
            <Alert
              message="Error"
              description={error}
              type="error"
              showIcon
              closable
              onClose={() => setError(null)}
            />
          )}

          {/* Loading */}
          {loading && (
            <div style={{ textAlign: "center", padding: "40px" }}>
              <Spin size="large" tip="Cargando datos del clima..." />
            </div>
          )}

          {/* Weather Data */}
          {!loading && weather && (
            <Space direction="vertical" size="large" style={{ width: "100%" }}>
              {/* Threat Level Warning */}
              {weather.maxThreatLevel !== "NONE" && (
                <Alert
                  message="Advertencia de seguridad"
                  description={`Sanitizer detectó amenaza nivel ${weather.maxThreatLevel} en los datos del clima`}
                  type="warning"
                  showIcon
                  icon={<ThunderboltOutlined />}
                />
              )}

              {/* Average Card */}
              <Card
                title={`${weather.location} — Promedio`}
                bordered={false}
                style={{ background: "#141414" }}
              >
                <Row gutter={[16, 16]}>
                  <Col xs={12} sm={6}>
                    <Statistic
                      title="Temperatura"
                      value={weather.average.temperature}
                      suffix="°C"
                      valueStyle={{ color: "#1890ff" }}
                    />
                  </Col>
                  <Col xs={12} sm={6}>
                    <Statistic
                      title="Sensación"
                      value={weather.average.feelsLike}
                      suffix="°C"
                      valueStyle={{ color: "#52c41a" }}
                    />
                  </Col>
                  <Col xs={12} sm={6}>
                    <Statistic
                      title="Humedad"
                      value={weather.average.humidity}
                      suffix="%"
                      valueStyle={{ color: "#faad14" }}
                    />
                  </Col>
                  <Col xs={12} sm={6}>
                    <Statistic
                      title="Viento"
                      value={weather.average.windSpeed}
                      suffix="km/h"
                      valueStyle={{ color: "#722ed1" }}
                    />
                  </Col>
                </Row>
              </Card>

              {/* Individual Sources */}
              <Title level={5}>Fuentes ({weather.sources.length})</Title>
              <Row gutter={[16, 16]}>
                {weather.sources.map((source) => (
                  <Col xs={24} sm={12} key={source.provider}>
                    <Card
                      size="small"
                      title={
                        <Space>
                          <CloudOutlined />
                          <Text strong>{source.provider}</Text>
                          {source.threatLevel !== "NONE" && (
                            <Tag color="orange">{source.threatLevel}</Tag>
                          )}
                        </Space>
                      }
                      bordered={false}
                      style={{ background: "#1c1c1c" }}
                    >
                      <Space direction="vertical" style={{ width: "100%" }}>
                        <Space>
                          <Text strong style={{ fontSize: 32 }}>
                            {source.temperature}°C
                          </Text>
                          <Text type="secondary">(feels {source.feelsLike}°C)</Text>
                        </Space>
                        <Text>{source.description}</Text>
                        <div>
                          <Text type="secondary" style={{ fontSize: 12 }}>
                            Humedad: {source.humidity}% • Viento: {source.windSpeed} km/h
                          </Text>
                        </div>
                      </Space>
                    </Card>
                  </Col>
                ))}
              </Row>
            </Space>
          )}
        </Space>
      </div>
    </>
  );
}
