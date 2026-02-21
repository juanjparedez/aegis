import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { randomBytes } from "crypto";
import { AegisDatabase } from "./database.js";
import { SqliteConnectorStore } from "./sqlite-connector-store.js";

const TEST_KEY = randomBytes(32);

describe("SqliteConnectorStore", () => {
  let db: AegisDatabase;
  let store: SqliteConnectorStore;

  beforeEach(() => {
    db = new AegisDatabase({ path: ":memory:" });
    store = new SqliteConnectorStore(db, TEST_KEY);
  });

  afterEach(() => {
    db.close();
  });

  it("creates a connector with encrypted credentials", () => {
    const connector = store.create({
      workspaceId: "default",
      type: "slack",
      name: "Work Slack",
      credentials: { botToken: "xoxb-secret" },
      config: { channels: ["#general"] },
    });
    expect(connector.id).toBeTruthy();
    expect(connector.type).toBe("slack");
    expect(connector.name).toBe("Work Slack");
    expect(connector.status).toBe("active");
    expect(connector.config).toEqual({ channels: ["#general"] });
  });

  it("credentials are encrypted in database", () => {
    const connector = store.create({
      workspaceId: "default",
      type: "jira",
      name: "Jira",
      credentials: { apiToken: "secret-token" },
    });
    const raw = db.getDb().prepare("SELECT credentials FROM connectors WHERE id = ?").get(connector.id) as { credentials: string };
    expect(raw.credentials).not.toContain("secret-token");
  });

  it("getCredentials decrypts credentials", () => {
    const connector = store.create({
      workspaceId: "default",
      type: "asana",
      name: "Asana",
      credentials: { personalAccessToken: "pat-123" },
    });
    const creds = store.getCredentials(connector.id);
    expect(creds).toEqual({ personalAccessToken: "pat-123" });
  });

  it("getById excludes credentials", () => {
    const connector = store.create({
      workspaceId: "default",
      type: "slack",
      name: "S",
      credentials: { token: "secret" },
    });
    const fetched = store.getById(connector.id);
    expect(fetched).not.toBeNull();
    expect(fetched).not.toHaveProperty("credentials");
  });

  it("list returns connectors for workspace", () => {
    store.create({ workspaceId: "default", type: "slack", name: "S1", credentials: {} });
    store.create({ workspaceId: "default", type: "jira", name: "J1", credentials: {} });
    expect(store.list("default")).toHaveLength(2);
    expect(store.list()).toHaveLength(2);
  });

  it("update changes fields", () => {
    const c = store.create({ workspaceId: "default", type: "slack", name: "Old", credentials: {} });
    const updated = store.update(c.id, { name: "New", status: "paused" });
    expect(updated!.name).toBe("New");
    expect(updated!.status).toBe("paused");
  });

  it("update changes credentials", () => {
    const c = store.create({ workspaceId: "default", type: "jira", name: "J", credentials: { old: true } });
    store.update(c.id, { credentials: { new: true } });
    const creds = store.getCredentials(c.id);
    expect(creds).toEqual({ new: true });
  });

  it("delete removes connector", () => {
    const c = store.create({ workspaceId: "default", type: "slack", name: "S", credentials: {} });
    expect(store.delete(c.id)).toBe(true);
    expect(store.getById(c.id)).toBeNull();
  });

  it("createSyncLog and getSyncHistory", () => {
    const c = store.create({ workspaceId: "default", type: "slack", name: "S", credentials: {} });
    const log = store.createSyncLog({ connectorId: c.id, status: "running" });
    expect(log.id).toBeTruthy();
    expect(log.status).toBe("running");
    expect(log.connectorId).toBe(c.id);

    const history = store.getSyncHistory(c.id);
    expect(history).toHaveLength(1);
  });

  it("updateSyncLog updates fields", () => {
    const c = store.create({ workspaceId: "default", type: "slack", name: "S", credentials: {} });
    const log = store.createSyncLog({ connectorId: c.id, status: "running" });

    const updated = store.updateSyncLog(log.id, {
      status: "success",
      itemsFetched: 10,
      itemsCreated: 5,
      itemsUpdated: 2,
      completedAt: new Date().toISOString(),
    });
    expect(updated!.status).toBe("success");
    expect(updated!.itemsFetched).toBe(10);
    expect(updated!.itemsCreated).toBe(5);
  });

  it("cascade deletes sync logs when connector is deleted", () => {
    const c = store.create({ workspaceId: "default", type: "slack", name: "S", credentials: {} });
    store.createSyncLog({ connectorId: c.id, status: "success" });
    store.createSyncLog({ connectorId: c.id, status: "success" });
    store.delete(c.id);
    const logs = db.getDb().prepare("SELECT * FROM connector_sync_log WHERE connector_id = ?").all(c.id);
    expect(logs).toHaveLength(0);
  });
});
