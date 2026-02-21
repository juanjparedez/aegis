import { Module } from "@nestjs/common";
import { AegisDatabase } from "./database.js";
import { SqliteHistory } from "./sqlite-history.js";
import { SqliteAuditor } from "./sqlite-auditor.js";
import { SqliteTaskStore } from "./sqlite-task-store.js";
import { SqliteProjectStore } from "./sqlite-project-store.js";
import { SqliteEpicStore } from "./sqlite-epic-store.js";
import { SqliteWorkspaceStore } from "./sqlite-workspace-store.js";
import { SqliteConnectorStore } from "./sqlite-connector-store.js";
import { SqliteAgentStore } from "./sqlite-agent-store.js";
import { SqliteWorkspaceSettingsStore } from "./sqlite-workspace-settings-store.js";
import { getEncryptionKey } from "./encryption.js";

export const DATABASE_TOKEN = "DATABASE";
export const HISTORY_TOKEN = "HISTORY";
export const AUDITOR_TOKEN = "AUDITOR";
export const TASK_TOKEN = "TASK_STORE";
export const PROJECT_TOKEN = "PROJECT_STORE";
export const EPIC_TOKEN = "EPIC_STORE";
export const WORKSPACE_TOKEN = "WORKSPACE_STORE";
export const CONNECTOR_TOKEN = "CONNECTOR_STORE";
export const AGENT_TOKEN = "AGENT_STORE";
export const WORKSPACE_SETTINGS_TOKEN = "WORKSPACE_SETTINGS_STORE";

@Module({
  providers: [
    {
      provide: DATABASE_TOKEN,
      useFactory: () => {
        const dbPath = process.env.AEGIS_DB_PATH ?? "aegis.db";
        return new AegisDatabase({ path: dbPath });
      },
    },
    {
      provide: HISTORY_TOKEN,
      useFactory: (database: AegisDatabase) => {
        const key = getEncryptionKey();
        return new SqliteHistory(database, key);
      },
      inject: [DATABASE_TOKEN],
    },
    {
      provide: AUDITOR_TOKEN,
      useFactory: (database: AegisDatabase) => {
        return new SqliteAuditor(database);
      },
      inject: [DATABASE_TOKEN],
    },
    {
      provide: TASK_TOKEN,
      useFactory: (database: AegisDatabase) => {
        const key = getEncryptionKey();
        return new SqliteTaskStore(database, key);
      },
      inject: [DATABASE_TOKEN],
    },
    {
      provide: PROJECT_TOKEN,
      useFactory: (database: AegisDatabase) => {
        return new SqliteProjectStore(database);
      },
      inject: [DATABASE_TOKEN],
    },
    {
      provide: EPIC_TOKEN,
      useFactory: (database: AegisDatabase) => {
        const key = getEncryptionKey();
        return new SqliteEpicStore(database, key);
      },
      inject: [DATABASE_TOKEN],
    },
    {
      provide: WORKSPACE_TOKEN,
      useFactory: (database: AegisDatabase) => {
        return new SqliteWorkspaceStore(database);
      },
      inject: [DATABASE_TOKEN],
    },
    {
      provide: CONNECTOR_TOKEN,
      useFactory: (database: AegisDatabase) => {
        const key = getEncryptionKey();
        return new SqliteConnectorStore(database, key);
      },
      inject: [DATABASE_TOKEN],
    },
    {
      provide: AGENT_TOKEN,
      useFactory: (database: AegisDatabase) => {
        const key = getEncryptionKey();
        return new SqliteAgentStore(database, key);
      },
      inject: [DATABASE_TOKEN],
    },
    {
      provide: WORKSPACE_SETTINGS_TOKEN,
      useFactory: (database: AegisDatabase) => {
        return new SqliteWorkspaceSettingsStore(database);
      },
      inject: [DATABASE_TOKEN],
    },
  ],
  exports: [DATABASE_TOKEN, HISTORY_TOKEN, AUDITOR_TOKEN, TASK_TOKEN, PROJECT_TOKEN, EPIC_TOKEN, WORKSPACE_TOKEN, CONNECTOR_TOKEN, AGENT_TOKEN, WORKSPACE_SETTINGS_TOKEN],
})
export class DbModule { }
