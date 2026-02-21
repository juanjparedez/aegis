import { useState, useEffect, useRef } from "react";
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
    List,
    Empty
} from "antd";
import {
    CloudOutlined,
    ReloadOutlined,
    ThunderboltOutlined,
    ClockCircleOutlined,
    FolderOpenOutlined,
    ProjectOutlined,
    DollarOutlined,
    ArrowUpOutlined,
    ArrowDownOutlined,
    ReadOutlined,
    LinkOutlined,
} from "@ant-design/icons";
import {
    fetchWeather,
    type WeatherResponse,
    fetchProjects,
    type Project,
    fetchCrypto,
    type CryptoResponse,
    fetchNews,
    type NewsResponse,
} from "../services/api";
import { useWorkspace } from "../contexts/WorkspaceContext";
import dayjs from "dayjs";
import utc from "dayjs/plugin/utc";
import timezone from "dayjs/plugin/timezone";
import relativeTime from "dayjs/plugin/relativeTime";

dayjs.extend(utc);
dayjs.extend(timezone);
dayjs.extend(relativeTime);

const { Title, Text } = Typography;

const CRYPTO_REFRESH_MS = 60_000;

const CASA_COLORS: Record<string, string> = {
    blue: "#1890ff",
    oficial: "#52c41a",
    bolsa: "#faad14",
    contadoconliqui: "#eb2f96",
    tarjeta: "#722ed1",
    cripto: "#13c2c2",
    mayorista: "#fa8c16",
};

function formatARS(value: number): string {
    return value.toLocaleString("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 });
}

function formatUSD(value: number): string {
    if (value >= 1) {
        return value.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 });
    }
    return value.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 4 });
}

interface DashboardProps {
    onOpenProject: (project: Project) => void;
}

