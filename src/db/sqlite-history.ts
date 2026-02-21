import type { LLMMessage } from "../adapters/types.js";
import type { IConversationHistory } from "../core/history.interface.js";
import type { AegisDatabase } from "./database.js";
import { encrypt, decrypt } from "./encryption.js";
import { randomBytes } from "crypto";

interface SqliteHistoryOptions {
  maxMessagesPerSession?: number;
}

export class SqliteHistory implements IConversationHistory {
  private maxMessages: number;

  constructor(
    private database: AegisDatabase,
    private encryptionKey: Buffer,
    options: SqliteHistoryOptions = {},
  ) {
    this.maxMessages = options.maxMessagesPerSession ?? 50;
  }

  createSession(): string {
    const id = randomBytes(16).toString("hex");
    this.database.getDb().prepare("INSERT INTO sessions (id) VALUES (?)").run(id);
    return id;
  }

  hasSession(sessionId: string): boolean {
    const row = this.database.getDb().prepare("SELECT 1 FROM sessions WHERE id = ?").get(sessionId);
    return row !== undefined;
  }

  addMessage(sessionId: string, role: LLMMessage["role"], content: string | any[]): void {
    const db = this.database.getDb();

    // Auto-create session if it doesn't exist
    if (!this.hasSession(sessionId)) {
      db.prepare("INSERT INTO sessions (id) VALUES (?)").run(sessionId);
    }

    // Get next sequence number
    const seqRow = db.prepare("SELECT COALESCE(MAX(seq), 0) + 1 as next FROM messages WHERE session_id = ?").get(sessionId) as { next: number };

    // Serialize content if it's not a string (e.g. multimodal array)
    const contentStr = typeof content === "string" ? content : JSON.stringify(content);
    const encryptedContent = encrypt(contentStr, this.encryptionKey);

    db.prepare("INSERT INTO messages (session_id, role, content, seq) VALUES (?, ?, ?, ?)").run(
      sessionId,
      role,
      encryptedContent,
      seqRow.next,
    );

    // Enforce max messages by deleting oldest
    const countRow = db.prepare("SELECT COUNT(*) as c FROM messages WHERE session_id = ?").get(sessionId) as { c: number };
    if (countRow.c > this.maxMessages) {
      const overflow = countRow.c - this.maxMessages;
      db.prepare(
        "DELETE FROM messages WHERE id IN (SELECT id FROM messages WHERE session_id = ? ORDER BY seq ASC LIMIT ?)",
      ).run(sessionId, overflow);
    }

    // Update session timestamp
    db.prepare("UPDATE sessions SET updated_at = datetime('now') WHERE id = ?").run(sessionId);
  }

  getMessages(sessionId: string): LLMMessage[] {
    const rows = this.database.getDb().prepare(
      "SELECT role, content FROM messages WHERE session_id = ? ORDER BY seq ASC",
    ).all(sessionId) as { role: "user" | "assistant"; content: string }[];

    return rows.map((row) => {
      const decrypted = decrypt(row.content, this.encryptionKey);
      let parsedContent: string | any[];
      try {
        parsedContent = JSON.parse(decrypted);
        if (typeof parsedContent !== "object" || parsedContent === null) {
          parsedContent = decrypted;
        }
      } catch {
        parsedContent = decrypted;
      }

      return {
        role: row.role as any,
        content: parsedContent as any,
      };
    });
  }

  clearSession(sessionId: string): void {
    this.database.getDb().prepare("DELETE FROM messages WHERE session_id = ?").run(sessionId);
  }
}
