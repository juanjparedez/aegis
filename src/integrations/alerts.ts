import { sanitize } from "../sanitizer/sanitizer.js";

export interface AlertItem {
  title: string;
  severity: string;
  zone: string;
  pubDate: string;
  link: string;
}

export interface AlertsDashboardData {
  items: AlertItem[];
  fetchedAt: string;
}

const SMN_ALERTS_URL = "https://ws.smn.gob.ar/alerts/type/AL";
const FETCH_TIMEOUT_MS = 8000;
const MAX_TITLE_LENGTH = 300;

function sanitizeString(value: string): string {
  const truncated = value.length > MAX_TITLE_LENGTH
    ? value.slice(0, MAX_TITLE_LENGTH) + "..."
    : value;
  return sanitize(truncated).sanitized;
}

function extractSeverity(title: string): string {
  const lower = title.toLowerCase();
  if (lower.includes("rojo") || lower.includes("extremo")) return "rojo";
  if (lower.includes("naranja") || lower.includes("severo")) return "naranja";
  if (lower.includes("amarillo") || lower.includes("moderado")) return "amarillo";
  return "verde";
}

/**
 * Fetch weather alerts from SMN (Servicio Meteorologico Nacional Argentina)
 * Falls back to empty list on error
 */
export async function fetchAlerts(): Promise<AlertsDashboardData> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    const response = await fetch(SMN_ALERTS_URL, {
      signal: controller.signal,
      headers: { Accept: "application/json" },
    });

    if (!response.ok) {
      return { items: [], fetchedAt: new Date().toISOString() };
    }

    const data = await response.json();

    // SMN API returns array of alert objects
    const items: AlertItem[] = [];
    const entries = Array.isArray(data) ? data : [];

    for (const entry of entries.slice(0, 10)) {
      const title = typeof entry.title === "string" ? sanitizeString(entry.title) : "";
      const zone = typeof entry.zones === "string"
        ? sanitizeString(entry.zones)
        : typeof entry.zone === "string"
          ? sanitizeString(entry.zone)
          : "";
      const date = typeof entry.date === "string" ? entry.date : "";
      const link = typeof entry.link === "string" ? entry.link : "";
      const severity = typeof entry.status === "string"
        ? entry.status.toLowerCase()
        : extractSeverity(title);

      if (title) {
        items.push({ title, severity, zone, pubDate: date, link });
      }
    }

    return {
      items,
      fetchedAt: new Date().toISOString(),
    };
  } catch {
    return { items: [], fetchedAt: new Date().toISOString() };
  } finally {
    clearTimeout(timeout);
  }
}
