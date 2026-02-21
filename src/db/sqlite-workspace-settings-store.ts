import type { AegisDatabase } from "./database.js";
import type { IWorkspaceSettingsStore, WorkspaceSettings, UpdateWorkspaceSettingsInput } from "./workspace-settings-store.interface.js";

export class SqliteWorkspaceSettingsStore implements IWorkspaceSettingsStore {
  private db;

  constructor(database: AegisDatabase) {
    this.db = database.getDb();
  }

  get(workspaceId: string): WorkspaceSettings {
    const row = this.db.prepare("SELECT * FROM workspace_settings WHERE workspace_id = ?").get(workspaceId) as any;
    if (row) return this.rowToSettings(row);
    // Return defaults if no row exists
    return {
      workspaceId,
      defaultLlm: "claude",
      defaultSensitivity: "work",
      terminalShell: null,
      updatedAt: new Date().toISOString(),
    };
  }

  upsert(workspaceId: string, input: UpdateWorkspaceSettingsInput): WorkspaceSettings {
    const existing = this.db.prepare("SELECT * FROM workspace_settings WHERE workspace_id = ?").get(workspaceId) as any;

    if (existing) {
      const sets: string[] = [];
      const vals: any[] = [];

      if (input.defaultLlm !== undefined) { sets.push("default_llm = ?"); vals.push(input.defaultLlm); }
      if (input.defaultSensitivity !== undefined) { sets.push("default_sensitivity = ?"); vals.push(input.defaultSensitivity); }
      if (input.terminalShell !== undefined) { sets.push("terminal_shell = ?"); vals.push(input.terminalShell); }

      if (sets.length > 0) {
        sets.push("updated_at = datetime('now')");
        vals.push(workspaceId);
        this.db.prepare(`UPDATE workspace_settings SET ${sets.join(", ")} WHERE workspace_id = ?`).run(...vals);
      }
    } else {
      this.db.prepare(
        `INSERT INTO workspace_settings (workspace_id, default_llm, default_sensitivity, terminal_shell)
         VALUES (?, ?, ?, ?)`
      ).run(
        workspaceId,
        input.defaultLlm ?? "claude",
        input.defaultSensitivity ?? "work",
        input.terminalShell ?? null,
      );
    }

    return this.get(workspaceId);
  }

  private rowToSettings(row: any): WorkspaceSettings {
    return {
      workspaceId: row.workspace_id,
      defaultLlm: row.default_llm,
      defaultSensitivity: row.default_sensitivity,
      terminalShell: row.terminal_shell,
      updatedAt: row.updated_at,
    };
  }
}
