import type {
    IAgentStore, AgentSession, AgentStep,
    CreateAgentSessionInput, UpdateAgentSessionInput,
    CreateAgentStepInput, UpdateAgentStepInput,
    AgentSessionFilter,
} from "./agent-store.interface.js";
import type { AegisDatabase } from "./database.js";
import { encrypt, decrypt } from "./encryption.js";
import { randomBytes } from "crypto";

export class SqliteAgentStore implements IAgentStore {
    constructor(
        private database: AegisDatabase,
        private encryptionKey: Buffer,
    ) {}

    createSession(input: CreateAgentSessionInput): AgentSession {
        const id = randomBytes(16).toString("hex");
        const projectIds = input.projectIds ?? (input.projectId ? [input.projectId] : []);

        const db = this.database.getDb();
        db.prepare(`
            INSERT INTO agent_sessions (id, workspace_id, project_id, task_id, name, llm)
            VALUES (?, ?, ?, ?, ?, ?)
        `).run(
            id,
            input.workspaceId,
            projectIds[0] ?? null,
            input.taskId ?? null,
            input.name,
            input.llm ?? "claude",
        );

        const insertJunction = db.prepare(
            "INSERT INTO agent_session_projects (session_id, project_id) VALUES (?, ?)",
        );
        for (const pid of projectIds) {
            insertJunction.run(id, pid);
        }

        return this.getSession(id)!;
    }

    getSession(id: string): AgentSession | null {
        const row = this.database.getDb().prepare("SELECT * FROM agent_sessions WHERE id = ?").get(id) as Record<string, unknown> | undefined;
        if (!row) return null;
        return this.rowToSession(row);
    }

    listSessions(filter?: AgentSessionFilter): AgentSession[] {
        let sql = "SELECT DISTINCT s.* FROM agent_sessions s";
        const conditions: string[] = [];
        const params: unknown[] = [];

        if (filter?.projectId) {
            sql += " JOIN agent_session_projects asp ON asp.session_id = s.id";
            conditions.push("asp.project_id = ?");
            params.push(filter.projectId);
        }

        if (filter?.workspaceId) {
            conditions.push("s.workspace_id = ?");
            params.push(filter.workspaceId);
        }
        if (filter?.status) {
            conditions.push("s.status = ?");
            params.push(filter.status);
        }

        if (conditions.length > 0) {
            sql += " WHERE " + conditions.join(" AND ");
        }
        sql += " ORDER BY s.updated_at DESC";

        const rows = this.database.getDb().prepare(sql).all(...params) as Record<string, unknown>[];
        return rows.map((row) => this.rowToSession(row));
    }

    updateSession(id: string, input: UpdateAgentSessionInput): AgentSession | null {
        const existing = this.getSession(id);
        if (!existing) return null;

        const sets: string[] = [];
        const params: unknown[] = [];

        if (input.status !== undefined) {
            sets.push("status = ?");
            params.push(input.status);
        }
        if (input.plan !== undefined) {
            sets.push("plan = ?");
            params.push(encrypt(JSON.stringify(input.plan), this.encryptionKey));
        }
        if (input.context !== undefined) {
            sets.push("context = ?");
            params.push(encrypt(JSON.stringify(input.context), this.encryptionKey));
        }

        if (sets.length === 0) return existing;

        sets.push("updated_at = datetime('now')");
        params.push(id);

        this.database.getDb().prepare(
            `UPDATE agent_sessions SET ${sets.join(", ")} WHERE id = ?`,
        ).run(...params);

        return this.getSession(id)!;
    }

    deleteSession(id: string): boolean {
        const result = this.database.getDb().prepare("DELETE FROM agent_sessions WHERE id = ?").run(id);
        return result.changes > 0;
    }

