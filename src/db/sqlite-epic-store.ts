import type { IEpicStore, Epic, CreateEpicInput, UpdateEpicInput, EpicFilter } from "./epic-store.interface.js";
import type { AegisDatabase } from "./database.js";
import { encrypt, decrypt } from "./encryption.js";
import { randomBytes } from "crypto";

export class SqliteEpicStore implements IEpicStore {
  constructor(
    private database: AegisDatabase,
    private encryptionKey: Buffer,
  ) {}

  create(input: CreateEpicInput): Epic {
    const id = randomBytes(16).toString("hex");
    const encryptedDescription = encrypt(input.description, this.encryptionKey);

    this.database.getDb().prepare(`
      INSERT INTO epics (id, title, description, status, priority, color, label, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))
    `).run(
      id,
      input.title,
      encryptedDescription,
      input.status ?? "open",
      input.priority ?? "medium",
      input.color ?? "#1890ff",
      input.label ?? null,
    );

    if (input.projectIds && input.projectIds.length > 0) {
      const insertLink = this.database.getDb().prepare(
        "INSERT INTO epic_projects (epic_id, project_id) VALUES (?, ?)",
      );
      for (const projectId of input.projectIds) {
        insertLink.run(id, projectId);
      }
    }

    return this.getById(id)!;
  }

  getById(id: string): Epic | null {
    const row = this.database.getDb().prepare("SELECT * FROM epics WHERE id = ?").get(id) as Record<string, unknown> | undefined;
    if (!row) return null;
    return this.rowToEpic(row);
  }

  list(filter?: EpicFilter): Epic[] {
    let sql = "SELECT DISTINCT e.* FROM epics e";
    const conditions: string[] = [];
    const params: unknown[] = [];

    if (filter?.projectId) {
      sql += " JOIN epic_projects ep ON e.id = ep.epic_id";
      conditions.push("ep.project_id = ?");
      params.push(filter.projectId);
    }

    if (filter?.status) {
      conditions.push("e.status = ?");
      params.push(filter.status);
    }
    if (filter?.priority) {
      conditions.push("e.priority = ?");
      params.push(filter.priority);
    }

    if (conditions.length > 0) {
      sql += " WHERE " + conditions.join(" AND ");
    }
    sql += " ORDER BY e.created_at DESC";

    const rows = this.database.getDb().prepare(sql).all(...params) as Record<string, unknown>[];
    return rows.map((row) => this.rowToEpic(row));
  }

  update(id: string, input: UpdateEpicInput): Epic | null {
    const existing = this.getById(id);
    if (!existing) return null;

    const sets: string[] = [];
    const params: unknown[] = [];

    if (input.title !== undefined) {
      sets.push("title = ?");
      params.push(input.title);
    }
    if (input.description !== undefined) {
      sets.push("description = ?");
      params.push(encrypt(input.description, this.encryptionKey));
    }
    if (input.status !== undefined) {
      sets.push("status = ?");
      params.push(input.status);
    }
    if (input.priority !== undefined) {
      sets.push("priority = ?");
      params.push(input.priority);
    }
    if (input.color !== undefined) {
      sets.push("color = ?");
      params.push(input.color);
    }
    if ("label" in input) {
      sets.push("label = ?");
      params.push(input.label ?? null);
    }

    if (sets.length > 0) {
      sets.push("updated_at = datetime('now')");
      params.push(id);
      this.database.getDb().prepare(
        `UPDATE epics SET ${sets.join(", ")} WHERE id = ?`,
      ).run(...params);
    }

    if (input.projectIds !== undefined) {
      this.database.getDb().prepare("DELETE FROM epic_projects WHERE epic_id = ?").run(id);
      const insertLink = this.database.getDb().prepare(
        "INSERT INTO epic_projects (epic_id, project_id) VALUES (?, ?)",
      );
      for (const projectId of input.projectIds) {
        insertLink.run(id, projectId);
      }
    }

    return this.getById(id)!;
  }

  delete(id: string): boolean {
    const result = this.database.getDb().prepare("DELETE FROM epics WHERE id = ?").run(id);
    return result.changes > 0;
  }

  private rowToEpic(row: Record<string, unknown>): Epic {
    const id = row.id as string;
    const projectRows = this.database.getDb().prepare(
      "SELECT project_id FROM epic_projects WHERE epic_id = ?",
    ).all(id) as { project_id: string }[];

    return {
      id,
      title: row.title as string,
      description: decrypt(row.description as string, this.encryptionKey),
      status: row.status as Epic["status"],
      priority: row.priority as Epic["priority"],
      color: row.color as string,
      label: (row.label as string) ?? null,
      projectIds: projectRows.map((r) => r.project_id),
      createdAt: row.created_at as string,
      updatedAt: row.updated_at as string,
    };
  }
}
