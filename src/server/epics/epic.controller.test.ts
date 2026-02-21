import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { Test } from "@nestjs/testing";
import type { INestApplication } from "@nestjs/common";
import { EpicController } from "./epic.controller.js";
import { EpicService } from "./epic.service.js";
import { TaskController } from "../tasks/task.controller.js";
import { TaskService } from "../tasks/task.service.js";
import { HealthController } from "../health/health.controller.js";
import { LLMController } from "../llm/llm.controller.js";
import { BriefingController } from "../briefing/briefing.controller.js";
import { BriefingService } from "../briefing/briefing.service.js";
import { GitController } from "../git/git.controller.js";
import { GitService } from "../git/git.service.js";
import { DATABASE_TOKEN, HISTORY_TOKEN, AUDITOR_TOKEN, TASK_TOKEN, PROJECT_TOKEN, EPIC_TOKEN } from "../../db/db.module.js";
import { AegisDatabase } from "../../db/database.js";
import { SqliteHistory } from "../../db/sqlite-history.js";
import { SqliteAuditor } from "../../db/sqlite-auditor.js";
import { SqliteTaskStore } from "../../db/sqlite-task-store.js";
import { SqliteEpicStore } from "../../db/sqlite-epic-store.js";
import { SqliteProjectStore } from "../../db/sqlite-project-store.js";
import { FileSystemService } from "../filesystem/filesystem.service.js";
import { randomBytes } from "crypto";

const savedEnv: Record<string, string | undefined> = {};

beforeAll(() => {
  for (const key of ["ANTHROPIC_API_KEY", "GEMINI_API_KEY", "OPENAI_API_KEY", "XAI_API_KEY"]) {
    savedEnv[key] = process.env[key];
    process.env[key] = "test-dummy-key";
  }
});

afterAll(() => {
  for (const [key, val] of Object.entries(savedEnv)) {
    if (val === undefined) delete process.env[key];
    else process.env[key] = val;
  }
});

const TEST_KEY = randomBytes(32);

async function createApp(): Promise<INestApplication> {
  const database = new AegisDatabase({ path: ":memory:" });
  const projectStore = new SqliteProjectStore(database);
  const moduleRef = await Test.createTestingModule({
    controllers: [HealthController, LLMController, BriefingController, TaskController, EpicController, GitController],
    providers: [
      { provide: DATABASE_TOKEN, useValue: database },
      { provide: HISTORY_TOKEN, useValue: new SqliteHistory(database, TEST_KEY) },
      { provide: AUDITOR_TOKEN, useValue: new SqliteAuditor(database) },
      { provide: TASK_TOKEN, useValue: new SqliteTaskStore(database, TEST_KEY) },
      { provide: EPIC_TOKEN, useValue: new SqliteEpicStore(database, TEST_KEY) },
      { provide: PROJECT_TOKEN, useValue: projectStore },
      {
        provide: FileSystemService,
        useValue: {
          listFiles: async () => [],
          readFile: async () => "",
          writeFile: async () => undefined,
        },
      },
      BriefingService,
      TaskService,
      EpicService,
      GitService,
    ],
  }).compile();
  const app = moduleRef.createNestApplication();
  await app.init();
  return app;
}

describe("EpicController API", () => {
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

  describe("POST /api/epics", () => {
    it("creates an epic", async () => {
      const res = await fetch(`${baseUrl}/api/epics`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "Test epic", description: "A test epic" }),
      });
      expect(res.status).toBe(201);
      const body = await res.json();
      expect(body.id).toBeTruthy();
      expect(body.title).toBe("Test epic");
      expect(body.status).toBe("open");
      expect(body.priority).toBe("medium");
    });

    it("validates required fields", async () => {
      const res = await fetch(`${baseUrl}/api/epics`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "" }),
      });
      expect(res.status).toBe(400);
    });
  });

  describe("GET /api/epics", () => {
    it("returns epic list", async () => {
      const res = await fetch(`${baseUrl}/api/epics`);
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(Array.isArray(body)).toBe(true);
      expect(body.length).toBeGreaterThan(0);
    });
  });

  describe("GET /api/epics/:id", () => {
    it("returns 404 for unknown epic", async () => {
      const res = await fetch(`${baseUrl}/api/epics/nonexistent`);
      expect(res.status).toBe(404);
    });
  });

  describe("PATCH /api/epics/:id", () => {
    it("updates an epic", async () => {
      const createRes = await fetch(`${baseUrl}/api/epics`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "Before", description: "desc" }),
      });
      const created = await createRes.json();

      const res = await fetch(`${baseUrl}/api/epics/${created.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "After", status: "in_progress" }),
      });
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.title).toBe("After");
      expect(body.status).toBe("in_progress");
    });
  });

  describe("DELETE /api/epics/:id", () => {
    it("deletes an epic", async () => {
      const createRes = await fetch(`${baseUrl}/api/epics`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "Delete me", description: "desc" }),
      });
      const created = await createRes.json();

      const res = await fetch(`${baseUrl}/api/epics/${created.id}`, { method: "DELETE" });
      expect(res.status).toBe(200);

      const getRes = await fetch(`${baseUrl}/api/epics/${created.id}`);
      expect(getRes.status).toBe(404);
    });
  });

  describe("GET /api/epics/:id/progress", () => {
    it("returns progress counts", async () => {
      const epicRes = await fetch(`${baseUrl}/api/epics`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "Progress epic", description: "desc" }),
      });
      const epic = await epicRes.json();

      // Create tasks linked to epic
      await fetch(`${baseUrl}/api/tasks`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "T1", description: "d", epicId: epic.id }),
      });
      await fetch(`${baseUrl}/api/tasks`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "T2", description: "d", epicId: epic.id, status: "done" }),
      });

      const res = await fetch(`${baseUrl}/api/epics/${epic.id}/progress`);
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.total).toBe(2);
      expect(body.pending).toBe(1);
      expect(body.done).toBe(1);
    });
  });

  describe("GET /api/epics/:id/tasks", () => {
    it("returns tasks for epic", async () => {
      const epicRes = await fetch(`${baseUrl}/api/epics`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "Task epic", description: "desc" }),
      });
      const epic = await epicRes.json();

      await fetch(`${baseUrl}/api/tasks`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "Linked task", description: "d", epicId: epic.id }),
      });

      const res = await fetch(`${baseUrl}/api/epics/${epic.id}/tasks`);
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(Array.isArray(body)).toBe(true);
      expect(body.length).toBe(1);
      expect(body[0].title).toBe("Linked task");
    });
  });
});