export function Dashboard({ onOpenProject }: DashboardProps) {
    const { activeWorkspaceId } = useWorkspace();

    // Weather State
    const [location, setLocation] = useState("Buenos Aires");
    const [weatherLoading, setWeatherLoading] = useState(false);
    const [weather, setWeather] = useState<WeatherResponse | null>(null);
    const [weatherError, setWeatherError] = useState<string | null>(null);
    const [currentTime, setCurrentTime] = useState(dayjs());
    const [selectedTimezone, setSelectedTimezone] = useState(dayjs.tz.guess());

    // Projects State
    const [projects, setProjects] = useState<Project[]>([]);
    const [projectsLoading, setProjectsLoading] = useState(false);

    // Crypto State
    const [crypto, setCrypto] = useState<CryptoResponse | null>(null);
    const [cryptoLoading, setCryptoLoading] = useState(false);
    const [cryptoError, setCryptoError] = useState<string | null>(null);
    const cryptoIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

    // News State
    const [news, setNews] = useState<NewsResponse | null>(null);
    const [newsLoading, setNewsLoading] = useState(false);
    const [newsError, setNewsError] = useState<string | null>(null);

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
        setWeatherLoading(true);
        setWeatherError(null);
        try {
            const data = await fetchWeather(loc);
            setWeather(data);
        } catch (err) {
            setWeatherError(err instanceof Error ? err.message : "Error fetching weather");
            setWeather(null);
        } finally {
            setWeatherLoading(false);
        }
    };

    const loadProjects = async () => {
        setProjectsLoading(true);
        try {
            const data = await fetchProjects(activeWorkspaceId);
            data.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
            setProjects(data.slice(0, 5));
        } catch (err) {
            console.error(err);
        } finally {
            setProjectsLoading(false);
        }
    };

    const loadCrypto = async () => {
        setCryptoLoading(true);
        setCryptoError(null);
        try {
            const data = await fetchCrypto();
            setCrypto(data);
        } catch (err) {
            setCryptoError(err instanceof Error ? err.message : "Error fetching crypto");
        } finally {
            setCryptoLoading(false);
        }
    };

    const loadNews = async () => {
        setNewsLoading(true);
        setNewsError(null);
        try {
            const data = await fetchNews();
            setNews(data);
        } catch (err) {
            setNewsError(err instanceof Error ? err.message : "Error fetching news");
        } finally {
            setNewsLoading(false);
        }
    };

    // Load on mount + reload projects when workspace changes
    useEffect(() => {
        loadWeather(location);
        loadProjects();
        loadCrypto();
        loadNews();

        cryptoIntervalRef.current = setInterval(loadCrypto, CRYPTO_REFRESH_MS);
        return () => {
            if (cryptoIntervalRef.current) clearInterval(cryptoIntervalRef.current);
        };
    }, [activeWorkspaceId]);

    const handleSearchWeather = () => {
        loadWeather(location);
    };

    const handleWeatherKeyPress = (e: React.KeyboardEvent) => {
        if (e.key === "Enter") {
            handleSearchWeather();
        }
    };

    return (
        <>
            <div style={{ padding: "16px 24px", borderBottom: "1px solid #303030" }}>
                <Title level={4} style={{ margin: 0 }}>
                    Dashboard
                </Title>
            </div>

            <div style={{ padding: "24px", overflowY: "auto", height: "calc(100% - 73px)" }}>
                {/* Row 1: Time + Weather */}
                <Row gutter={[16, 16]}>
                    <Col xs={24} lg={14}>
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
                    </Col>

                    <Col xs={24} lg={10}>
                        <Card
                            title={<Space><CloudOutlined /> <Text strong>Clima</Text></Space>}
                            bordered={false}
                            style={{ background: "#1c1c1c", height: '100%' }}
                            extra={
                                <Space>
                                    <Input
                                        size="small"
                                        placeholder="Ciudad"
                                        value={location}
                                        onChange={(e) => setLocation(e.target.value)}
                                        onKeyPress={handleWeatherKeyPress}
                                        style={{ width: 120 }}
                                    />
                                    <Button type="text" icon={<ReloadOutlined />} onClick={handleSearchWeather} loading={weatherLoading} />
                                </Space>
                            }
                        >
                            {weatherError && (
                                <Alert message={weatherError} type="error" showIcon closable onClose={() => setWeatherError(null)} style={{ marginBottom: 16 }} />
                            )}
                            {weather ? (
                                <Space direction="vertical" size="middle" style={{ width: "100%" }}>
                                    {weather.maxThreatLevel !== "NONE" && (
                                        <Alert message={`Amenaza nivel ${weather.maxThreatLevel}`} type="warning" showIcon icon={<ThunderboltOutlined />} />
                                    )}
                                    <div style={{ textAlign: "center" }}>
                                        <Title level={1} style={{ margin: 0 }}>{weather.average.temperature}°C</Title>
                                        <Text type="secondary">Sensación: {weather.average.feelsLike}°C</Text>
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
                                        <Text strong>Fuentes:</Text>
                                        <div style={{ marginTop: 4 }}>
                                            {weather.sources.map(s => (
                                                <Tag key={s.provider} color="default">{s.provider}: {s.temperature}°</Tag>
                                            ))}
                                        </div>
                                    </div>
                                </Space>
                            ) : (
                                !weatherLoading && <Empty description="Busca una ciudad" image={Empty.PRESENTED_IMAGE_SIMPLE} />
                            )}
                        </Card>
                    </Col>
                </Row>

                {/* Row 2: Dólar + Crypto */}
                <Row gutter={[16, 16]} style={{ marginTop: 16 }}>
                    <Col span={24}>
                        <Card
                            title={
                                <Space>
                                    <DollarOutlined style={{ color: "#52c41a" }} />
                                    <Text strong>Cotizaciones Dólar</Text>
                                </Space>
                            }
                            bordered={false}
                            style={{ background: "#1c1c1c" }}
                            extra={
                                <Space>
                                    {crypto && <Text type="secondary" style={{ fontSize: 11 }}>{new Date(crypto.fetchedAt).toLocaleTimeString("es-AR")}</Text>}
                                    <Button type="text" size="small" icon={<ReloadOutlined />} onClick={loadCrypto} loading={cryptoLoading} />
                                </Space>
                            }
                        >
                            {cryptoError && (
                                <Alert message={cryptoError} type="error" showIcon closable onClose={() => setCryptoError(null)} style={{ marginBottom: 12 }} />
                            )}
                            {cryptoLoading && !crypto && (
                                <div style={{ textAlign: "center", padding: 20 }}><Spin /></div>
                            )}
                            {crypto && crypto.dolares.length > 0 && (
                                <Row gutter={[12, 12]}>
                                    {crypto.dolares.map((d) => (
                                        <Col xs={12} sm={8} md={6} lg={4} xl={3} key={d.casa}>
                                            <Card bordered={false} size="small" style={{ background: "#252525" }}>
                                                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 4 }}>
                                                    <Text strong style={{ fontSize: 12 }}>{d.nombre}</Text>
                                                    <Tag color={CASA_COLORS[d.casa] || "default"} style={{ margin: 0, fontSize: 10 }}>{d.casa}</Tag>
                                                </div>
                                                <Row>
                                                    <Col span={12}>
                                                        <Text type="secondary" style={{ fontSize: 10 }}>Compra</Text>
                                                        <div><Text style={{ fontSize: 14, fontWeight: 600 }}>{formatARS(d.compra)}</Text></div>
                                                    </Col>
                                                    <Col span={12}>
                                                        <Text type="secondary" style={{ fontSize: 10 }}>Venta</Text>
                                                        <div><Text style={{ fontSize: 14, fontWeight: 600 }}>{formatARS(d.venta)}</Text></div>
                                                    </Col>
                                                </Row>
                                            </Card>
                                        </Col>
                                    ))}
                                </Row>
                            )}
                            {crypto && crypto.dolares.length === 0 && !cryptoLoading && (
                                <Empty description="Sin datos de dólar" image={Empty.PRESENTED_IMAGE_SIMPLE} />
                            )}
                        </Card>
                    </Col>
                </Row>

                <Row gutter={[16, 16]} style={{ marginTop: 16 }}>
                    <Col span={24}>
                        <Card
                            title={
                                <Space>
                                    <span style={{ fontSize: 16 }}>&#8383;</span>
                                    <Text strong>Criptomonedas</Text>
                                </Space>
                            }
                            bordered={false}
                            style={{ background: "#1c1c1c" }}
                        >
                            {crypto && crypto.cryptos.length > 0 ? (
                                <Row gutter={[12, 12]}>
                                    {crypto.cryptos.map((c) => {
                                        const isPositive = c.usd24hChange >= 0;
                                        return (
                                            <Col xs={24} sm={12} md={8} lg={6} xl={4} key={c.id}>
                                                <Card bordered={false} size="small" style={{ background: "#252525" }}>
                                                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 4 }}>
                                                        <Text strong style={{ textTransform: "capitalize", fontSize: 12 }}>
                                                            {c.id.replace(/-/g, " ")}
                                                        </Text>
                                                        <Tag
                                                            color={isPositive ? "success" : "error"}
                                                            icon={isPositive ? <ArrowUpOutlined /> : <ArrowDownOutlined />}
                                                            style={{ margin: 0, fontSize: 10 }}
                                                        >
                                                            {isPositive ? "+" : ""}{c.usd24hChange.toFixed(2)}%
                                                        </Tag>
                                                    </div>
                                                    <Row>
                                                        <Col span={12}>
                                                            <Text type="secondary" style={{ fontSize: 10 }}>USD</Text>
                                                            <div><Text style={{ fontSize: 14, fontWeight: 600 }}>{formatUSD(c.usd)}</Text></div>
                                                        </Col>
                                                        <Col span={12}>
                                                            <Text type="secondary" style={{ fontSize: 10 }}>ARS</Text>
                                                            <div><Text style={{ fontSize: 14, fontWeight: 600 }}>{formatARS(c.ars)}</Text></div>
                                                        </Col>
                                                    </Row>
                                                </Card>
                                            </Col>
                                        );
                                    })}
                                </Row>
                            ) : (
                                !cryptoLoading && <Empty description="Sin datos de cripto" image={Empty.PRESENTED_IMAGE_SIMPLE} />
                            )}
                        </Card>
                    </Col>
                </Row>

                {/* Row 3: News + Projects */}
                <Row gutter={[16, 16]} style={{ marginTop: 16 }}>
                    <Col xs={24} lg={14}>
                        <Card
                            title={<Space><ReadOutlined style={{ color: "#1890ff" }} /> <Text strong>Noticias Financieras</Text></Space>}
                            bordered={false}
                            style={{ background: "#1c1c1c" }}
                            extra={
                                <Button type="text" size="small" icon={<ReloadOutlined />} onClick={loadNews} loading={newsLoading} />
                            }
                        >
                            {newsError && (
                                <Alert message={newsError} type="error" showIcon closable onClose={() => setNewsError(null)} style={{ marginBottom: 12 }} />
                            )}
                            {newsLoading && !news && (
                                <div style={{ textAlign: "center", padding: 20 }}><Spin /></div>
                            )}
                            {news && news.items.length > 0 ? (
                                <List
                                    itemLayout="horizontal"
                                    dataSource={news.items}
                                    renderItem={(item) => (
                                        <List.Item style={{ borderBottom: "1px solid #303030", padding: "8px 0" }}>
                                            <List.Item.Meta
                                                title={
                                                    <a
                                                        href={item.link}
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                        style={{ color: "#d9d9d9", fontSize: 13 }}
                                                    >
                                                        {item.title} <LinkOutlined style={{ fontSize: 10, opacity: 0.5 }} />
                                                    </a>
                                                }
                                                description={
                                                    <Space size={8}>
                                                        <Tag color="blue" style={{ fontSize: 10, margin: 0 }}>{item.source}</Tag>
                                                        {item.pubDate && (
                                                            <Text type="secondary" style={{ fontSize: 11 }}>
                                                                {dayjs(item.pubDate).fromNow()}
                                                            </Text>
                                                        )}
                                                    </Space>
                                                }
                                            />
                                        </List.Item>
                                    )}
                                />
                            ) : (
                                !newsLoading && <Empty description="Sin noticias disponibles" image={Empty.PRESENTED_IMAGE_SIMPLE} />
                            )}
                        </Card>
                    </Col>

                    <Col xs={24} lg={10}>
                        <Card
                            title={<Space><ProjectOutlined /> <Text strong>Proyectos Recientes</Text></Space>}
                            bordered={false}
                            style={{ background: "#1c1c1c" }}
                        >
                            {projectsLoading ? (
                                <div style={{ textAlign: "center", padding: "20px" }}><Spin /></div>
                            ) : projects.length === 0 ? (
                                <Empty description="No hay proyectos recientes" image={Empty.PRESENTED_IMAGE_SIMPLE} />
                            ) : (
                                <List
                                    itemLayout="horizontal"
                                    dataSource={projects}
                                    renderItem={item => (
                                        <List.Item
                                            actions={[<Button type="link" onClick={() => onOpenProject(item)}>Abrir</Button>]}
                                            style={{ borderBottom: '1px solid #303030' }}
                                        >
                                            <List.Item.Meta
                                                avatar={<FolderOpenOutlined style={{ fontSize: 20, color: '#1890ff' }} />}
                                                title={<Text style={{ color: '#fff' }}>{item.name}</Text>}
                                                description={<Text type="secondary" style={{ fontSize: 12 }}>{dayjs(item.updatedAt).fromNow()}</Text>}
                                            />
                                        </List.Item>
                                    )}
                                />
                            )}
                        </Card>
                    </Col>
                </Row>
            </div>
        </>
    );
}
