export type ConnectorType = "slack" | "jira" | "asana";
export type ConnectorStatus = "active" | "paused" | "error";
export type SyncStatus = "running" | "success" | "failed";

export interface Connector {
    id: string;
    workspaceId: string;
    type: ConnectorType;
    name: string;
    config: Record<string, unknown>;
    status: ConnectorStatus;
    lastSyncAt: string | null;
    lastError: string | null;
    createdAt: string;
    updatedAt: string;
}

export interface CreateConnectorInput {
    workspaceId: string;
    type: ConnectorType;
    name: string;
    credentials: Record<string, unknown>;
    config?: Record<string, unknown>;
}

export interface UpdateConnectorInput {
    name?: string;
    credentials?: Record<string, unknown>;
    config?: Record<string, unknown>;
    status?: ConnectorStatus;
    lastSyncAt?: string;
    lastError?: string | null;
}

export interface SyncLogEntry {
    id: number;
    connectorId: string;
    startedAt: string;
    completedAt: string | null;
    itemsFetched: number;
    itemsCreated: number;
    itemsUpdated: number;
    status: SyncStatus;
    error: string | null;
}

export interface CreateSyncLogInput {
    connectorId: string;
    status: SyncStatus;
}

export interface UpdateSyncLogInput {
    completedAt?: string;
    itemsFetched?: number;
    itemsCreated?: number;
    itemsUpdated?: number;
    status?: SyncStatus;
    error?: string;
}

export interface IConnectorStore {
    create(input: CreateConnectorInput): Connector;
    getById(id: string): Connector | null;
    getCredentials(id: string): Record<string, unknown> | null;
    list(workspaceId?: string): Connector[];
    update(id: string, input: UpdateConnectorInput): Connector | null;
    delete(id: string): boolean;

    createSyncLog(input: CreateSyncLogInput): SyncLogEntry;
    updateSyncLog(id: number, input: UpdateSyncLogInput): SyncLogEntry | null;
    getSyncHistory(connectorId: string, limit?: number): SyncLogEntry[];
}
