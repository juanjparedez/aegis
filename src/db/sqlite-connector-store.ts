import type {
    IConnectorStore, Connector, CreateConnectorInput, UpdateConnectorInput,
    SyncLogEntry, CreateSyncLogInput, UpdateSyncLogInput,
} from "./connector-store.interface.js";
import type { AegisDatabase } from "./database.js";
import { encrypt, decrypt } from "./encryption.js";
import { randomBytes } from "crypto";

export class SqliteConnectorStore implements IConnectorStore {
    constructor(
        private database: AegisDatabase,
        private encryptionKey: Buffer,
    ) {}

    create(input: CreateConnectorInput): Connector {
        const id = randomBytes(16).toString("hex");
        const encryptedCredentials = encrypt(JSON.stringify(input.credentials), this.encryptionKey);

        this.database.getDb().prepare(`
            INSERT INTO connectors (id, workspace_id, type, name, credentials, config)
            VALUES (?, ?, ?, ?, ?, ?)
        `).run(
            id,
            input.workspaceId,
            input.type,
            input.name,
            encryptedCredentials,
            JSON.stringify(input.config ?? {}),
        );

        return this.getById(id)!;
    }

    getById(id: string): Connector | null {
        const row = this.database.getDb().prepare(
            "SELECT id, workspace_id, type, name, config, status, last_sync_at, last_error, created_at, updated_at FROM connectors WHERE id = ?",
        ).get(id) as Record<string, unknown> | undefined;
        if (!row) return null;
        return this.rowToConnector(row);
    }

    getCredentials(id: string): Record<string, unknown> | null {
        const row = this.database.getDb().prepare(
            "SELECT credentials FROM connectors WHERE id = ?",
        ).get(id) as { credentials: string } | undefined;
        if (!row) return null;

        try {
            const decrypted = decrypt(row.credentials, this.encryptionKey);
            return JSON.parse(decrypted);
        } catch {
            return null;
        }
    }

    list(workspaceId?: string): Connector[] {
        let sql = "SELECT id, workspace_id, type, name, config, status, last_sync_at, last_error, created_at, updated_at FROM connectors";
        const params: unknown[] = [];

        if (workspaceId) {
            sql += " WHERE workspace_id = ?";
            params.push(workspaceId);
        }

        sql += " ORDER BY created_at DESC";

        const rows = this.database.getDb().prepare(sql).all(...params) as Record<string, unknown>[];
        return rows.map((row) => this.rowToConnector(row));
    }

    update(id: string, input: UpdateConnectorInput): Connector | null {
        const existing = this.getById(id);
        if (!existing) return null;

        const sets: string[] = [];
        const params: unknown[] = [];

        if (input.name !== undefined) {
            sets.push("name = ?");
            params.push(input.name);
        }
        if (input.credentials !== undefined) {
            sets.push("credentials = ?");
            params.push(encrypt(JSON.stringify(input.credentials), this.encryptionKey));
        }
        if (input.config !== undefined) {
            sets.push("config = ?");
            params.push(JSON.stringify(input.config));
        }
        if (input.status !== undefined) {
            sets.push("status = ?");
            params.push(input.status);
        }
        if (input.lastSyncAt !== undefined) {
            sets.push("last_sync_at = ?");
            params.push(input.lastSyncAt);
        }
        if ("lastError" in input) {
            sets.push("last_error = ?");
            params.push(input.lastError ?? null);
        }

        if (sets.length === 0) return existing;

        sets.push("updated_at = datetime('now')");
        params.push(id);

        this.database.getDb().prepare(
            `UPDATE connectors SET ${sets.join(", ")} WHERE id = ?`,
        ).run(...params);

        return this.getById(id)!;
    }

    delete(id: string): boolean {
        const result = this.database.getDb().prepare("DELETE FROM connectors WHERE id = ?").run(id);
        return result.changes > 0;
    }

    createSyncLog(input: CreateSyncLogInput): SyncLogEntry {
        const result = this.database.getDb().prepare(`
            INSERT INTO connector_sync_log (connector_id, status)
            VALUES (?, ?)
        `).run(input.connectorId, input.status);

        return this.getSyncLogById(Number(result.lastInsertRowid))!;
    }

    updateSyncLog(id: number, input: UpdateSyncLogInput): SyncLogEntry | null {
        const sets: string[] = [];
        const params: unknown[] = [];

        if (input.completedAt !== undefined) {
            sets.push("completed_at = ?");
            params.push(input.completedAt);
        }
        if (input.itemsFetched !== undefined) {
            sets.push("items_fetched = ?");
            params.push(input.itemsFetched);
        }
        if (input.itemsCreated !== undefined) {
            sets.push("items_created = ?");
            params.push(input.itemsCreated);
        }
        if (input.itemsUpdated !== undefined) {
            sets.push("items_updated = ?");
            params.push(input.itemsUpdated);
        }
        if (input.status !== undefined) {
            sets.push("status = ?");
            params.push(input.status);
        }
        if (input.error !== undefined) {
            sets.push("error = ?");
            params.push(input.error);
        }

        if (sets.length === 0) return this.getSyncLogById(id);

        params.push(id);
        this.database.getDb().prepare(
            `UPDATE connector_sync_log SET ${sets.join(", ")} WHERE id = ?`,
        ).run(...params);

        return this.getSyncLogById(id);
    }

    getSyncHistory(connectorId: string, limit = 20): SyncLogEntry[] {
        const rows = this.database.getDb().prepare(
            "SELECT * FROM connector_sync_log WHERE connector_id = ? ORDER BY started_at DESC LIMIT ?",
        ).all(connectorId, limit) as Record<string, unknown>[];
        return rows.map((row) => this.rowToSyncLog(row));
    }

    private getSyncLogById(id: number): SyncLogEntry | null {
        const row = this.database.getDb().prepare(
            "SELECT * FROM connector_sync_log WHERE id = ?",
        ).get(id) as Record<string, unknown> | undefined;
        if (!row) return null;
        return this.rowToSyncLog(row);
    }

    private rowToConnector(row: Record<string, unknown>): Connector {
        return {
            id: row.id as string,
            workspaceId: row.workspace_id as string,
            type: row.type as Connector["type"],
            name: row.name as string,
            config: this.parseJson(row.config as string, {}),
            status: row.status as Connector["status"],
            lastSyncAt: (row.last_sync_at as string) ?? null,
            lastError: (row.last_error as string) ?? null,
            createdAt: row.created_at as string,
            updatedAt: row.updated_at as string,
        };
    }

    private rowToSyncLog(row: Record<string, unknown>): SyncLogEntry {
        return {
            id: row.id as number,
            connectorId: row.connector_id as string,
            startedAt: row.started_at as string,
            completedAt: (row.completed_at as string) ?? null,
            itemsFetched: (row.items_fetched as number) ?? 0,
            itemsCreated: (row.items_created as number) ?? 0,
            itemsUpdated: (row.items_updated as number) ?? 0,
            status: row.status as SyncLogEntry["status"],
            error: (row.error as string) ?? null,
        };
    }

    private parseJson(value: string | null, fallback: Record<string, unknown>): Record<string, unknown> {
        if (!value) return fallback;
        try {
            return JSON.parse(value);
        } catch {
            return fallback;
        }
    }
}
