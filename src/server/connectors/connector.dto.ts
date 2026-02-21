import type { ConnectorType } from "../../db/connector-store.interface.js";

export class CreateConnectorDto {
    workspaceId!: string;
    type!: ConnectorType;
    name!: string;
    credentials!: Record<string, unknown>;
    config?: Record<string, unknown>;
}

export class UpdateConnectorDto {
    name?: string;
    credentials?: Record<string, unknown>;
    config?: Record<string, unknown>;
    status?: "active" | "paused";
}

export class TestConnectorDto {
    type!: ConnectorType;
    credentials!: Record<string, unknown>;
}
