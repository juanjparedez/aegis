import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { Test } from "@nestjs/testing";
import type { INestApplication } from "@nestjs/common";
import { HealthController } from "../health/health.controller.js";
import { LLMController } from "../llm/llm.controller.js";
import { BriefingController } from "../briefing/briefing.controller.js";
import { BriefingService } from "../briefing/briefing.service.js";
import { TaskController } from "./task.controller.js";
import { TaskService } from "./task.service.js";
import { EpicController } from "../epics/epic.controller.js";
import { EpicService } from "../epics/epic.service.js";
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

describe("TaskController API", () => {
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

  describe("POST /api/tasks", () => {
    it("creates a task", async () => {
      const res = await fetch(`${baseUrl}/api/tasks`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "Test task", description: "A test" }),
      });
      expect(res.status).toBe(201);
      const body = await res.json();
      expect(body.id).toBeTruthy();
      expect(body.title).toBe("Test task");
      expect(body.description).toBe("A test");
      expect(body.status).toBe("pending");
      expect(body.priority).toBe("medium");
    });

    it("validates required fields", async () => {
      const res = await fetch(`${baseUrl}/api/tasks`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "" }),
      });
      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toContain("requeridos");
    });
  });

  describe("GET /api/tasks", () => {
    it("returns task list", async () => {
      const res = await fetch(`${baseUrl}/api/tasks`);
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(Array.isArray(body)).toBe(true);
      expect(body.length).toBeGreaterThan(0);
    });

    it("filters by status", async () => {
      // Create a done task
      await fetch(`${baseUrl}/api/tasks`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "Done task", description: "d", status: "done" }),
      });

      const res = await fetch(`${baseUrl}/api/tasks?status=done`);
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.every((t: { status: string }) => t.status === "done")).toBe(true);
    });
  });

  describe("GET /api/tasks/:id", () => {
    it("returns a task by id", async () => {
      const createRes = await fetch(`${baseUrl}/api/tasks`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "Fetch me", description: "desc" }),
      });
      const created = await createRes.json();

      const res = await fetch(`${baseUrl}/api/tasks/${created.id}`);
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.title).toBe("Fetch me");
    });

    it("returns 404 for unknown task", async () => {
      const res = await fetch(`${baseUrl}/api/tasks/nonexistent`);
      expect(res.status).toBe(404);
      const body = await res.json();
      expect(body.error).toContain("no encontrada");
    });
  });

  describe("PATCH /api/tasks/:id", () => {
    it("updates a task", async () => {
      const createRes = await fetch(`${baseUrl}/api/tasks`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "Before", description: "desc" }),
      });
      const created = await createRes.json();

      const res = await fetch(`${baseUrl}/api/tasks/${created.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "After", status: "in_progress" }),
      });
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.title).toBe("After");
      expect(body.status).toBe("in_progress");
    });

    it("returns 404 for unknown task", async () => {
      const res = await fetch(`${baseUrl}/api/tasks/nonexistent`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "X" }),
      });
      expect(res.status).toBe(404);
    });
  });

  describe("DELETE /api/tasks/:id", () => {
    it("deletes a task", async () => {
      const createRes = await fetch(`${baseUrl}/api/tasks`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "Delete me", description: "desc" }),
      });
      const created = await createRes.json();

      const res = await fetch(`${baseUrl}/api/tasks/${created.id}`, { method: "DELETE" });
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.deleted).toBe(true);

      // Verify it's gone
      const getRes = await fetch(`${baseUrl}/api/tasks/${created.id}`);
      expect(getRes.status).toBe(404);
    });

    it("returns 404 for unknown task", async () => {
      const res = await fetch(`${baseUrl}/api/tasks/nonexistent`, { method: "DELETE" });
      expect(res.status).toBe(404);
    });
  });

  describe("POST /api/tasks/:id/assist", () => {
    it("returns 404 for unknown task", { timeout: 15000 }, async () => {
      const res = await fetch(`${baseUrl}/api/tasks/nonexistent/assist`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ llm: "claude" }),
      });
      expect(res.status).toBe(404);
      const body = await res.json();
      expect(body.error).toContain("no encontrada");
    });
  });

  describe("POST /api/tasks/:id/reorder", () => {
    it("reorders a task", async () => {
      const createRes = await fetch(`${baseUrl}/api/tasks`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "Reorder me", description: "desc" }),
      });
      const created = await createRes.json();

      const res = await fetch(`${baseUrl}/api/tasks/${created.id}/reorder`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "in_progress", position: 5 }),
      });
      expect(res.status).toBe(201);
      const body = await res.json();
      expect(body.status).toBe("in_progress");
      expect(body.position).toBe(5);
    });
  });

  describe("GET /api/tasks/:id/subtasks", () => {
    it("returns subtasks", async () => {
      const parentRes = await fetch(`${baseUrl}/api/tasks`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "Parent", description: "desc" }),
      });
      const parent = await parentRes.json();

      await fetch(`${baseUrl}/api/tasks`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "Child", description: "desc", parentId: parent.id }),
      });

      const res = await fetch(`${baseUrl}/api/tasks/${parent.id}/subtasks`);
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(Array.isArray(body)).toBe(true);
      expect(body.length).toBe(1);
      expect(body[0].title).toBe("Child");
    });
  });

  describe("POST /api/tasks with v5 fields", () => {
    it("creates a task with epicId and gitBranch", async () => {
      // Create an epic first
      const epicRes = await fetch(`${baseUrl}/api/epics`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "Epic", description: "desc" }),
      });
      const epic = await epicRes.json();

      const res = await fetch(`${baseUrl}/api/tasks`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: "V5 task",
          description: "desc",
          epicId: epic.id,
          gitBranch: "feature/test",
        }),
      });
      expect(res.status).toBe(201);
      const body = await res.json();
      expect(body.epicId).toBe(epic.id);
      expect(body.gitBranch).toBe("feature/test");
    });
  });
});
