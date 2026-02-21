import { describe, it, expect } from "vitest";
import { ConversationHistory } from "./history.js";

describe("ConversationHistory", () => {
  it("creates a new session", () => {
    const history = new ConversationHistory();
    const sessionId = history.createSession();
    expect(sessionId).toBeTruthy();
    expect(history.getMessages(sessionId)).toEqual([]);
  });

  it("adds messages to a session", () => {
    const history = new ConversationHistory();
    const sid = history.createSession();
    history.addMessage(sid, "user", "hola");
    history.addMessage(sid, "assistant", "buenos días");

    const messages = history.getMessages(sid);
    expect(messages).toHaveLength(2);
    expect(messages[0]).toEqual({ role: "user", content: "hola" });
    expect(messages[1]).toEqual({ role: "assistant", content: "buenos días" });
  });

  it("isolates sessions", () => {
    const history = new ConversationHistory();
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
    const history = new ConversationHistory();
    expect(history.getMessages("unknown")).toEqual([]);
  });

  it("clears a session", () => {
    const history = new ConversationHistory();
    const sid = history.createSession();
    history.addMessage(sid, "user", "test");
    history.clearSession(sid);
    expect(history.getMessages(sid)).toEqual([]);
  });

  it("enforces max messages per session", () => {
    const history = new ConversationHistory({ maxMessagesPerSession: 4 });
    const sid = history.createSession();

    for (let i = 0; i < 6; i++) {
      history.addMessage(sid, "user", `msg ${i}`);
    }

    const messages = history.getMessages(sid);
    expect(messages).toHaveLength(4);
    // Oldest messages should be dropped
    expect(messages[0].content).toBe("msg 2");
    expect(messages[3].content).toBe("msg 5");
  });

  it("generates unique session IDs", () => {
    const history = new ConversationHistory();
    const ids = new Set<string>();
    for (let i = 0; i < 100; i++) {
      ids.add(history.createSession());
    }
    expect(ids.size).toBe(100);
  });

  it("hasSession checks correctly", () => {
    const history = new ConversationHistory();
    const sid = history.createSession();
    expect(history.hasSession(sid)).toBe(true);
    expect(history.hasSession("nonexistent")).toBe(false);
  });
});
