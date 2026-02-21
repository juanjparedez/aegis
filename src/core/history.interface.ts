import type { LLMMessage } from "../adapters/types.js";

export interface IConversationHistory {
  createSession(): string;
  hasSession(sessionId: string): boolean;
  addMessage(sessionId: string, role: LLMMessage["role"], content: LLMMessage["content"]): void;
  getMessages(sessionId: string): LLMMessage[];
  clearSession(sessionId: string): void;
}
