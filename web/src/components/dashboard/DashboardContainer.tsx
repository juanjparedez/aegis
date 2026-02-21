import { useState, useEffect, useRef, useCallback } from "react";
import { Typography, Button, Space, Tooltip } from "antd";
import { EditOutlined, CheckOutlined, CloseOutlined, UndoOutlined, PlusOutlined } from "@ant-design/icons";
import { Responsive, WidthProvider } from "react-grid-layout/legacy";
import type { ResponsiveLayouts } from "react-grid-layout";
import { DashboardCard } from "./DashboardCard";
import { AddWidgetModal } from "./AddWidgetModal";
import { useDashboardConfig } from "./useDashboardConfig";
import { getWidgetMeta } from "./widgetRegistry";
import { ClockWidget } from "./widgets/ClockWidget";
import { WeatherWidget } from "./widgets/WeatherWidget";
import { DolarWidget } from "./widgets/DolarWidget";
import { CryptoWidget } from "./widgets/CryptoWidget";
import { NewsWidget } from "./widgets/NewsWidget";
import { ProjectsWidget } from "./widgets/ProjectsWidget";
import { ConverterWidget } from "./widgets/ConverterWidget";
import { QuickActionsWidget } from "./widgets/QuickActionsWidget";
import { SystemMonitorWidget } from "./widgets/SystemMonitorWidget";
import { AlertsWidget } from "./widgets/AlertsWidget";
import { fetchCrypto, type CryptoResponse, type Project } from "../../services/api";
import type { ActiveTab } from "../../types";
import "./dashboard.css";

const { Title, Text } = Typography;

const ResponsiveGridLayout = WidthProvider(Responsive);

const CRYPTO_REFRESH_MS = 60_000;

interface DashboardContainerProps {
  onOpenProject: (project: Project) => void;
  onNavigate?: (tab: ActiveTab) => void;
}

