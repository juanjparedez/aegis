import type { RequestLog, ResponseLog, AuditEntry } from "../auditor/auditor.js";
import type { IAuditor, AuditFilter, ThreatSummary } from "../auditor/auditor.interface.js";
import type { AegisDatabase } from "./database.js";

interface SqliteAuditorOptions {
  maxEntries?: number;
}

export class SqliteAuditor implements IAuditor {
  private maxEntries: number;

  constructor(
    private database: AegisDatabase,
    options: SqliteAuditorOptions = {},
  ) {
    this.maxEntries = options.maxEntries ?? 1000;
  }

  logRequest(log: RequestLog): void {
    const action = log.action ?? (log.inputThreatLevel >= 3 ? "blocked" : log.inputThreatLevel > 0 ? "warned" : "allowed");
    this.database.getDb().prepare(`
      INSERT INTO audit_entries (type, timestamp, source, target_llm, sensitivity, input_threat_level, input_threats, input_hash, action)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      "request",
      new Date().toISOString(),
      log.source,
      log.targetLLM,
      log.sensitivity,
      log.inputThreatLevel,
      JSON.stringify(log.inputThreats),
      log.inputHash ?? null,
      action,
    );
    this.trim();
  }

  logResponse(log: ResponseLog): void {
    this.database.getDb().prepare(`
      INSERT INTO audit_entries (type, timestamp, target_llm, response_threat_level, response_threats, action)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(
      "response",
      new Date().toISOString(),
      log.targetLLM,
      log.responseThreatLevel,
      JSON.stringify(log.responseThreats),
      log.action,
    );
    this.trim();
  }

  getEntries(filter?: AuditFilter): AuditEntry[] {
    let sql = "SELECT * FROM audit_entries";
    const conditions: string[] = [];
    const params: unknown[] = [];

    if (filter?.type) {
      conditions.push("type = ?");
      params.push(filter.type);
    }
    if (filter?.targetLLM) {
      conditions.push("target_llm = ?");
      params.push(filter.targetLLM);
    }

    if (conditions.length > 0) {
      sql += " WHERE " + conditions.join(" AND ");
    }
    sql += " ORDER BY id ASC";

    const rows = this.database.getDb().prepare(sql).all(...params) as any[];
    return rows.map((row) => this.rowToEntry(row));
  }

  getThreatSummary(): ThreatSummary {
    const entries = this.getEntries();
    const requests = entries.filter((e) => e.type === "request");
    const responses = entries.filter((e) => e.type === "response");

    const allThreats = new Set<string>();
    for (const entry of entries) {
      for (const t of entry.inputThreats ?? []) allThreats.add(t);
      for (const t of entry.responseThreats ?? []) allThreats.add(t);
    }

    return {
      totalRequests: requests.length,
      totalResponses: responses.length,
      blocked: entries.filter((e) => e.action === "blocked").length,
      warnings: entries.filter((e) => e.action === "warned").length,
      threatCategories: [...allThreats],
    };
  }

  clear(): void {
    this.database.getDb().prepare("DELETE FROM audit_entries").run();
  }

  private trim(): void {
    const countRow = this.database.getDb().prepare("SELECT COUNT(*) as c FROM audit_entries").get() as { c: number };
    if (countRow.c > this.maxEntries) {
      const overflow = countRow.c - this.maxEntries;
      this.database.getDb().prepare(
        "DELETE FROM audit_entries WHERE id IN (SELECT id FROM audit_entries ORDER BY id ASC LIMIT ?)",
      ).run(overflow);
    }
  }

  private rowToEntry(row: any): AuditEntry {
    return {
      type: row.type,
      timestamp: row.timestamp,
      source: row.source ?? undefined,
      targetLLM: row.target_llm,
      sensitivity: row.sensitivity ?? undefined,
      inputThreatLevel: row.input_threat_level ?? undefined,
      inputThreats: row.input_threats ? JSON.parse(row.input_threats) : undefined,
      inputHash: row.input_hash ?? undefined,
      responseThreatLevel: row.response_threat_level ?? undefined,
      responseThreats: row.response_threats ? JSON.parse(row.response_threats) : undefined,
      action: row.action ?? undefined,
    };
  }
}
