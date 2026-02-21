import type { IProjectStore, Project, ProjectAnalysis, CreateProjectInput, UpdateProjectInput, UpdateProjectAnalysisInput } from "./project-store.interface.js";
import type { AegisDatabase } from "./database.js";
import { randomBytes } from "crypto";

export class SqliteProjectStore implements IProjectStore {
    constructor(private database: AegisDatabase) { }

    create(input: CreateProjectInput): Project {
        const id = randomBytes(16).toString("hex");

        this.database.getDb().prepare(`
      INSERT INTO projects (id, name, path, description, workspace_id)
      VALUES (?, ?, ?, ?, ?)
    `).run(
            id,
            input.name,
            input.path,
            input.description ?? null,
            input.workspaceId ?? "default",
        );

        return this.getById(id)!;
    }

    getById(id: string): Project | null {
        const row = this.database.getDb().prepare("SELECT * FROM projects WHERE id = ?").get(id) as Record<string, unknown> | undefined;
        if (!row) return null;
        return this.rowToProject(row);
    }

    list(): Project[] {
        const rows = this.database.getDb().prepare("SELECT * FROM projects ORDER BY name ASC").all() as Record<string, unknown>[];
        return rows.map((row) => this.rowToProject(row));
    }

    listByWorkspace(workspaceId: string): Project[] {
        const rows = this.database.getDb().prepare("SELECT * FROM projects WHERE workspace_id = ? ORDER BY name ASC").all(workspaceId) as Record<string, unknown>[];
        return rows.map((row) => this.rowToProject(row));
    }

    update(id: string, input: UpdateProjectInput): Project | null {
        const existing = this.getById(id);
        if (!existing) return null;

        const sets: string[] = [];
        const params: unknown[] = [];

        if (input.name !== undefined) {
            sets.push("name = ?");
            params.push(input.name);
        }
        if (input.path !== undefined) {
            sets.push("path = ?");
            params.push(input.path);
        }
        if (input.description !== undefined) {
            sets.push("description = ?");
            params.push(input.description);
        }
        if (input.workspaceId !== undefined) {
            sets.push("workspace_id = ?");
            params.push(input.workspaceId);
        }

        if (sets.length === 0) return existing;

        sets.push("updated_at = datetime('now')");
        params.push(id);

        this.database.getDb().prepare(
            `UPDATE projects SET ${sets.join(", ")} WHERE id = ?`,
        ).run(...params);

        return this.getById(id)!;
    }

    updateAnalysis(id: string, analysis: UpdateProjectAnalysisInput): Project | null {
        const existing = this.getById(id);
        if (!existing) return null;

        this.database.getDb().prepare(`
            UPDATE projects SET
                stack = ?,
                category = ?,
                summary = ?,
                key_files = ?,
                detected_languages = ?,
                dependencies = ?,
                analyzed_at = datetime('now'),
                updated_at = datetime('now')
            WHERE id = ?
        `).run(
            JSON.stringify(analysis.stack),
            analysis.category,
            analysis.summary,
            JSON.stringify(analysis.keyFiles),
            JSON.stringify(analysis.detectedLanguages),
            JSON.stringify(analysis.dependencies),
            id,
        );

        return this.getById(id)!;
    }

    delete(id: string): boolean {
        const result = this.database.getDb().prepare("DELETE FROM projects WHERE id = ?").run(id);
        return result.changes > 0;
    }

    private rowToProject(row: Record<string, unknown>): Project {
        let analysis: ProjectAnalysis | null = null;

        if (row.analyzed_at) {
            analysis = {
                stack: this.parseJson<string[]>(row.stack as string | null, []),
                category: (row.category as string) || "project",
                summary: (row.summary as string) ?? null,
                keyFiles: this.parseJson<Record<string, string>>(row.key_files as string | null, {}),
                detectedLanguages: this.parseJson<string[]>(row.detected_languages as string | null, []),
                dependencies: this.parseJson<{ runtime: string[]; dev: string[] }>(row.dependencies as string | null, { runtime: [], dev: [] }),
                analyzedAt: row.analyzed_at as string,
            };
        }

        return {
            id: row.id as string,
            name: row.name as string,
            path: row.path as string,
            description: (row.description as string) ?? null,
            workspaceId: (row.workspace_id as string) ?? null,
            analysis,
            createdAt: row.created_at as string,
            updatedAt: row.updated_at as string,
        };
    }

    private parseJson<T>(value: string | null, fallback: T): T {
        if (!value) return fallback;
        try {
            return JSON.parse(value) as T;
        } catch {
            return fallback;
        }
    }
}
