import { Injectable, Inject } from "@nestjs/common";
import { CONNECTOR_TOKEN, TASK_TOKEN } from "../../db/db.module.js";
import type { IConnectorStore, Connector, SyncLogEntry } from "../../db/connector-store.interface.js";
import type { ITaskStore } from "../../db/task-store.interface.js";
import { ConnectorNotFoundError, ConnectorTypeUnsupportedError } from "../../core/errors.js";
import { getConnector, getSupportedTypes } from "../../connectors/connector.registry.js";
import type { CreateConnectorDto, UpdateConnectorDto, TestConnectorDto } from "./connector.dto.js";

@Injectable()
export class ConnectorService {
    constructor(
        @Inject(CONNECTOR_TOKEN) private connectorStore: IConnectorStore,
        @Inject(TASK_TOKEN) private taskStore: ITaskStore,
    ) {}

    create(dto: CreateConnectorDto): Connector {
        if (!getConnector(dto.type)) {
            throw new ConnectorTypeUnsupportedError(dto.type);
        }
        return this.connectorStore.create({
            workspaceId: dto.workspaceId,
            type: dto.type,
            name: dto.name,
            credentials: dto.credentials,
            config: dto.config,
        });
    }

    getById(id: string): Connector {
        const connector = this.connectorStore.getById(id);
        if (!connector) throw new ConnectorNotFoundError(id);
        return connector;
    }

    list(workspaceId?: string): Connector[] {
        return this.connectorStore.list(workspaceId);
    }

    update(id: string, dto: UpdateConnectorDto): Connector {
        const updated = this.connectorStore.update(id, {
            name: dto.name,
            credentials: dto.credentials,
            config: dto.config,
            status: dto.status,
        });
        if (!updated) throw new ConnectorNotFoundError(id);
        return updated;
    }

    delete(id: string): void {
        const deleted = this.connectorStore.delete(id);
        if (!deleted) throw new ConnectorNotFoundError(id);
    }

    async testConnection(dto: TestConnectorDto): Promise<{ ok: boolean; error?: string }> {
        const connector = getConnector(dto.type);
        if (!connector) throw new ConnectorTypeUnsupportedError(dto.type);
        return connector.testConnection(dto.credentials);
    }

    async sync(id: string): Promise<SyncLogEntry> {
        const connectorData = this.connectorStore.getById(id);
        if (!connectorData) throw new ConnectorNotFoundError(id);

        const impl = getConnector(connectorData.type);
        if (!impl) throw new ConnectorTypeUnsupportedError(connectorData.type);

        const credentials = this.connectorStore.getCredentials(id);
        if (!credentials) throw new ConnectorNotFoundError(id);

        const log = this.connectorStore.createSyncLog({ connectorId: id, status: "running" });

        try {
            const result = await impl.sync(credentials, connectorData.config);

            let created = 0;
            let updated = 0;

            for (const task of result.tasks) {
                const existing = this.taskStore.findByExternalId(task.externalId);
                if (existing) {
                    this.taskStore.update(existing.id, {
                        title: task.title,
                        description: task.description,
                        status: task.status,
                        priority: task.priority,
                    });
                    updated++;
                } else {
                    this.taskStore.create({
                        title: task.title,
                        description: task.description,
                        status: task.status,
                        priority: task.priority,
                        source: task.source,
                        externalId: task.externalId,
                        externalUrl: task.externalUrl ?? undefined,
                    });
                    created++;
                }
            }

            const now = new Date().toISOString();
            this.connectorStore.update(id, { lastSyncAt: now, lastError: null });

            return this.connectorStore.updateSyncLog(log.id, {
                status: result.errors.length > 0 ? "failed" : "success",
                itemsFetched: result.tasks.length,
                itemsCreated: created,
                itemsUpdated: updated,
                completedAt: now,
                error: result.errors.length > 0 ? result.errors.join("; ") : undefined,
            })!;
        } catch (err) {
            const errorMsg = err instanceof Error ? err.message : "Sync failed";
            this.connectorStore.update(id, { status: "error", lastError: errorMsg });
            return this.connectorStore.updateSyncLog(log.id, {
                status: "failed",
                completedAt: new Date().toISOString(),
                error: errorMsg,
            })!;
        }
    }

    getSyncHistory(id: string, limit = 20): SyncLogEntry[] {
        const connector = this.connectorStore.getById(id);
        if (!connector) throw new ConnectorNotFoundError(id);
        return this.connectorStore.getSyncHistory(id, limit);
    }

    getSupportedTypes(): string[] {
        return getSupportedTypes();
    }
}
