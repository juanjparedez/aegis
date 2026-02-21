import type { RequestLog, ResponseLog, AuditEntry } from "./auditor.js";

export interface AuditFilter {
  type?: "request" | "response";
  targetLLM?: string;
}

export interface ThreatSummary {
  totalRequests: number;
  totalResponses: number;
  blocked: number;
  warnings: number;
  threatCategories: string[];
}

export interface IAuditor {
  logRequest(log: RequestLog): void;
  logResponse(log: ResponseLog): void;
  getEntries(filter?: AuditFilter): AuditEntry[];
  getThreatSummary(): ThreatSummary;
  clear(): void;
}
