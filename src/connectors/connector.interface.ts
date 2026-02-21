import type { ConnectorType } from "../db/connector-store.interface.js";

export interface ConnectorTaskResult {
    title: string;
    description: string;
    status: "pending" | "in_progress" | "done";
    priority: "low" | "medium" | "high" | "urgent";
    source: ConnectorType;
    externalId: string;
    externalUrl: string | null;
}

export interface ConnectorSyncResult {
    tasks: ConnectorTaskResult[];
    errors: string[];
}

export interface IConnector {
    readonly type: ConnectorType;
    testConnection(credentials: Record<string, unknown>): Promise<{ ok: boolean; error?: string }>;
    sync(credentials: Record<string, unknown>, config: Record<string, unknown>): Promise<ConnectorSyncResult>;
}
