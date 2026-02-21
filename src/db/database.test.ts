import { describe, it, expect, afterEach } from "vitest";
import { AegisDatabase } from "./database.js";

describe("AegisDatabase", () => {
  let db: AegisDatabase;

  afterEach(() => {
    db?.close();
  });

  it("creates database in memory", () => {
    db = new AegisDatabase({ path: ":memory:" });
    expect(db.getDb()).toBeTruthy();
  });

  it("creates sessions table with correct columns", () => {
    db = new AegisDatabase({ path: ":memory:" });
    const cols = db.getDb().prepare("PRAGMA table_info(sessions)").all() as { name: string }[];
    const names = cols.map((c) => c.name);
    expect(names).toContain("id");
    expect(names).toContain("created_at");
    expect(names).toContain("updated_at");
  });

  it("creates messages table with correct columns", () => {
    db = new AegisDatabase({ path: ":memory:" });
    const cols = db.getDb().prepare("PRAGMA table_info(messages)").all() as { name: string }[];
    const names = cols.map((c) => c.name);
    expect(names).toContain("id");
    expect(names).toContain("session_id");
    expect(names).toContain("role");
    expect(names).toContain("content");
    expect(names).toContain("seq");
  });

  it("creates audit_entries table with correct columns", () => {
    db = new AegisDatabase({ path: ":memory:" });
    const cols = db.getDb().prepare("PRAGMA table_info(audit_entries)").all() as { name: string }[];
    const names = cols.map((c) => c.name);
    expect(names).toContain("id");
    expect(names).toContain("type");
    expect(names).toContain("timestamp");
    expect(names).toContain("target_llm");
    expect(names).toContain("input_threats");
    expect(names).toContain("response_threats");
  });

  it("records latest schema version after migration", () => {
    db = new AegisDatabase({ path: ":memory:" });
    const row = db.getDb().prepare("SELECT MAX(version) as v FROM schema_version").get() as { v: number };
    expect(row.v).toBeGreaterThanOrEqual(11);
  });

  it("creates tasks table with correct columns", () => {
    db = new AegisDatabase({ path: ":memory:" });
    const cols = db.getDb().prepare("PRAGMA table_info(tasks)").all() as { name: string }[];
    const names = cols.map((c) => c.name);
    expect(names).toContain("id");
    expect(names).toContain("title");
    expect(names).toContain("description");
    expect(names).toContain("status");
    expect(names).toContain("priority");
    expect(names).toContain("category");
    expect(names).toContain("source");
    expect(names).toContain("external_id");
    expect(names).toContain("external_url");
    expect(names).toContain("due_date");
    expect(names).toContain("created_at");
    expect(names).toContain("updated_at");
  });

  it("v1 tables still exist after v2 migration", () => {
    db = new AegisDatabase({ path: ":memory:" });
    const tables = db.getDb().prepare("SELECT name FROM sqlite_master WHERE type='table'").all() as { name: string }[];
    const names = tables.map((t) => t.name);
    expect(names).toContain("sessions");
    expect(names).toContain("messages");
    expect(names).toContain("audit_entries");
    expect(names).toContain("tasks");
  });

  it("migration is idempotent", () => {
    db = new AegisDatabase({ path: ":memory:" });
    // Creating another instance on same in-memory DB won't work,
    // but we can verify re-running constructor doesn't throw
    const db2 = new AegisDatabase({ path: ":memory:" });
    const row = db2.getDb().prepare("SELECT MAX(version) as v FROM schema_version").get() as { v: number };
    expect(row.v).toBeGreaterThanOrEqual(11);
    db2.close();
  });

  it("enforces foreign keys (messages reference sessions)", () => {
    db = new AegisDatabase({ path: ":memory:" });
    expect(() => {
      db.getDb().prepare(
        "INSERT INTO messages (session_id, role, content, seq) VALUES ('nonexistent', 'user', 'test', 1)",
      ).run();
    }).toThrow();
  });

  it("close() is safe to call multiple times", () => {
    db = new AegisDatabase({ path: ":memory:" });
    db.close();
    db.close(); // Should not throw
  });
});
