import type { LLMMessage } from "../adapters/types.js";
import { randomBytes } from "crypto";
import type { IConversationHistory } from "./history.interface.js";

interface HistoryOptions {
  maxMessagesPerSession?: number;
}

export class ConversationHistory implements IConversationHistory {
  private sessions = new Map<string, LLMMessage[]>();
  private maxMessages: number;

  constructor(options: HistoryOptions = {}) {
    this.maxMessages = options.maxMessagesPerSession ?? 50;
  }

  createSession(): string {
    const id = randomBytes(16).toString("hex");
    this.sessions.set(id, []);
    return id;
  }

  hasSession(sessionId: string): boolean {
    return this.sessions.has(sessionId);
  }

  addMessage(sessionId: string, role: LLMMessage["role"], content: LLMMessage["content"]): void {
    let messages = this.sessions.get(sessionId);
    if (!messages) {
      messages = [];
      this.sessions.set(sessionId, messages);
    }
    messages.push({ role, content });

    // Enforce max messages by dropping oldest
    if (messages.length > this.maxMessages) {
      const overflow = messages.length - this.maxMessages;
      messages.splice(0, overflow);
    }
  }

  getMessages(sessionId: string): LLMMessage[] {
    return this.sessions.get(sessionId) ?? [];
  }

  clearSession(sessionId: string): void {
    this.sessions.set(sessionId, []);
  }
}