export function DashboardContainer({ onOpenProject, onNavigate }: DashboardContainerProps) {
  const {
    config,
    editMode,
    enterEditMode,
    exitEditMode,
    cancelEdit,
    resetToDefault,
    updateLayouts,
    addWidget,
    removeWidget,
  } = useDashboardConfig();

  const [addModalOpen, setAddModalOpen] = useState(false);

  // Shared crypto/dolar state (used by DolarWidget, CryptoWidget, ConverterWidget)
  const [crypto, setCrypto] = useState<CryptoResponse | null>(null);
  const [cryptoLoading, setCryptoLoading] = useState(false);
  const [cryptoError, setCryptoError] = useState<string | null>(null);
  const cryptoIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const loadCrypto = useCallback(async () => {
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
  }, []);

  useEffect(() => {
    loadCrypto();
    cryptoIntervalRef.current = setInterval(loadCrypto, CRYPTO_REFRESH_MS);
    return () => {
      if (cryptoIntervalRef.current) clearInterval(cryptoIntervalRef.current);
    };
  }, [loadCrypto]);

  const handleLayoutChange = useCallback((_layout: any, allLayouts: ResponsiveLayouts) => {
    if (editMode) {
      updateLayouts(allLayouts);
    }
  }, [editMode, updateLayouts]);

  const visibleWidgets = config.widgets.filter((w) => w.visible);

  const renderWidget = (type: string) => {
    switch (type) {
      case "clock":
        return <ClockWidget />;
      case "weather":
        return <WeatherWidget />;
      case "dolar":
        return (
          <DolarWidget
            crypto={crypto}
            loading={cryptoLoading}
            error={cryptoError}
            onClearError={() => setCryptoError(null)}
          />
        );
      case "crypto":
        return <CryptoWidget crypto={crypto} loading={cryptoLoading} />;
      case "news":
        return <NewsWidget />;
      case "projects":
        return <ProjectsWidget onOpenProject={onOpenProject} />;
      case "converter":
        return <ConverterWidget crypto={crypto} loading={cryptoLoading} />;
      case "quickActions":
        return <QuickActionsWidget onNavigate={onNavigate || (() => {})} />;
      case "systemMonitor":
        return <SystemMonitorWidget />;
      case "alerts":
        return <AlertsWidget />;
      default:
        return <Text type="secondary">Widget desconocido: {type}</Text>;
    }
  };

  const getRefreshHandler = (type: string) => {
    if (type === "dolar" || type === "crypto" || type === "converter") return loadCrypto;
    return undefined;
  };

  const getLiveInterval = (type: string) => {
    if (type === "dolar" || type === "crypto" || type === "converter") return CRYPTO_REFRESH_MS;
    if (type === "systemMonitor") return 30_000;
    return undefined;
  };

  return (
    <>
      {/* Header */}
      <div style={{ padding: "16px 24px", borderBottom: "1px solid #303030", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <Title level={4} style={{ margin: 0 }}>
          Dashboard
        </Title>
        <Space>
          {editMode ? (
            <>
              <Tooltip title="Agregar widget">
                <Button size="small" icon={<PlusOutlined />} onClick={() => setAddModalOpen(true)}>
                  Agregar
                </Button>
              </Tooltip>
              <Tooltip title="Guardar layout">
                <Button type="primary" size="small" icon={<CheckOutlined />} onClick={exitEditMode}>
                  Guardar
                </Button>
              </Tooltip>
              <Tooltip title="Cancelar cambios">
                <Button size="small" icon={<CloseOutlined />} onClick={cancelEdit}>
                  Cancelar
                </Button>
              </Tooltip>
              <Tooltip title="Restaurar default">
                <Button size="small" icon={<UndoOutlined />} onClick={resetToDefault}>
                  Reset
                </Button>
              </Tooltip>
            </>
          ) : (
            <Tooltip title="Editar layout">
              <Button type="text" size="small" icon={<EditOutlined />} onClick={enterEditMode}>
                Editar
              </Button>
            </Tooltip>
          )}
          {crypto && (
            <Text type="secondary" style={{ fontSize: 11 }}>
              Actualizado: {new Date(crypto.fetchedAt).toLocaleTimeString("es-AR")}
            </Text>
          )}
        </Space>
      </div>

      {/* Grid */}
      <div style={{ padding: "16px 24px", overflowY: "auto", height: "calc(100% - 73px)" }}>
        <ResponsiveGridLayout
          layouts={config.layouts}
          breakpoints={{ lg: 1200, md: 996, sm: 768, xs: 480, xxs: 0 }}
          cols={{ lg: 12, md: 10, sm: 6, xs: 4, xxs: 2 }}
          rowHeight={60}
          margin={[16, 16]}
          isDraggable={editMode}
          isResizable={editMode}
          draggableHandle=".drag-handle"
          onLayoutChange={handleLayoutChange}
          compactType="vertical"
          useCSSTransforms
        >
          {visibleWidgets.map((widget) => {
            const meta = getWidgetMeta(widget.type);
            if (!meta) return null;

            return (
              <div key={widget.id}>
                <DashboardCard
                  title={meta.label}
                  icon={meta.icon}
                  level={widget.level}
                  editMode={editMode}
                  onRemove={() => removeWidget(widget.id)}
                  onRefresh={getRefreshHandler(widget.type)}
                  refreshing={
                    (widget.type === "dolar" || widget.type === "crypto" || widget.type === "converter") ? cryptoLoading : undefined
                  }
                  liveInterval={getLiveInterval(widget.type)}
                >
                  {renderWidget(widget.type)}
                </DashboardCard>
              </div>
            );
          })}
        </ResponsiveGridLayout>
      </div>

      {/* Add Widget Modal */}
      <AddWidgetModal
        open={addModalOpen}
        onClose={() => setAddModalOpen(false)}
        currentWidgets={config.widgets}
        onAdd={(widget, layout) => {
          addWidget(widget, layout);
          setAddModalOpen(false);
        }}
      />
    </>
  );
}
