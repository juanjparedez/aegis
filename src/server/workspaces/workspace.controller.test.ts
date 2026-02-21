import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { Test } from "@nestjs/testing";
import type { INestApplication } from "@nestjs/common";
import { WorkspaceController } from "./workspace.controller.js";
import { WorkspaceService } from "./workspace.service.js";
import { DATABASE_TOKEN, PROJECT_TOKEN, WORKSPACE_TOKEN, WORKSPACE_SETTINGS_TOKEN } from "../../db/db.module.js";
import { AegisDatabase } from "../../db/database.js";
import { SqliteProjectStore } from "../../db/sqlite-project-store.js";
import { SqliteWorkspaceStore } from "../../db/sqlite-workspace-store.js";
import { SqliteWorkspaceSettingsStore } from "../../db/sqlite-workspace-settings-store.js";

async function createApp(): Promise<INestApplication> {
  const database = new AegisDatabase({ path: ":memory:" });
  const projectStore = new SqliteProjectStore(database);
  const workspaceStore = new SqliteWorkspaceStore(database);
  const settingsStore = new SqliteWorkspaceSettingsStore(database);

  const moduleRef = await Test.createTestingModule({
    controllers: [WorkspaceController],
    providers: [
      { provide: DATABASE_TOKEN, useValue: database },
      { provide: PROJECT_TOKEN, useValue: projectStore },
      { provide: WORKSPACE_TOKEN, useValue: workspaceStore },
      { provide: WORKSPACE_SETTINGS_TOKEN, useValue: settingsStore },
      WorkspaceService,
    ],
  }).compile();
  const app = moduleRef.createNestApplication();
  await app.init();
  return app;
}

describe("WorkspaceController API", () => {
  let app: INestApplication;
  let baseUrl: string;

  beforeAll(async () => {
    app = await createApp();
    await app.listen(0);
    const url = await app.getUrl();
    baseUrl = url.replace("[::1]", "localhost");
  });

  afterAll(async () => {
    await app?.close();
  });

  it("GET /api/workspaces returns default workspace", async () => {
    const res = await fetch(`${baseUrl}/api/workspaces`);
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data).toHaveLength(1);
    expect(data[0].id).toBe("default");
    expect(data[0].isDefault).toBe(true);
  });

  it("POST /api/workspaces creates a workspace", async () => {
    const res = await fetch(`${baseUrl}/api/workspaces`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Work", description: "Work projects", color: "#ff0000" }),
    });
    expect(res.status).toBe(201);
    const data = await res.json();
    expect(data.name).toBe("Work");
    expect(data.color).toBe("#ff0000");
    expect(data.isDefault).toBe(false);
  });

  it("POST /api/workspaces rejects missing name", async () => {
    const res = await fetch(`${baseUrl}/api/workspaces`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ description: "no name" }),
    });
    expect(res.status).toBe(400);
  });

  it("GET /api/workspaces/:id returns workspace", async () => {
    const res = await fetch(`${baseUrl}/api/workspaces/default`);
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.id).toBe("default");
  });

  it("GET /api/workspaces/:id returns 404 for unknown", async () => {
    const res = await fetch(`${baseUrl}/api/workspaces/nonexistent`);
    expect(res.status).toBe(404);
  });

  it("PATCH /api/workspaces/:id updates workspace", async () => {
    // Create one first
    const createRes = await fetch(`${baseUrl}/api/workspaces`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "ToUpdate" }),
    });
    const created = await createRes.json();

    const res = await fetch(`${baseUrl}/api/workspaces/${created.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Updated", color: "#00ff00" }),
    });
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.name).toBe("Updated");
    expect(data.color).toBe("#00ff00");
  });

  it("DELETE /api/workspaces/:id deletes non-default workspace", async () => {
    const createRes = await fetch(`${baseUrl}/api/workspaces`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "ToDelete" }),
    });
    const created = await createRes.json();

    const res = await fetch(`${baseUrl}/api/workspaces/${created.id}`, { method: "DELETE" });
    expect(res.status).toBe(200);

    const getRes = await fetch(`${baseUrl}/api/workspaces/${created.id}`);
    expect(getRes.status).toBe(404);
  });

  it("DELETE /api/workspaces/default returns 400", async () => {
    const res = await fetch(`${baseUrl}/api/workspaces/default`, { method: "DELETE" });
    expect(res.status).toBe(400);
  });

  it("GET /api/workspaces/:id/projects returns workspace projects", async () => {
    const res = await fetch(`${baseUrl}/api/workspaces/default/projects`);
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(Array.isArray(data)).toBe(true);
  });
});
