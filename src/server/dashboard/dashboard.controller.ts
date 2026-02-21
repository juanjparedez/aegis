import { Controller, Get, Put, Query, Body, HttpException, Inject } from "@nestjs/common";
import { DashboardService, type SystemStatusResponse, type AlertsResponse } from "./dashboard.service.js";
import type { WeatherRequestDto, WeatherResponseDto } from "./dashboard.dto.js";
import type { CryptoRequestDto, CryptoResponseDto } from "./crypto.dto.js";
import type { NewsRequestDto, NewsResponseDto } from "./news.dto.js";
import { AegisError } from "../../core/errors.js";

@Controller("api/dashboard")
export class DashboardController {
  constructor(@Inject(DashboardService) private readonly dashboardService: DashboardService) {}

  @Get("weather")
  async getWeather(@Query() query: WeatherRequestDto): Promise<WeatherResponseDto> {
    try {
      // Default location si no se especifica
      const request: WeatherRequestDto = {
        location: query.location || "Buenos Aires",
        sources: query.sources,
      };

      return await this.dashboardService.getWeather(request);
    } catch (err) {
      if (err instanceof AegisError) {
        throw new HttpException(
          {
            error: err.message,
            code: err.code,
            details: err.details,
          },
          err.statusCode
        );
      }

      const message = err instanceof Error ? err.message : "Unknown error fetching weather";
      throw new HttpException({ error: message }, 500);
    }
  }

  @Get("crypto")
  async getCrypto(@Query() query: CryptoRequestDto): Promise<CryptoResponseDto> {
    try {
      return await this.dashboardService.getCrypto({
        ids: query.ids,
      });
    } catch (err) {
      if (err instanceof AegisError) {
        throw new HttpException(
          {
            error: err.message,
            code: err.code,
            details: err.details,
          },
          err.statusCode
        );
      }

      const message = err instanceof Error ? err.message : "Unknown error fetching crypto data";
      throw new HttpException({ error: message }, 500);
    }
  }

  @Get("news")
  async getNews(@Query() query: NewsRequestDto): Promise<NewsResponseDto> {
    try {
      return await this.dashboardService.getNews(query.category);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unknown error fetching news";
      throw new HttpException({ error: message }, 500);
    }
  }

  @Get("system-status")
  async getSystemStatus(): Promise<SystemStatusResponse> {
    try {
      return await this.dashboardService.getSystemStatus();
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unknown error fetching system status";
      throw new HttpException({ error: message }, 500);
    }
  }

  @Get("alerts")
  async getAlerts(): Promise<AlertsResponse> {
    try {
      return await this.dashboardService.getAlerts();
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unknown error fetching alerts";
      throw new HttpException({ error: message }, 500);
    }
  }

  @Get("config")
  getDashboardConfig() {
    try {
      const result = this.dashboardService.getDashboardConfig();
      if (!result) {
        return { config: null };
      }
      return { config: JSON.parse(result.config), updatedAt: result.updatedAt };
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unknown error loading config";
      throw new HttpException({ error: message }, 500);
    }
  }

  @Put("config")
  saveDashboardConfig(@Body() body: { config: any }) {
    try {
      if (!body.config) {
        throw new HttpException({ error: "config is required" }, 400);
      }
      this.dashboardService.saveDashboardConfig(JSON.stringify(body.config));
      return { ok: true };
    } catch (err) {
      if (err instanceof HttpException) throw err;
      const message = err instanceof Error ? err.message : "Unknown error saving config";
      throw new HttpException({ error: message }, 500);
    }
  }
}
