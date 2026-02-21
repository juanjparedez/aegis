import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { randomBytes } from "crypto";
import { AegisDatabase } from "./database.js";
import { SqliteEpicStore } from "./sqlite-epic-store.js";
import { SqliteProjectStore } from "./sqlite-project-store.js";

const TEST_KEY = randomBytes(32);

describe("SqliteEpicStore", () => {
  let db: AegisDatabase;
  let store: SqliteEpicStore;
  let projectStore: SqliteProjectStore;

  beforeEach(() => {
    db = new AegisDatabase({ path: ":memory:" });
    store = new SqliteEpicStore(db, TEST_KEY);
    projectStore = new SqliteProjectStore(db);
  });

  afterEach(() => {
    db.close();
  });

  it("creates an epic with defaults", () => {
    const epic = store.create({ title: "Epic 1", description: "Description" });
    expect(epic.id).toBeTruthy();
    expect(epic.title).toBe("Epic 1");
    expect(epic.description).toBe("Description");
    expect(epic.status).toBe("open");
    expect(epic.priority).toBe("medium");
    expect(epic.color).toBe("#1890ff");
    expect(epic.label).toBeNull();
    expect(epic.projectIds).toEqual([]);
    expect(epic.createdAt).toBeTruthy();
  });

  it("creates an epic with all fields", () => {
    const epic = store.create({
      title: "Full epic",
      description: "Full desc",
      status: "in_progress",
      priority: "urgent",
      color: "#ff0000",
      label: "Q1",
    });
    expect(epic.status).toBe("in_progress");
    expect(epic.priority).toBe("urgent");
    expect(epic.color).toBe("#ff0000");
    expect(epic.label).toBe("Q1");
  });

  it("getById returns null for unknown id", () => {
    expect(store.getById("nonexistent")).toBeNull();
  });

  it("getById returns decrypted epic", () => {
    const created = store.create({ title: "Secret", description: "classified" });
    const epic = store.getById(created.id);
    expect(epic).not.toBeNull();
    expect(epic!.description).toBe("classified");
  });

  it("description is encrypted in database", () => {
    const epic = store.create({ title: "E", description: "super secret epic" });
    const row = db.getDb().prepare("SELECT description FROM epics WHERE id = ?").get(epic.id) as { description: string };
    expect(row.description).not.toBe("super secret epic");
    expect(store.getById(epic.id)!.description).toBe("super secret epic");
  });

  it("list returns all epics", () => {
    store.create({ title: "E1", description: "d1" });
    store.create({ title: "E2", description: "d2" });
    store.create({ title: "E3", description: "d3" });
    expect(store.list()).toHaveLength(3);
  });

  it("list filters by status", () => {
    store.create({ title: "Open", description: "d1" });
    store.create({ title: "Done", description: "d2", status: "done" });
    const open = store.list({ status: "open" });
    expect(open).toHaveLength(1);
    expect(open[0].title).toBe("Open");
  });

  it("list filters by priority", () => {
    store.create({ title: "Low", description: "d1", priority: "low" });
    store.create({ title: "High", description: "d2", priority: "high" });
    const high = store.list({ priority: "high" });
    expect(high).toHaveLength(1);
    expect(high[0].title).toBe("High");
  });

  it("update changes title", () => {
    const epic = store.create({ title: "Old", description: "d" });
    const updated = store.update(epic.id, { title: "New" });
    expect(updated!.title).toBe("New");
  });

  it("update changes status and re-encrypts description", () => {
    const epic = store.create({ title: "E", description: "original" });
    store.update(epic.id, { description: "modified", status: "done" });
    const fetched = store.getById(epic.id);
    expect(fetched!.description).toBe("modified");
    expect(fetched!.status).toBe("done");
  });

  it("update returns null for unknown id", () => {
    expect(store.update("nonexistent", { title: "X" })).toBeNull();
  });

  it("delete removes epic", () => {
    const epic = store.create({ title: "E", description: "d" });
    expect(store.delete(epic.id)).toBe(true);
    expect(store.getById(epic.id)).toBeNull();
  });

  it("delete returns false for unknown id", () => {
    expect(store.delete("nonexistent")).toBe(false);
  });

  it("links projects to epic on create", () => {
    const p1 = projectStore.create({ name: "P1", path: "/p1" });
    const p2 = projectStore.create({ name: "P2", path: "/p2" });
    const epic = store.create({ title: "E", description: "d", projectIds: [p1.id, p2.id] });
    expect(epic.projectIds).toHaveLength(2);
    expect(epic.projectIds).toContain(p1.id);
    expect(epic.projectIds).toContain(p2.id);
  });

  it("updates project links", () => {
    const p1 = projectStore.create({ name: "P1", path: "/p1" });
    const p2 = projectStore.create({ name: "P2", path: "/p2" });
    const epic = store.create({ title: "E", description: "d", projectIds: [p1.id] });
    expect(epic.projectIds).toHaveLength(1);

    const updated = store.update(epic.id, { projectIds: [p1.id, p2.id] });
    expect(updated!.projectIds).toHaveLength(2);

    const cleared = store.update(epic.id, { projectIds: [] });
    expect(cleared!.projectIds).toHaveLength(0);
  });

  it("filters by projectId", () => {
    const p1 = projectStore.create({ name: "P1", path: "/p1" });
    const p2 = projectStore.create({ name: "P2", path: "/p2" });
    store.create({ title: "E1", description: "d1", projectIds: [p1.id] });
    store.create({ title: "E2", description: "d2", projectIds: [p2.id] });
    store.create({ title: "E3", description: "d3" });

    const filtered = store.list({ projectId: p1.id });
    expect(filtered).toHaveLength(1);
    expect(filtered[0].title).toBe("E1");
  });

  it("cascade deletes epic_projects when epic is deleted", () => {
    const p1 = projectStore.create({ name: "P1", path: "/p1" });
    const epic = store.create({ title: "E", description: "d", projectIds: [p1.id] });
    store.delete(epic.id);
    const links = db.getDb().prepare("SELECT * FROM epic_projects WHERE epic_id = ?").all(epic.id);
    expect(links).toHaveLength(0);
  });
});
