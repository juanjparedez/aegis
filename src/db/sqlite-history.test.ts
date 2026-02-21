import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { randomBytes } from "crypto";
import { AegisDatabase } from "./database.js";
import { SqliteHistory } from "./sqlite-history.js";

const TEST_KEY = randomBytes(32);

describe("SqliteHistory", () => {
  let db: AegisDatabase;
  let history: SqliteHistory;

  beforeEach(() => {
    db = new AegisDatabase({ path: ":memory:" });
    history = new SqliteHistory(db, TEST_KEY);
  });

  afterEach(() => {
    db.close();
  });

  it("creates a new session", () => {
    const sessionId = history.createSession();
    expect(sessionId).toBeTruthy();
    expect(history.getMessages(sessionId)).toEqual([]);
  });

  it("adds messages to a session", () => {
    const sid = history.createSession();
    history.addMessage(sid, "user", "hola");
    history.addMessage(sid, "assistant", "buenos días");

    const messages = history.getMessages(sid);
    expect(messages).toHaveLength(2);
    expect(messages[0]).toEqual({ role: "user", content: "hola" });
    expect(messages[1]).toEqual({ role: "assistant", content: "buenos días" });
  });

  it("isolates sessions", () => {
    const s1 = history.createSession();
    const s2 = history.createSession();

    history.addMessage(s1, "user", "session 1");
    history.addMessage(s2, "user", "session 2");

    expect(history.getMessages(s1)).toHaveLength(1);
    expect(history.getMessages(s2)).toHaveLength(1);
    expect(history.getMessages(s1)[0].content).toBe("session 1");
    expect(history.getMessages(s2)[0].content).toBe("session 2");
  });

  it("returns empty array for unknown session", () => {
    expect(history.getMessages("unknown")).toEqual([]);
  });

  it("clears a session", () => {
    const sid = history.createSession();
    history.addMessage(sid, "user", "test");
    history.clearSession(sid);
    expect(history.getMessages(sid)).toEqual([]);
  });

  it("enforces max messages per session", () => {
    const history = new SqliteHistory(db, TEST_KEY, { maxMessagesPerSession: 4 });
    const sid = history.createSession();

    for (let i = 0; i < 6; i++) {
      history.addMessage(sid, "user", `msg ${i}`);
    }

    const messages = history.getMessages(sid);
    expect(messages).toHaveLength(4);
    expect(messages[0].content).toBe("msg 2");
    expect(messages[3].content).toBe("msg 5");
  });

  it("generates unique session IDs", () => {
    const ids = new Set<string>();
    for (let i = 0; i < 100; i++) {
      ids.add(history.createSession());
    }
    expect(ids.size).toBe(100);
  });

  it("hasSession checks correctly", () => {
    const sid = history.createSession();
    expect(history.hasSession(sid)).toBe(true);
    expect(history.hasSession("nonexistent")).toBe(false);
  });

  it("content is encrypted in database (raw SQL shows ciphertext)", () => {
    const sid = history.createSession();
    history.addMessage(sid, "user", "mensaje secreto");

    const row = db.getDb().prepare("SELECT content FROM messages WHERE session_id = ?").get(sid) as { content: string };
    // Raw content should NOT be the plaintext
    expect(row.content).not.toBe("mensaje secreto");
    // But getMessages decrypts it
    expect(history.getMessages(sid)[0].content).toBe("mensaje secreto");
  });

  it("survives close/reopen with same key (file-based)", () => {
    const tmpPath = `/tmp/aegis-test-${randomBytes(8).toString("hex")}.db`;
    const db1 = new AegisDatabase({ path: tmpPath });
    const h1 = new SqliteHistory(db1, TEST_KEY);

    const sid = h1.createSession();
    h1.addMessage(sid, "user", "persisted message");
    db1.close();

    // Reopen
    const db2 = new AegisDatabase({ path: tmpPath });
    const h2 = new SqliteHistory(db2, TEST_KEY);
    const messages = h2.getMessages(sid);
    expect(messages).toHaveLength(1);
    expect(messages[0].content).toBe("persisted message");
    db2.close();

    // Cleanup
    try { require("fs").unlinkSync(tmpPath); } catch {}
  });
});
