import { Inject, Injectable } from "@nestjs/common";
import * as os from "node:os";
import * as fs from "node:fs";
import type Database from "better-sqlite3";
import {
  fetchWeatherFromEnvironment,
  formatWeatherForLLM,
  type MultiSourceWeatherData,
} from "../../integrations/weather";
import { fetchCryptoDashboard } from "../../integrations/crypto.js";
import { fetchNews, type NewsCategory } from "../../integrations/news.js";
import { fetchAlerts } from "../../integrations/alerts.js";
import { ThreatLevel } from "../../sanitizer/sanitizer.js";
import type { WeatherRequestDto, WeatherResponseDto } from "./dashboard.dto.js";
import type { CryptoRequestDto, CryptoResponseDto } from "./crypto.dto.js";
import type { NewsResponseDto } from "./news.dto.js";
import { AegisError, AegisErrorCode, MissingApiKeyError } from "../../core/errors.js";

export interface SystemStatusResponse {
  cpu: { usage: number; count: number };
  memory: { total: number; used: number; free: number };
  disk: { total: number; used: number; free: number };
  uptime: number;
  platform: string;
}

export interface AlertsResponse {
  items: Array<{
    title: string;
    severity: string;
    zone: string;
    pubDate: string;
    link: string;
  }>;
  fetchedAt: string;
}

@Injectable()
export class DashboardService {
  constructor(@Inject("DATABASE") private readonly db: Database.Database) {}

  private threatLevelToString(level: ThreatLevel): string {
    switch (level) {
      case ThreatLevel.NONE:
        return "NONE";
      case ThreatLevel.LOW:
        return "LOW";
      case ThreatLevel.MEDIUM:
        return "MEDIUM";
      case ThreatLevel.HIGH:
        return "HIGH";
      default:
        return "UNKNOWN";
    }
  }

  async getWeather(request: WeatherRequestDto): Promise<WeatherResponseDto> {
    // Validation
    if (!request.location || request.location.trim().length === 0) {
      throw new AegisError(
        AegisErrorCode.LLM_REQUEST_FAILED,
        "Location is required",
        400,
        { field: "location", provided: request.location }
      );
    }

    // Fetch weather from all configured sources
    const weatherData = await fetchWeatherFromEnvironment(request.location);

    if (!weatherData) {
      throw new MissingApiKeyError(
        "OPENWEATHER_API_KEY or WEATHERAPI_KEY",
        "export OPENWEATHER_API_KEY=your-key or export WEATHERAPI_KEY=your-key"
      );
    }

    // Transform to DTO format
    const response: WeatherResponseDto = {
      location: weatherData.sources[0].data.location,
      sources: weatherData.sources.map((source) => ({
        provider: source.data.provider,
        temperature: source.data.temperature,
        feelsLike: source.data.feelsLike,
        description: source.data.description,
        humidity: source.data.humidity,
        windSpeed: source.data.windSpeed,
        threatLevel: this.threatLevelToString(source.threatLevel),
      })),
      average: weatherData.average,
      maxThreatLevel: this.threatLevelToString(weatherData.maxThreatLevel),
      formattedForLLM: formatWeatherForLLM(weatherData),
    };

    return response;
  }

  async getCrypto(request: CryptoRequestDto): Promise<CryptoResponseDto> {
    const data = await fetchCryptoDashboard(request.ids);

    return {
      dolares: data.dolares,
      cryptos: data.cryptos,
      fetchedAt: data.fetchedAt,
    };
  }

  async getNews(category?: string): Promise<NewsResponseDto> {
    const validCategories: NewsCategory[] = ["finance", "tech", "argentina"];
    const cat = category && validCategories.includes(category as NewsCategory)
      ? (category as NewsCategory)
      : undefined;
    return fetchNews(cat);
  }

  async getSystemStatus(): Promise<SystemStatusResponse> {
    const cpus = os.cpus();
    const totalMem = os.totalmem();
    const freeMem = os.freemem();

    // CPU usage: average across all cores
    let totalIdle = 0;
    let totalTick = 0;
    for (const cpu of cpus) {
      for (const type of Object.keys(cpu.times) as (keyof typeof cpu.times)[]) {
        totalTick += cpu.times[type];
      }
      totalIdle += cpu.times.idle;
    }
    const cpuUsage = totalTick > 0 ? ((1 - totalIdle / totalTick) * 100) : 0;

    // Disk usage
    let diskTotal = 0;
    let diskUsed = 0;
    let diskFree = 0;
    try {
      const stat = fs.statfsSync("/");
      diskTotal = stat.bsize * stat.blocks;
      diskFree = stat.bsize * stat.bfree;
      diskUsed = diskTotal - diskFree;
    } catch {
      // statfsSync not available on all platforms
    }

    return {
      cpu: { usage: Math.round(cpuUsage * 10) / 10, count: cpus.length },
      memory: { total: totalMem, used: totalMem - freeMem, free: freeMem },
      disk: { total: diskTotal, used: diskUsed, free: diskFree },
      uptime: Math.round(os.uptime()),
      platform: `${os.type()} ${os.release()}`,
    };
  }

  async getAlerts(): Promise<AlertsResponse> {
    return fetchAlerts();
  }

  getDashboardConfig(): { config: string; updatedAt: string } | null {
    const row = this.db
      .prepare("SELECT config, updated_at FROM dashboard_configs WHERE id = 'default'")
      .get() as { config: string; updated_at: string } | undefined;

    if (!row) return null;
    return { config: row.config, updatedAt: row.updated_at };
  }

  saveDashboardConfig(configJson: string): void {
    this.db
      .prepare(
        `INSERT INTO dashboard_configs (id, config, updated_at)
         VALUES ('default', ?, datetime('now'))
         ON CONFLICT(id) DO UPDATE SET config = excluded.config, updated_at = datetime('now')`
      )
      .run(configJson);
  }
}
