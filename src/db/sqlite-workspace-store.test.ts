import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { AegisDatabase } from "./database.js";
import { SqliteWorkspaceStore } from "./sqlite-workspace-store.js";

describe("SqliteWorkspaceStore", () => {
  let db: AegisDatabase;
  let store: SqliteWorkspaceStore;

  beforeEach(() => {
    db = new AegisDatabase({ path: ":memory:" });
    store = new SqliteWorkspaceStore(db);
  });

  afterEach(() => {
    db.close();
  });

  it("default workspace exists after migration", () => {
    const workspaces = store.list();
    expect(workspaces).toHaveLength(1);
    expect(workspaces[0].id).toBe("default");
    expect(workspaces[0].name).toBe("Personal");
    expect(workspaces[0].isDefault).toBe(true);
  });

  it("getDefault returns the default workspace", () => {
    const ws = store.getDefault();
    expect(ws).not.toBeNull();
    expect(ws!.id).toBe("default");
    expect(ws!.isDefault).toBe(true);
  });

  it("creates a workspace with defaults", () => {
    const ws = store.create({ name: "Work" });
    expect(ws.id).toBeTruthy();
    expect(ws.name).toBe("Work");
    expect(ws.description).toBeNull();
    expect(ws.icon).toBeNull();
    expect(ws.color).toBe("#1890ff");
    expect(ws.isDefault).toBe(false);
    expect(ws.createdAt).toBeTruthy();
  });

  it("creates a workspace with all fields", () => {
    const ws = store.create({
      name: "Hobby",
      description: "Side projects",
      icon: "rocket",
      color: "#ff4500",
    });
    expect(ws.name).toBe("Hobby");
    expect(ws.description).toBe("Side projects");
    expect(ws.icon).toBe("rocket");
    expect(ws.color).toBe("#ff4500");
  });

  it("getById returns null for unknown id", () => {
    expect(store.getById("nonexistent")).toBeNull();
  });

  it("getById returns workspace", () => {
    const created = store.create({ name: "Test" });
    const ws = store.getById(created.id);
    expect(ws).not.toBeNull();
    expect(ws!.name).toBe("Test");
  });

  it("list returns all workspaces sorted default first", () => {
    store.create({ name: "Alpha" });
    store.create({ name: "Beta" });
    const all = store.list();
    expect(all).toHaveLength(3);
    expect(all[0].isDefault).toBe(true);
  });

  it("update changes name", () => {
    const ws = store.create({ name: "Old" });
    const updated = store.update(ws.id, { name: "New" });
    expect(updated!.name).toBe("New");
  });

  it("update changes multiple fields", () => {
    const ws = store.create({ name: "W" });
    const updated = store.update(ws.id, {
      name: "Updated",
      description: "desc",
      icon: "star",
      color: "#00ff00",
    });
    expect(updated!.name).toBe("Updated");
    expect(updated!.description).toBe("desc");
    expect(updated!.icon).toBe("star");
    expect(updated!.color).toBe("#00ff00");
  });

  it("update returns null for unknown id", () => {
    expect(store.update("nonexistent", { name: "X" })).toBeNull();
  });

  it("delete removes workspace", () => {
    const ws = store.create({ name: "ToDelete" });
    expect(store.delete(ws.id)).toBe(true);
    expect(store.getById(ws.id)).toBeNull();
  });

  it("delete returns false for unknown id", () => {
    expect(store.delete("nonexistent")).toBe(false);
  });

  it("cannot delete default workspace", () => {
    expect(store.delete("default")).toBe(false);
    expect(store.getById("default")).not.toBeNull();
  });
});
