import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { randomBytes } from "crypto";
import { AegisDatabase } from "./database.js";
import { SqliteTaskStore } from "./sqlite-task-store.js";
import { SqliteProjectStore } from "./sqlite-project-store.js";
import { SqliteEpicStore } from "./sqlite-epic-store.js";

const TEST_KEY = randomBytes(32);

describe("SqliteTaskStore", () => {
  let db: AegisDatabase;
  let store: SqliteTaskStore;
  let projectStore: SqliteProjectStore;
  let epicStore: SqliteEpicStore;

  beforeEach(() => {
    db = new AegisDatabase({ path: ":memory:" });
    store = new SqliteTaskStore(db, TEST_KEY);
    projectStore = new SqliteProjectStore(db);
    epicStore = new SqliteEpicStore(db, TEST_KEY);
  });

  afterEach(() => {
    db.close();
  });

  it("creates a task with defaults", () => {
    const task = store.create({ title: "Test task", description: "Some description" });
    expect(task.id).toBeTruthy();
    expect(task.title).toBe("Test task");
    expect(task.description).toBe("Some description");
    expect(task.status).toBe("pending");
    expect(task.priority).toBe("medium");
    expect(task.source).toBe("manual");
    expect(task.category).toBeNull();
    expect(task.createdAt).toBeTruthy();
    expect(task.updatedAt).toBeTruthy();
  });

  it("creates a task with all fields", () => {
    const task = store.create({
      title: "Full task",
      description: "Full description",
      status: "in_progress",
      priority: "urgent",
      category: "backend",
      source: "jira",
      externalId: "PROJ-123",
      externalUrl: "https://jira.example.com/PROJ-123",
      dueDate: "2025-12-31",
    });
    expect(task.status).toBe("in_progress");
    expect(task.priority).toBe("urgent");
    expect(task.category).toBe("backend");
    expect(task.source).toBe("jira");
    expect(task.externalId).toBe("PROJ-123");
    expect(task.externalUrl).toBe("https://jira.example.com/PROJ-123");
    expect(task.dueDate).toBe("2025-12-31");
  });

  it("getById returns null for unknown id", () => {
    expect(store.getById("nonexistent")).toBeNull();
  });

  it("getById returns decrypted task", () => {
    const created = store.create({ title: "Secret", description: "classified info" });
    const task = store.getById(created.id);
    expect(task).not.toBeNull();
    expect(task!.description).toBe("classified info");
  });

  it("list returns all tasks", () => {
    store.create({ title: "Task 1", description: "d1" });
    store.create({ title: "Task 2", description: "d2" });
    store.create({ title: "Task 3", description: "d3" });
    expect(store.list()).toHaveLength(3);
  });

  it("list filters by status", () => {
    store.create({ title: "Pending", description: "d1" });
    store.create({ title: "Done", description: "d2", status: "done" });
    const pending = store.list({ status: "pending" });
    expect(pending).toHaveLength(1);
    expect(pending[0].title).toBe("Pending");
  });

  it("list filters by priority", () => {
    store.create({ title: "Low", description: "d1", priority: "low" });
    store.create({ title: "High", description: "d2", priority: "high" });
    const high = store.list({ priority: "high" });
    expect(high).toHaveLength(1);
    expect(high[0].title).toBe("High");
  });

  it("list filters by category", () => {
    store.create({ title: "Backend", description: "d1", category: "backend" });
    store.create({ title: "Frontend", description: "d2", category: "frontend" });
    const backend = store.list({ category: "backend" });
    expect(backend).toHaveLength(1);
    expect(backend[0].title).toBe("Backend");
  });

  it("update changes title", () => {
    const task = store.create({ title: "Old", description: "d" });
    const updated = store.update(task.id, { title: "New" });
    expect(updated!.title).toBe("New");
  });

  it("update changes status", () => {
    const task = store.create({ title: "T", description: "d" });
    const updated = store.update(task.id, { status: "done" });
    expect(updated!.status).toBe("done");
  });

  it("update re-encrypts description", () => {
    const task = store.create({ title: "T", description: "original" });
    store.update(task.id, { description: "modified" });

    const fetched = store.getById(task.id);
    expect(fetched!.description).toBe("modified");

    // Verify raw DB has encrypted data
    const row = db.getDb().prepare("SELECT description FROM tasks WHERE id = ?").get(task.id) as { description: string };
    expect(row.description).not.toBe("modified");
  });

  it("update returns null for unknown id", () => {
    expect(store.update("nonexistent", { title: "X" })).toBeNull();
  });

  it("delete removes task", () => {
    const task = store.create({ title: "T", description: "d" });
    expect(store.delete(task.id)).toBe(true);
    expect(store.getById(task.id)).toBeNull();
  });

  it("delete returns false for unknown id", () => {
    expect(store.delete("nonexistent")).toBe(false);
  });

  it("description is encrypted in database (raw SQL shows ciphertext)", () => {
    const task = store.create({ title: "T", description: "super secret description" });
    const row = db.getDb().prepare("SELECT description FROM tasks WHERE id = ?").get(task.id) as { description: string };
    expect(row.description).not.toBe("super secret description");
    // But via store it decrypts
    expect(store.getById(task.id)!.description).toBe("super secret description");
  });

  // === New v5 tests ===

  it("creates task with new v5 fields", () => {
    const task = store.create({
      title: "V5 task",
      description: "d",
      gitBranch: "feature/test",
      position: 5,
    });
    expect(task.gitBranch).toBe("feature/test");
    expect(task.position).toBe(5);
    expect(task.epicId).toBeNull();
    expect(task.parentId).toBeNull();
    expect(task.projectIds).toEqual([]);
  });

  it("creates task with epicId", () => {
    const epic = epicStore.create({ title: "Epic", description: "d" });
    const task = store.create({ title: "T", description: "d", epicId: epic.id });
    expect(task.epicId).toBe(epic.id);
  });

  it("creates subtask with parentId", () => {
    const parent = store.create({ title: "Parent", description: "d" });
    const child = store.create({ title: "Child", description: "d", parentId: parent.id });
    expect(child.parentId).toBe(parent.id);
  });

  it("listByEpic returns only tasks with given epicId", () => {
    const epic = epicStore.create({ title: "Epic", description: "d" });
    store.create({ title: "T1", description: "d", epicId: epic.id });
    store.create({ title: "T2", description: "d", epicId: epic.id });
    store.create({ title: "T3", description: "d" });
    expect(store.listByEpic(epic.id)).toHaveLength(2);
  });

  it("listSubtasks returns only children", () => {
    const parent = store.create({ title: "Parent", description: "d" });
    store.create({ title: "Sub1", description: "d", parentId: parent.id });
    store.create({ title: "Sub2", description: "d", parentId: parent.id });
    store.create({ title: "Other", description: "d" });
    expect(store.listSubtasks(parent.id)).toHaveLength(2);
  });

  it("reorder updates status and position", () => {
    const task = store.create({ title: "T", description: "d" });
    const reordered = store.reorder(task.id, "in_progress", 3);
    expect(reordered!.status).toBe("in_progress");
    expect(reordered!.position).toBe(3);
  });

  it("links and unlinks projects", () => {
    const p1 = projectStore.create({ name: "P1", path: "/p1" });
    const p2 = projectStore.create({ name: "P2", path: "/p2" });
    const task = store.create({ title: "T", description: "d" });

    store.linkProjects(task.id, [p1.id, p2.id]);
    const updated = store.getById(task.id)!;
    expect(updated.projectIds).toHaveLength(2);

    store.unlinkProject(task.id, p1.id);
    const after = store.getById(task.id)!;
    expect(after.projectIds).toHaveLength(1);
    expect(after.projectIds[0]).toBe(p2.id);
  });

  it("creates task with projectIds", () => {
    const p1 = projectStore.create({ name: "P1", path: "/p1" });
    const task = store.create({ title: "T", description: "d", projectIds: [p1.id] });
    expect(task.projectIds).toHaveLength(1);
    expect(task.projectIds[0]).toBe(p1.id);
  });

  it("cascade deletes subtasks when parent is deleted", () => {
    const parent = store.create({ title: "Parent", description: "d" });
    const child = store.create({ title: "Child", description: "d", parentId: parent.id });
    store.delete(parent.id);
    expect(store.getById(child.id)).toBeNull();
  });
});
