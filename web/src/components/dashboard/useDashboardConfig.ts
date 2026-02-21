import { useState, useCallback, useRef, useEffect } from "react";
import type { LayoutItem, ResponsiveLayouts } from "react-grid-layout";
import type { CardLevel } from "./DashboardCard";
import { fetchDashboardConfig, saveDashboardConfig as apiSaveConfig } from "../../services/api";

// --- Types ---

export interface DashboardWidgetConfig {
  id: string;
  type: string;
  level: CardLevel;
  visible: boolean;
  settings: Record<string, unknown>;
}

export interface DashboardConfig {
  version: 1;
  layouts: ResponsiveLayouts;
  widgets: DashboardWidgetConfig[];
  updatedAt: string;
}

// --- Default Config ---

const DEFAULT_WIDGETS: DashboardWidgetConfig[] = [
  { id: "clock", type: "clock", level: "compact", visible: true, settings: {} },
  { id: "weather", type: "weather", level: "standard", visible: true, settings: {} },
  { id: "dolar", type: "dolar", level: "standard", visible: true, settings: {} },
  { id: "crypto", type: "crypto", level: "standard", visible: true, settings: {} },
  { id: "news", type: "news", level: "hero", visible: true, settings: {} },
  { id: "projects", type: "projects", level: "standard", visible: true, settings: {} },
];

const DEFAULT_LAYOUT_LG: LayoutItem[] = [
  { i: "news",     x: 0, y: 0, w: 8, h: 5, minW: 4, minH: 3 },
  { i: "weather",  x: 8, y: 0, w: 4, h: 5, minW: 3, minH: 3 },
  { i: "clock",    x: 0, y: 5, w: 3, h: 2, minW: 2, minH: 2, maxW: 4, maxH: 3 },
  { i: "dolar",    x: 3, y: 5, w: 9, h: 3, minW: 4, minH: 3 },
  { i: "crypto",   x: 0, y: 8, w: 7, h: 4, minW: 4, minH: 3 },
  { i: "projects", x: 7, y: 8, w: 5, h: 4, minW: 3, minH: 3 },
];

const DEFAULT_LAYOUT_MD: LayoutItem[] = [
  { i: "news",     x: 0, y: 0, w: 6, h: 5, minW: 4, minH: 3 },
  { i: "weather",  x: 6, y: 0, w: 4, h: 5, minW: 3, minH: 3 },
  { i: "clock",    x: 0, y: 5, w: 3, h: 2, minW: 2, minH: 2 },
  { i: "dolar",    x: 3, y: 5, w: 7, h: 3, minW: 4, minH: 3 },
  { i: "crypto",   x: 0, y: 8, w: 5, h: 4, minW: 4, minH: 3 },
  { i: "projects", x: 5, y: 8, w: 5, h: 4, minW: 3, minH: 3 },
];

const DEFAULT_LAYOUT_SM: LayoutItem[] = [
  { i: "news",     x: 0, y: 0, w: 6, h: 5, minW: 4, minH: 3 },
  { i: "weather",  x: 0, y: 5, w: 6, h: 4, minW: 3, minH: 3 },
  { i: "clock",    x: 0, y: 9, w: 3, h: 2, minW: 2, minH: 2 },
  { i: "dolar",    x: 0, y: 11, w: 6, h: 3, minW: 4, minH: 3 },
  { i: "crypto",   x: 0, y: 14, w: 6, h: 4, minW: 4, minH: 3 },
  { i: "projects", x: 0, y: 18, w: 6, h: 4, minW: 3, minH: 3 },
];

const DEFAULT_CONFIG: DashboardConfig = {
  version: 1,
  layouts: {
    lg: DEFAULT_LAYOUT_LG,
    md: DEFAULT_LAYOUT_MD,
    sm: DEFAULT_LAYOUT_SM,
  },
  widgets: DEFAULT_WIDGETS,
  updatedAt: new Date().toISOString(),
};

// --- Storage ---

const STORAGE_KEY = "aegis.dashboardConfig.v1";

function loadConfig(): DashboardConfig {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as DashboardConfig;
      if (parsed.version === 1 && parsed.layouts && parsed.widgets) {
        return parsed;
      }
    }
  } catch {
    // corrupt data, use default
  }
  return DEFAULT_CONFIG;
}

function saveConfig(config: DashboardConfig): void {
  config.updatedAt = new Date().toISOString();
  localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
  // Async persist to backend (fire-and-forget)
  apiSaveConfig(config).catch(() => {});
}

// --- Hook ---

export function useDashboardConfig() {
  const [config, setConfig] = useState<DashboardConfig>(() => loadConfig());
  const [editMode, setEditMode] = useState(false);
  const snapshotRef = useRef<DashboardConfig | null>(null);

  // Load from server on mount (server config takes priority if newer)
  useEffect(() => {
    fetchDashboardConfig()
      .then((result) => {
        if (result.config && result.config.version === 1) {
          const serverConfig = result.config as DashboardConfig;
          const localConfig = loadConfig();
          // Use whichever is newer
          if (serverConfig.updatedAt > localConfig.updatedAt) {
            setConfig(serverConfig);
            localStorage.setItem(STORAGE_KEY, JSON.stringify(serverConfig));
          }
        }
      })
      .catch(() => {
        // Server unavailable, use localStorage (already loaded)
      });
  }, []);

  const enterEditMode = useCallback(() => {
    snapshotRef.current = structuredClone(config);
    setEditMode(true);
  }, [config]);

  const exitEditMode = useCallback(() => {
    saveConfig(config);
    setEditMode(false);
    snapshotRef.current = null;
  }, [config]);

  const cancelEdit = useCallback(() => {
    if (snapshotRef.current) {
      setConfig(snapshotRef.current);
    }
    setEditMode(false);
    snapshotRef.current = null;
  }, []);

  const resetToDefault = useCallback(() => {
    setConfig(DEFAULT_CONFIG);
    saveConfig(DEFAULT_CONFIG);
    setEditMode(false);
    snapshotRef.current = null;
  }, []);

  const updateLayouts = useCallback((layouts: ResponsiveLayouts) => {
    setConfig((prev) => {
      const next = { ...prev, layouts };
      if (!editMode) saveConfig(next);
      return next;
    });
  }, [editMode]);

  const addWidget = useCallback((widget: DashboardWidgetConfig, layout: LayoutItem) => {
    setConfig((prev) => {
      // Check if re-enabling an existing hidden widget
      const existing = prev.widgets.find((w) => w.id === widget.id);
      const updatedWidgets = existing
        ? prev.widgets.map((w) => w.id === widget.id ? { ...w, visible: true } : w)
        : [...prev.widgets, widget];

      const next = {
        ...prev,
        widgets: updatedWidgets,
        layouts: {
          ...prev.layouts,
          lg: [...(prev.layouts.lg || []), layout],
          md: [...(prev.layouts.md || []), { ...layout, w: Math.min(layout.w, 10) }],
          sm: [...(prev.layouts.sm || []), { ...layout, x: 0, w: Math.min(layout.w, 6) }],
        },
      };
      return next;
    });
  }, []);

  const removeWidget = useCallback((widgetId: string) => {
    setConfig((prev) => ({
      ...prev,
      widgets: prev.widgets.map((w) =>
        w.id === widgetId ? { ...w, visible: false } : w
      ),
    }));
  }, []);

  return {
    config,
    editMode,
    enterEditMode,
    exitEditMode,
    cancelEdit,
    resetToDefault,
    updateLayouts,
    addWidget,
    removeWidget,
  };
}
