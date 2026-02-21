import Database from "better-sqlite3";
import { DatabaseError } from "../core/errors.js";

const MIGRATIONS: { version: number; sql: string }[] = [
  {
    version: 1,
    sql: `
      CREATE TABLE IF NOT EXISTS sessions (
        id TEXT PRIMARY KEY,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE TABLE IF NOT EXISTS messages (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
        role TEXT NOT NULL CHECK(role IN ('user', 'assistant')),
        content TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        seq INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_messages_session ON messages(session_id, seq);

      CREATE TABLE IF NOT EXISTS audit_entries (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        type TEXT NOT NULL CHECK(type IN ('request', 'response')),
        timestamp TEXT NOT NULL,
        source TEXT,
        target_llm TEXT NOT NULL,
        sensitivity TEXT,
        input_threat_level INTEGER,
        input_threats TEXT,
        input_hash TEXT,
        response_threat_level INTEGER,
        response_threats TEXT,
        action TEXT
      );
      CREATE INDEX IF NOT EXISTS idx_audit_timestamp ON audit_entries(timestamp);
      CREATE INDEX IF NOT EXISTS idx_audit_target_llm ON audit_entries(target_llm);
    `,
  },
  {
    version: 2,
    sql: `
      CREATE TABLE IF NOT EXISTS tasks (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        description TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','in_progress','done')),
        priority TEXT NOT NULL DEFAULT 'medium' CHECK(priority IN ('low','medium','high','urgent')),
        category TEXT,
        source TEXT NOT NULL DEFAULT 'manual',
        external_id TEXT,
        external_url TEXT,
        due_date TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
      CREATE INDEX IF NOT EXISTS idx_tasks_status ON tasks(status);
      CREATE INDEX IF NOT EXISTS idx_tasks_priority ON tasks(priority);
    `,
  },
  {
    version: 3,
    sql: `
      CREATE TABLE IF NOT EXISTS projects (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        path TEXT NOT NULL,
        description TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
      CREATE INDEX IF NOT EXISTS idx_projects_name ON projects(name);
    `,
  },
  {
    version: 4,
    sql: `
      ALTER TABLE projects ADD COLUMN stack TEXT;
      ALTER TABLE projects ADD COLUMN category TEXT;
      ALTER TABLE projects ADD COLUMN summary TEXT;
      ALTER TABLE projects ADD COLUMN key_files TEXT;
      ALTER TABLE projects ADD COLUMN detected_languages TEXT;
      ALTER TABLE projects ADD COLUMN dependencies TEXT;
      ALTER TABLE projects ADD COLUMN analyzed_at TEXT;
    `,
  },
  {
    version: 5,
    sql: `
      CREATE TABLE IF NOT EXISTS epics (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        description TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open','in_progress','done','archived')),
        priority TEXT NOT NULL DEFAULT 'medium' CHECK(priority IN ('low','medium','high','urgent')),
        color TEXT NOT NULL DEFAULT '#1890ff',
        label TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
      CREATE INDEX IF NOT EXISTS idx_epics_status ON epics(status);

      CREATE TABLE IF NOT EXISTS epic_projects (
        epic_id TEXT NOT NULL REFERENCES epics(id) ON DELETE CASCADE,
        project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        PRIMARY KEY (epic_id, project_id)
      );

      CREATE TABLE IF NOT EXISTS task_projects (
        task_id TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
        project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        PRIMARY KEY (task_id, project_id)
      );

      ALTER TABLE tasks ADD COLUMN epic_id TEXT REFERENCES epics(id) ON DELETE SET NULL;
      ALTER TABLE tasks ADD COLUMN parent_id TEXT REFERENCES tasks(id) ON DELETE CASCADE;
      ALTER TABLE tasks ADD COLUMN position INTEGER NOT NULL DEFAULT 0;
      ALTER TABLE tasks ADD COLUMN git_branch TEXT;

      CREATE INDEX IF NOT EXISTS idx_tasks_epic ON tasks(epic_id);
      CREATE INDEX IF NOT EXISTS idx_tasks_parent ON tasks(parent_id);
      CREATE INDEX IF NOT EXISTS idx_tasks_position ON tasks(status, position);
    `,
  },
  {
    version: 6,
    sql: `
      CREATE TABLE IF NOT EXISTS dashboard_configs (
        id TEXT PRIMARY KEY DEFAULT 'default',
        config TEXT NOT NULL,
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
    `,
  },
  {
    version: 7,
    sql: `
      CREATE TABLE IF NOT EXISTS workspaces (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL UNIQUE,
        description TEXT,
        icon TEXT,
        color TEXT NOT NULL DEFAULT '#1890ff',
        is_default INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      INSERT INTO workspaces (id, name, description, icon, color, is_default)
      VALUES ('default', 'Personal', 'Workspace por defecto', 'home', '#1890ff', 1);

      ALTER TABLE projects ADD COLUMN workspace_id TEXT REFERENCES workspaces(id) ON DELETE SET NULL;
      UPDATE projects SET workspace_id = 'default' WHERE workspace_id IS NULL;
      CREATE INDEX IF NOT EXISTS idx_projects_workspace ON projects(workspace_id);
    `,
  },
  {
    version: 8,
    sql: `
      CREATE TABLE IF NOT EXISTS connectors (
        id TEXT PRIMARY KEY,
        workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
        type TEXT NOT NULL CHECK(type IN ('slack', 'jira', 'asana')),
        name TEXT NOT NULL,
        credentials TEXT NOT NULL,
        config TEXT NOT NULL DEFAULT '{}',
        status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active', 'paused', 'error')),
        last_sync_at TEXT,
        last_error TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
      CREATE INDEX IF NOT EXISTS idx_connectors_workspace ON connectors(workspace_id);

      CREATE TABLE IF NOT EXISTS connector_sync_log (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        connector_id TEXT NOT NULL REFERENCES connectors(id) ON DELETE CASCADE,
        started_at TEXT NOT NULL DEFAULT (datetime('now')),
        completed_at TEXT,
        items_fetched INTEGER DEFAULT 0,
        items_created INTEGER DEFAULT 0,
        items_updated INTEGER DEFAULT 0,
        status TEXT NOT NULL CHECK(status IN ('running', 'success', 'failed')),
        error TEXT
      );
      CREATE INDEX IF NOT EXISTS idx_sync_log_connector ON connector_sync_log(connector_id);
    `,
  },
  {
    version: 9,
    sql: `
      CREATE TABLE IF NOT EXISTS agent_sessions (
        id TEXT PRIMARY KEY,
        workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
        project_id TEXT REFERENCES projects(id) ON DELETE SET NULL,
        task_id TEXT REFERENCES tasks(id) ON DELETE SET NULL,
        name TEXT NOT NULL,
        llm TEXT NOT NULL DEFAULT 'claude',
        status TEXT NOT NULL DEFAULT 'planning'
          CHECK(status IN ('planning','awaiting_approval','executing','paused','completed','failed','cancelled')),
        plan TEXT,
        context TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
      CREATE INDEX IF NOT EXISTS idx_agent_sessions_workspace ON agent_sessions(workspace_id);
      CREATE INDEX IF NOT EXISTS idx_agent_sessions_status ON agent_sessions(status);

      CREATE TABLE IF NOT EXISTS agent_steps (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        session_id TEXT NOT NULL REFERENCES agent_sessions(id) ON DELETE CASCADE,
        seq INTEGER NOT NULL,
        type TEXT NOT NULL CHECK(type IN ('read_file','suggest_edit','run_command','create_task','search','analyze')),
        description TEXT NOT NULL,
        input TEXT,
        output TEXT,
        status TEXT NOT NULL DEFAULT 'pending'
          CHECK(status IN ('pending','approved','rejected','executing','completed','failed','skipped')),
        requires_approval INTEGER NOT NULL DEFAULT 0,
        approved_at TEXT,
        executed_at TEXT,
        error TEXT
      );
      CREATE INDEX IF NOT EXISTS idx_agent_steps_session ON agent_steps(session_id, seq);
    `,
  },
  {
    version: 10,
    sql: `
      CREATE TABLE IF NOT EXISTS workspace_settings (
        workspace_id TEXT PRIMARY KEY REFERENCES workspaces(id) ON DELETE CASCADE,
        default_llm TEXT NOT NULL DEFAULT 'claude',
        default_sensitivity TEXT NOT NULL DEFAULT 'work',
        terminal_shell TEXT,
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
    `,
  },
  {
    version: 11,
    sql: `
      CREATE TABLE IF NOT EXISTS agent_session_projects (
        session_id TEXT NOT NULL REFERENCES agent_sessions(id) ON DELETE CASCADE,
        project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        PRIMARY KEY (session_id, project_id)
      );

      INSERT OR IGNORE INTO agent_session_projects (session_id, project_id)
        SELECT id, project_id FROM agent_sessions WHERE project_id IS NOT NULL;
    `,
  },
];

export class AegisDatabase {
  private db: Database.Database;

  constructor(options: { path?: string } = {}) {
    const dbPath = options.path ?? "aegis.db";
    try {
      this.db = new Database(dbPath);
      this.db.pragma("journal_mode = WAL");
      this.db.pragma("foreign_keys = ON");
      this.migrate();
    } catch (err) {
      throw new DatabaseError(
        `Failed to open database at ${dbPath}: ${err instanceof Error ? err.message : "unknown error"}`,
      );
    }
  }

  getDb(): Database.Database {
    return this.db;
  }

  close(): void {
    try {
      this.db.close();
    } catch {
      // Already closed, ignore
    }
  }

  private migrate(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS schema_version (
        version INTEGER PRIMARY KEY
      );
    `);

    const currentVersion = this.db.prepare("SELECT MAX(version) as v FROM schema_version").get() as
      | { v: number | null }
      | undefined;
    const current = currentVersion?.v ?? 0;

    for (const migration of MIGRATIONS) {
      if (migration.version > current) {
        this.db.exec(migration.sql);
        this.db.prepare("INSERT INTO schema_version (version) VALUES (?)").run(migration.version);
      }
    }
  }
}
