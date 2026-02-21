export interface RequestLog {
  source: "cli" | "api" | "slack" | "task-assist";
  targetLLM: string;
  sensitivity: string;
  inputThreatLevel: number;
  inputThreats: string[];
  inputHash?: string;
  action?: "allowed" | "blocked" | "warned";
}

export interface ResponseLog {
  targetLLM: string;
  responseThreatLevel: number;
  responseThreats: string[];
  action: "allowed" | "blocked" | "redacted";
}

export interface AuditEntry {
  type: "request" | "response";
  timestamp: string;
  source?: string;
  targetLLM: string;
  sensitivity?: string;
  inputThreatLevel?: number;
  inputThreats?: string[];
  inputHash?: string;
  responseThreatLevel?: number;
  responseThreats?: string[];
  action?: string;
}

import type { IAuditor, AuditFilter, ThreatSummary } from "./auditor.interface.js";

interface AuditorOptions {
  maxEntries?: number;
}

export class Auditor implements IAuditor {
  private entries: AuditEntry[] = [];
  private maxEntries: number;

  constructor(options: AuditorOptions = {}) {
    this.maxEntries = options.maxEntries ?? 1000;
  }

  logRequest(log: RequestLog): void {
    this.entries.push({
      type: "request",
      timestamp: new Date().toISOString(),
      source: log.source,
      targetLLM: log.targetLLM,
      sensitivity: log.sensitivity,
      inputThreatLevel: log.inputThreatLevel,
      inputThreats: log.inputThreats,
      inputHash: log.inputHash,
      action: log.action ?? (log.inputThreatLevel >= 3 ? "blocked" : log.inputThreatLevel > 0 ? "warned" : "allowed"),
    });
    this.trim();
  }

  logResponse(log: ResponseLog): void {
    this.entries.push({
      type: "response",
      timestamp: new Date().toISOString(),
      targetLLM: log.targetLLM,
      responseThreatLevel: log.responseThreatLevel,
      responseThreats: log.responseThreats,
      action: log.action,
    });
    this.trim();
  }

  getEntries(filter?: AuditFilter): AuditEntry[] {
    let result = this.entries;
    if (filter?.type) {
      result = result.filter((e) => e.type === filter.type);
    }
    if (filter?.targetLLM) {
      result = result.filter((e) => e.targetLLM === filter.targetLLM);
    }
    return result;
  }

  getThreatSummary(): ThreatSummary {
    const requests = this.entries.filter((e) => e.type === "request");
    const responses = this.entries.filter((e) => e.type === "response");

    const allThreats = new Set<string>();
    for (const entry of this.entries) {
      for (const t of entry.inputThreats ?? []) allThreats.add(t);
      for (const t of entry.responseThreats ?? []) allThreats.add(t);
    }

    return {
      totalRequests: requests.length,
      totalResponses: responses.length,
      blocked: this.entries.filter((e) => e.action === "blocked").length,
      warnings: this.entries.filter((e) => e.action === "warned").length,
      threatCategories: [...allThreats],
    };
  }

  clear(): void {
    this.entries = [];
  }

  private trim(): void {
    if (this.entries.length > this.maxEntries) {
      this.entries = this.entries.slice(this.entries.length - this.maxEntries);
    }
  }
}
