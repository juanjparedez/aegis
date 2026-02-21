import type { ITaskStore, Task, CreateTaskInput, UpdateTaskInput, TaskFilter, TaskStatus } from "./task-store.interface.js";
import type { AegisDatabase } from "./database.js";
import { encrypt, decrypt } from "./encryption.js";
import { randomBytes } from "crypto";

export class SqliteTaskStore implements ITaskStore {
  constructor(
    private database: AegisDatabase,
    private encryptionKey: Buffer,
  ) {}

  create(input: CreateTaskInput): Task {
    const id = randomBytes(16).toString("hex");
    const encryptedDescription = encrypt(input.description, this.encryptionKey);

    this.database.getDb().prepare(`
      INSERT INTO tasks (id, title, description, status, priority, category, source, external_id, external_url, due_date, epic_id, parent_id, position, git_branch)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      input.title,
      encryptedDescription,
      input.status ?? "pending",
      input.priority ?? "medium",
      input.category ?? null,
      input.source ?? "manual",
      input.externalId ?? null,
      input.externalUrl ?? null,
      input.dueDate ?? null,
      input.epicId ?? null,
      input.parentId ?? null,
      input.position ?? 0,
      input.gitBranch ?? null,
    );

    if (input.projectIds && input.projectIds.length > 0) {
      const insertLink = this.database.getDb().prepare(
        "INSERT INTO task_projects (task_id, project_id) VALUES (?, ?)",
      );
      for (const projectId of input.projectIds) {
        insertLink.run(id, projectId);
      }
    }

    return this.getById(id)!;
  }

  getById(id: string): Task | null {
    const row = this.database.getDb().prepare("SELECT * FROM tasks WHERE id = ?").get(id) as Record<string, unknown> | undefined;
    if (!row) return null;
    return this.rowToTask(row);
  }

  list(filter?: TaskFilter): Task[] {
    let sql = "SELECT DISTINCT t.* FROM tasks t";
    const conditions: string[] = [];
    const params: unknown[] = [];

    if (filter?.projectId) {
      sql += " JOIN task_projects tp ON t.id = tp.task_id";
      conditions.push("tp.project_id = ?");
      params.push(filter.projectId);
    }

    if (filter?.status) {
      conditions.push("t.status = ?");
      params.push(filter.status);
    }
    if (filter?.priority) {
      conditions.push("t.priority = ?");
      params.push(filter.priority);
    }
    if (filter?.category) {
      conditions.push("t.category = ?");
      params.push(filter.category);
    }
    if (filter?.source) {
      conditions.push("t.source = ?");
      params.push(filter.source);
    }
    if (filter?.epicId) {
      conditions.push("t.epic_id = ?");
      params.push(filter.epicId);
    }
    if ("parentId" in (filter ?? {})) {
      if (filter!.parentId === null) {
        conditions.push("t.parent_id IS NULL");
      } else {
        conditions.push("t.parent_id = ?");
        params.push(filter!.parentId);
      }
    }

    if (conditions.length > 0) {
      sql += " WHERE " + conditions.join(" AND ");
    }
    sql += " ORDER BY t.position ASC, t.created_at DESC";

    const rows = this.database.getDb().prepare(sql).all(...params) as Record<string, unknown>[];
    return rows.map((row) => this.rowToTask(row));
  }

  update(id: string, input: UpdateTaskInput): Task | null {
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
    if ("category" in input) {
      sets.push("category = ?");
      params.push(input.category ?? null);
    }
    if ("source" in input && input.source !== undefined) {
      sets.push("source = ?");
      params.push(input.source);
    }
    if ("externalId" in input) {
      sets.push("external_id = ?");
      params.push(input.externalId ?? null);
    }
    if ("externalUrl" in input) {
      sets.push("external_url = ?");
      params.push(input.externalUrl ?? null);
    }
    if ("dueDate" in input) {
      sets.push("due_date = ?");
      params.push(input.dueDate ?? null);
    }
    if ("epicId" in input) {
      sets.push("epic_id = ?");
      params.push(input.epicId ?? null);
    }
    if ("parentId" in input) {
      sets.push("parent_id = ?");
      params.push(input.parentId ?? null);
    }
    if (input.position !== undefined) {
      sets.push("position = ?");
      params.push(input.position);
    }
    if ("gitBranch" in input) {
      sets.push("git_branch = ?");
      params.push(input.gitBranch ?? null);
    }

    if (sets.length > 0) {
      sets.push("updated_at = datetime('now')");
      params.push(id);
      this.database.getDb().prepare(
        `UPDATE tasks SET ${sets.join(", ")} WHERE id = ?`,
      ).run(...params);
    }

    if (input.projectIds !== undefined) {
      this.database.getDb().prepare("DELETE FROM task_projects WHERE task_id = ?").run(id);
      const insertLink = this.database.getDb().prepare(
        "INSERT INTO task_projects (task_id, project_id) VALUES (?, ?)",
      );
      for (const projectId of input.projectIds) {
        insertLink.run(id, projectId);
      }
    }

    return this.getById(id)!;
  }

  delete(id: string): boolean {
    const result = this.database.getDb().prepare("DELETE FROM tasks WHERE id = ?").run(id);
    return result.changes > 0;
  }

  listByEpic(epicId: string): Task[] {
    const rows = this.database.getDb().prepare(
      "SELECT * FROM tasks WHERE epic_id = ? ORDER BY position ASC, created_at DESC",
    ).all(epicId) as Record<string, unknown>[];
    return rows.map((row) => this.rowToTask(row));
  }

  listSubtasks(parentId: string): Task[] {
    const rows = this.database.getDb().prepare(
      "SELECT * FROM tasks WHERE parent_id = ? ORDER BY position ASC, created_at DESC",
    ).all(parentId) as Record<string, unknown>[];
    return rows.map((row) => this.rowToTask(row));
  }

  reorder(id: string, status: TaskStatus, position: number): Task | null {
    const existing = this.getById(id);
    if (!existing) return null;

    this.database.getDb().prepare(
      "UPDATE tasks SET status = ?, position = ?, updated_at = datetime('now') WHERE id = ?",
    ).run(status, position, id);

    return this.getById(id)!;
  }

  linkProjects(id: string, projectIds: string[]): void {
    const insertLink = this.database.getDb().prepare(
      "INSERT OR IGNORE INTO task_projects (task_id, project_id) VALUES (?, ?)",
    );
    for (const projectId of projectIds) {
      insertLink.run(id, projectId);
    }
  }

  unlinkProject(id: string, projectId: string): void {
    this.database.getDb().prepare(
      "DELETE FROM task_projects WHERE task_id = ? AND project_id = ?",
    ).run(id, projectId);
  }

  findByExternalId(externalId: string): Task | null {
    const row = this.database.getDb().prepare(
      "SELECT * FROM tasks WHERE external_id = ? LIMIT 1",
    ).get(externalId) as Record<string, unknown> | undefined;
    if (!row) return null;
    return this.rowToTask(row);
  }

  private rowToTask(row: Record<string, unknown>): Task {
    const id = row.id as string;
    const projectRows = this.database.getDb().prepare(
      "SELECT project_id FROM task_projects WHERE task_id = ?",
    ).all(id) as { project_id: string }[];

    return {
      id,
      title: row.title as string,
      description: decrypt(row.description as string, this.encryptionKey),
      status: row.status as Task["status"],
      priority: row.priority as Task["priority"],
      category: (row.category as string) ?? null,
      source: row.source as string,
      externalId: (row.external_id as string) ?? null,
      externalUrl: (row.external_url as string) ?? null,
      dueDate: (row.due_date as string) ?? null,
      epicId: (row.epic_id as string) ?? null,
      parentId: (row.parent_id as string) ?? null,
      position: (row.position as number) ?? 0,
      gitBranch: (row.git_branch as string) ?? null,
      projectIds: projectRows.map((r) => r.project_id),
      createdAt: row.created_at as string,
      updatedAt: row.updated_at as string,
    };
  }
}
