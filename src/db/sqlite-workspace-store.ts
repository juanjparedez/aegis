import type { IWorkspaceStore, Workspace, CreateWorkspaceInput, UpdateWorkspaceInput } from "./workspace-store.interface.js";
import type { AegisDatabase } from "./database.js";
import { randomBytes } from "crypto";

export class SqliteWorkspaceStore implements IWorkspaceStore {
    constructor(private database: AegisDatabase) {}

    create(input: CreateWorkspaceInput): Workspace {
        const id = randomBytes(16).toString("hex");

        this.database.getDb().prepare(`
            INSERT INTO workspaces (id, name, description, icon, color)
            VALUES (?, ?, ?, ?, ?)
        `).run(
            id,
            input.name,
            input.description ?? null,
            input.icon ?? null,
            input.color ?? "#1890ff",
        );

        return this.getById(id)!;
    }

    getById(id: string): Workspace | null {
        const row = this.database.getDb().prepare("SELECT * FROM workspaces WHERE id = ?").get(id) as Record<string, unknown> | undefined;
        if (!row) return null;
        return this.rowToWorkspace(row);
    }

    list(): Workspace[] {
        const rows = this.database.getDb().prepare("SELECT * FROM workspaces ORDER BY is_default DESC, name ASC").all() as Record<string, unknown>[];
        return rows.map((row) => this.rowToWorkspace(row));
    }

    update(id: string, input: UpdateWorkspaceInput): Workspace | null {
        const existing = this.getById(id);
        if (!existing) return null;

        const sets: string[] = [];
        const params: unknown[] = [];

        if (input.name !== undefined) {
            sets.push("name = ?");
            params.push(input.name);
        }
        if (input.description !== undefined) {
            sets.push("description = ?");
            params.push(input.description);
        }
        if (input.icon !== undefined) {
            sets.push("icon = ?");
            params.push(input.icon);
        }
        if (input.color !== undefined) {
            sets.push("color = ?");
            params.push(input.color);
        }

        if (sets.length === 0) return existing;

        sets.push("updated_at = datetime('now')");
        params.push(id);

        this.database.getDb().prepare(
            `UPDATE workspaces SET ${sets.join(", ")} WHERE id = ?`,
        ).run(...params);

        return this.getById(id)!;
    }

    delete(id: string): boolean {
        const workspace = this.getById(id);
        if (!workspace || workspace.isDefault) return false;

        const result = this.database.getDb().prepare("DELETE FROM workspaces WHERE id = ? AND is_default = 0").run(id);
        return result.changes > 0;
    }

    getDefault(): Workspace | null {
        const row = this.database.getDb().prepare("SELECT * FROM workspaces WHERE is_default = 1 LIMIT 1").get() as Record<string, unknown> | undefined;
        if (!row) return null;
        return this.rowToWorkspace(row);
    }

    private rowToWorkspace(row: Record<string, unknown>): Workspace {
        return {
            id: row.id as string,
            name: row.name as string,
            description: (row.description as string) ?? null,
            icon: (row.icon as string) ?? null,
            color: (row.color as string) || "#1890ff",
            isDefault: (row.is_default as number) === 1,
            createdAt: row.created_at as string,
            updatedAt: row.updated_at as string,
        };
    }
}
