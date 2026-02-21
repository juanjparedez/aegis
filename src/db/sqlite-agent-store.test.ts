import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { randomBytes } from "crypto";
import { AegisDatabase } from "./database.js";
import { SqliteAgentStore } from "./sqlite-agent-store.js";

const TEST_KEY = randomBytes(32);

describe("SqliteAgentStore", () => {
  let db: AegisDatabase;
  let store: SqliteAgentStore;

  beforeEach(() => {
    db = new AegisDatabase({ path: ":memory:" });
    store = new SqliteAgentStore(db, TEST_KEY);
  });

  afterEach(() => {
    db.close();
  });

  // Sessions

  it("creates a session with defaults", () => {
    const session = store.createSession({ workspaceId: "default", name: "Test Agent" });
    expect(session.id).toBeTruthy();
    expect(session.name).toBe("Test Agent");
    expect(session.status).toBe("planning");
    expect(session.llm).toBe("claude");
    expect(session.workspaceId).toBe("default");
    expect(session.projectId).toBeNull();
    expect(session.taskId).toBeNull();
  });

  it("creates a session with all fields", () => {
    const session = store.createSession({
      workspaceId: "default",
      name: "Full Agent",
      llm: "gemini",
    });
    expect(session.llm).toBe("gemini");
  });

  it("getSession returns null for unknown", () => {
    expect(store.getSession("nonexistent")).toBeNull();
  });

  it("updateSession changes status", () => {
    const session = store.createSession({ workspaceId: "default", name: "A" });
    const updated = store.updateSession(session.id, { status: "executing" });
    expect(updated!.status).toBe("executing");
  });

  it("updateSession encrypts plan and context", () => {
    const session = store.createSession({ workspaceId: "default", name: "A" });
    store.updateSession(session.id, {
      plan: { steps: ["step1"] },
      context: { files: ["main.ts"] },
    });
    const fetched = store.getSession(session.id)!;
    expect(fetched.plan).toEqual({ steps: ["step1"] });
    expect(fetched.context).toEqual({ files: ["main.ts"] });

    // Verify encryption in DB
    const raw = db.getDb().prepare("SELECT plan, context FROM agent_sessions WHERE id = ?").get(session.id) as { plan: string; context: string };
    expect(raw.plan).not.toContain("step1");
    expect(raw.context).not.toContain("main.ts");
  });

  it("listSessions filters by workspace", () => {
    store.createSession({ workspaceId: "default", name: "A" });
    const all = store.listSessions({ workspaceId: "default" });
    expect(all).toHaveLength(1);
    const none = store.listSessions({ workspaceId: "other" });
    expect(none).toHaveLength(0);
  });

  it("listSessions filters by status", () => {
    store.createSession({ workspaceId: "default", name: "A" });
    const s2 = store.createSession({ workspaceId: "default", name: "B" });
    store.updateSession(s2.id, { status: "completed" });
    const planning = store.listSessions({ status: "planning" });
    expect(planning).toHaveLength(1);
    expect(planning[0].name).toBe("A");
  });

  it("deleteSession removes session", () => {
    const session = store.createSession({ workspaceId: "default", name: "A" });
    expect(store.deleteSession(session.id)).toBe(true);
    expect(store.getSession(session.id)).toBeNull();
  });

  // Steps

  it("creates a step", () => {
    const session = store.createSession({ workspaceId: "default", name: "A" });
    const step = store.createStep({
      sessionId: session.id,
      seq: 1,
      type: "read_file",
      description: "Read main.ts",
      input: { path: "main.ts" },
    });
    expect(step.id).toBeTruthy();
    expect(step.seq).toBe(1);
    expect(step.type).toBe("read_file");
    expect(step.status).toBe("pending");
    expect(step.requiresApproval).toBe(false);
    expect(step.input).toEqual({ path: "main.ts" });
  });

  it("creates a step requiring approval", () => {
    const session = store.createSession({ workspaceId: "default", name: "A" });
    const step = store.createStep({
      sessionId: session.id,
      seq: 1,
      type: "run_command",
      description: "npm install",
      requiresApproval: true,
    });
    expect(step.requiresApproval).toBe(true);
  });

  it("listSteps returns steps in order", () => {
    const session = store.createSession({ workspaceId: "default", name: "A" });
    store.createStep({ sessionId: session.id, seq: 2, type: "analyze", description: "Step 2" });
    store.createStep({ sessionId: session.id, seq: 1, type: "search", description: "Step 1" });
    const steps = store.listSteps(session.id);
    expect(steps).toHaveLength(2);
    expect(steps[0].seq).toBe(1);
    expect(steps[1].seq).toBe(2);
  });

  it("updateStep changes status and output", () => {
    const session = store.createSession({ workspaceId: "default", name: "A" });
    const step = store.createStep({ sessionId: session.id, seq: 1, type: "search", description: "S" });
    const updated = store.updateStep(step.id, {
      status: "completed",
      output: { results: ["file1.ts"] },
      executedAt: new Date().toISOString(),
    });
    expect(updated!.status).toBe("completed");
    expect(updated!.output).toEqual({ results: ["file1.ts"] });
    expect(updated!.executedAt).toBeTruthy();
  });

  it("input and output are encrypted in DB", () => {
    const session = store.createSession({ workspaceId: "default", name: "A" });
    const step = store.createStep({
      sessionId: session.id,
      seq: 1,
      type: "read_file",
      description: "R",
      input: { secret: "data" },
    });
    store.updateStep(step.id, { output: { content: "secret content" } });

    const raw = db.getDb().prepare("SELECT input, output FROM agent_steps WHERE id = ?").get(step.id) as { input: string; output: string };
    expect(raw.input).not.toContain("secret");
    expect(raw.output).not.toContain("secret content");

    const fetched = store.getStep(step.id)!;
    expect(fetched.input).toEqual({ secret: "data" });
    expect(fetched.output).toEqual({ content: "secret content" });
  });

  it("getPendingApprovalSteps returns only pending + requiresApproval", () => {
    const session = store.createSession({ workspaceId: "default", name: "A" });
    store.createStep({ sessionId: session.id, seq: 1, type: "read_file", description: "Auto", requiresApproval: false });
    store.createStep({ sessionId: session.id, seq: 2, type: "run_command", description: "Manual", requiresApproval: true });
    store.createStep({ sessionId: session.id, seq: 3, type: "suggest_edit", description: "Manual 2", requiresApproval: true });

    const pending = store.getPendingApprovalSteps(session.id);
    expect(pending).toHaveLength(2);
    expect(pending[0].description).toBe("Manual");
    expect(pending[1].description).toBe("Manual 2");
  });

  it("cascade deletes steps when session is deleted", () => {
    const session = store.createSession({ workspaceId: "default", name: "A" });
    store.createStep({ sessionId: session.id, seq: 1, type: "search", description: "S" });
    store.createStep({ sessionId: session.id, seq: 2, type: "analyze", description: "A" });
    store.deleteSession(session.id);
    const steps = db.getDb().prepare("SELECT * FROM agent_steps WHERE session_id = ?").all(session.id);
    expect(steps).toHaveLength(0);
  });

  // Multi-project tests

  function createTestProject(id: string, name: string): void {
    db.getDb().prepare(
      "INSERT INTO projects (id, name, path, workspace_id) VALUES (?, ?, ?, 'default')"
    ).run(id, name, `/test/${name}`);
  }

  it("creates session with multiple projectIds", () => {
    createTestProject("proj-a", "Backend");
    createTestProject("proj-b", "Frontend");
    const session = store.createSession({
      workspaceId: "default",
      name: "Multi-project Agent",
      projectIds: ["proj-a", "proj-b"],
    });
    expect(session.projectIds).toEqual(["proj-a", "proj-b"]);
    expect(session.projectId).toBe("proj-a"); // backward compat
  });

  it("getSession returns projectIds from junction table", () => {
    createTestProject("proj-c", "API");
    createTestProject("proj-d", "Web");
    const session = store.createSession({
      workspaceId: "default",
      name: "Test",
      projectIds: ["proj-c", "proj-d"],
    });
    const fetched = store.getSession(session.id)!;
    expect(fetched.projectIds).toHaveLength(2);
    expect(fetched.projectIds).toContain("proj-c");
    expect(fetched.projectIds).toContain("proj-d");
  });

  it("listSessions with filter.projectId matches ANY linked project", () => {
    createTestProject("proj-e", "Lib");
    createTestProject("proj-f", "App");
    store.createSession({ workspaceId: "default", name: "S1", projectIds: ["proj-e"] });
    store.createSession({ workspaceId: "default", name: "S2", projectIds: ["proj-e", "proj-f"] });
    store.createSession({ workspaceId: "default", name: "S3", projectIds: ["proj-f"] });

    const forE = store.listSessions({ projectId: "proj-e" });
    expect(forE.map((s) => s.name).sort()).toEqual(["S1", "S2"]);

    const forF = store.listSessions({ projectId: "proj-f" });
    expect(forF.map((s) => s.name).sort()).toEqual(["S2", "S3"]);
  });

  it("delete session cascades junction rows", () => {
    createTestProject("proj-g", "Temp");
    const session = store.createSession({
      workspaceId: "default",
      name: "Cascade test",
      projectIds: ["proj-g"],
    });
    store.deleteSession(session.id);
    const rows = db.getDb().prepare(
      "SELECT * FROM agent_session_projects WHERE session_id = ?"
    ).all(session.id);
    expect(rows).toHaveLength(0);
  });

  it("session without projectIds has empty array", () => {
    const session = store.createSession({ workspaceId: "default", name: "No projects" });
    expect(session.projectIds).toEqual([]);
    expect(session.projectId).toBeNull();
  });
});