    createStep(input: CreateAgentStepInput): AgentStep {
        const encryptedInput = input.input !== undefined
            ? encrypt(JSON.stringify(input.input), this.encryptionKey)
            : null;

        const result = this.database.getDb().prepare(`
            INSERT INTO agent_steps (session_id, seq, type, description, input, requires_approval)
            VALUES (?, ?, ?, ?, ?, ?)
        `).run(
            input.sessionId,
            input.seq,
            input.type,
            input.description,
            encryptedInput,
            input.requiresApproval ? 1 : 0,
        );

        return this.getStep(Number(result.lastInsertRowid))!;
    }

    getStep(id: number): AgentStep | null {
        const row = this.database.getDb().prepare("SELECT * FROM agent_steps WHERE id = ?").get(id) as Record<string, unknown> | undefined;
        if (!row) return null;
        return this.rowToStep(row);
    }

    listSteps(sessionId: string): AgentStep[] {
        const rows = this.database.getDb().prepare(
            "SELECT * FROM agent_steps WHERE session_id = ? ORDER BY seq ASC",
        ).all(sessionId) as Record<string, unknown>[];
        return rows.map((row) => this.rowToStep(row));
    }

    updateStep(id: number, input: UpdateAgentStepInput): AgentStep | null {
        const existing = this.getStep(id);
        if (!existing) return null;

        const sets: string[] = [];
        const params: unknown[] = [];

        if (input.status !== undefined) {
            sets.push("status = ?");
            params.push(input.status);
        }
        if (input.output !== undefined) {
            sets.push("output = ?");
            params.push(encrypt(JSON.stringify(input.output), this.encryptionKey));
        }
        if (input.approvedAt !== undefined) {
            sets.push("approved_at = ?");
            params.push(input.approvedAt);
        }
        if (input.executedAt !== undefined) {
            sets.push("executed_at = ?");
            params.push(input.executedAt);
        }
        if (input.error !== undefined) {
            sets.push("error = ?");
            params.push(input.error);
        }

        if (sets.length === 0) return existing;

        params.push(id);
        this.database.getDb().prepare(
            `UPDATE agent_steps SET ${sets.join(", ")} WHERE id = ?`,
        ).run(...params);

        return this.getStep(id)!;
    }

    getPendingApprovalSteps(sessionId: string): AgentStep[] {
        const rows = this.database.getDb().prepare(
            "SELECT * FROM agent_steps WHERE session_id = ? AND status = 'pending' AND requires_approval = 1 ORDER BY seq ASC",
        ).all(sessionId) as Record<string, unknown>[];
        return rows.map((row) => this.rowToStep(row));
    }

    private rowToSession(row: Record<string, unknown>): AgentSession {
        const sessionId = row.id as string;
        const junctionRows = this.database.getDb().prepare(
            "SELECT project_id FROM agent_session_projects WHERE session_id = ?",
        ).all(sessionId) as { project_id: string }[];
        const projectIds = junctionRows.map((r) => r.project_id);

        return {
            id: sessionId,
            workspaceId: row.workspace_id as string,
            projectId: projectIds[0] ?? null,
            projectIds,
            taskId: (row.task_id as string) ?? null,
            name: row.name as string,
            llm: row.llm as string,
            status: row.status as AgentSession["status"],
            plan: this.decryptJson(row.plan as string | null),
            context: this.decryptJson(row.context as string | null),
            createdAt: row.created_at as string,
            updatedAt: row.updated_at as string,
        };
    }

    private rowToStep(row: Record<string, unknown>): AgentStep {
        return {
            id: row.id as number,
            sessionId: row.session_id as string,
            seq: row.seq as number,
            type: row.type as AgentStep["type"],
            description: row.description as string,
            input: this.decryptJson(row.input as string | null),
            output: this.decryptJson(row.output as string | null),
            status: row.status as AgentStep["status"],
            requiresApproval: (row.requires_approval as number) === 1,
            approvedAt: (row.approved_at as string) ?? null,
            executedAt: (row.executed_at as string) ?? null,
            error: (row.error as string) ?? null,
        };
    }

    private decryptJson(value: string | null): unknown | null {
        if (!value) return null;
        try {
            return JSON.parse(decrypt(value, this.encryptionKey));
        } catch {
            return null;
        }
    }
}
