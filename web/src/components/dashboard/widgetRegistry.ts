import type { ReactNode } from "react";
import type { CardLevel } from "./DashboardCard";

export interface WidgetMeta {
  type: string;
  label: string;
  icon: ReactNode;
  defaultLevel: CardLevel;
  defaultSize: { w: number; h: number };
  minSize: { w: number; h: number };
  maxSize?: { w: number; h: number };
}

// Re-export metas from each widget for the registry
import { clockWidgetMeta } from "./widgets/ClockWidget";
import { weatherWidgetMeta } from "./widgets/WeatherWidget";
import { dolarWidgetMeta } from "./widgets/DolarWidget";
import { cryptoWidgetMeta } from "./widgets/CryptoWidget";
import { newsWidgetMeta } from "./widgets/NewsWidget";
import { projectsWidgetMeta } from "./widgets/ProjectsWidget";
import { converterWidgetMeta } from "./widgets/ConverterWidget";
import { quickActionsWidgetMeta } from "./widgets/QuickActionsWidget";
import { systemMonitorWidgetMeta } from "./widgets/SystemMonitorWidget";
import { alertsWidgetMeta } from "./widgets/AlertsWidget";

export const WIDGET_REGISTRY: WidgetMeta[] = [
  newsWidgetMeta,
  weatherWidgetMeta,
  clockWidgetMeta,
  dolarWidgetMeta,
  cryptoWidgetMeta,
  projectsWidgetMeta,
  converterWidgetMeta,
  quickActionsWidgetMeta,
  systemMonitorWidgetMeta,
  alertsWidgetMeta,
];

export function getWidgetMeta(type: string): WidgetMeta | undefined {
  return WIDGET_REGISTRY.find((w) => w.type === type);
}
