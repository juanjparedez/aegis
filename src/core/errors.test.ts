import { describe, it, expect } from "vitest";
import {
  AegisError,
  AegisErrorCode,
  UnknownLLMError,
  UnauthorizedSensitivityError,
  InputBlockedError,
  MissingApiKeyError,
  LLMConnectionError,
  LLMRequestError,
  DatabaseError,
  TaskNotFoundError,
  EncryptionError,
} from "./errors.js";

describe("AegisError hierarchy", () => {
  it("AegisError has code, statusCode, message, details", () => {
    const err = new AegisError(AegisErrorCode.DATABASE_ERROR, "test", 500, { foo: 1 });
    expect(err.code).toBe(AegisErrorCode.DATABASE_ERROR);
    expect(err.statusCode).toBe(500);
    expect(err.message).toBe("test");
    expect(err.details).toEqual({ foo: 1 });
    expect(err).toBeInstanceOf(Error);
  });

  it("all error codes are unique strings", () => {
    const codes = Object.values(AegisErrorCode);
    expect(new Set(codes).size).toBe(codes.length);
    for (const code of codes) {
      expect(typeof code).toBe("string");
    }
  });

  it("UnknownLLMError has correct code and statusCode", () => {
    const err = new UnknownLLMError("foo", ["claude", "gpt"]);
    expect(err.code).toBe(AegisErrorCode.UNKNOWN_LLM);
    expect(err.statusCode).toBe(400);
    expect(err.message).toContain("no soportado");
    expect(err.details).toEqual({ llm: "foo", available: ["claude", "gpt"] });
    expect(err).toBeInstanceOf(AegisError);
    expect(err).toBeInstanceOf(Error);
  });

  it("UnauthorizedSensitivityError has correct code and statusCode", () => {
    const err = new UnauthorizedSensitivityError("gpt", "work", ["claude"]);
    expect(err.code).toBe(AegisErrorCode.UNAUTHORIZED_SENSITIVITY);
    expect(err.statusCode).toBe(403);
    expect(err.message).toContain("no tiene permiso");
    expect(err.details).toEqual({ llm: "gpt", sensitivity: "work", allowedLLMs: ["claude"] });
    expect(err).toBeInstanceOf(AegisError);
  });

  it("InputBlockedError has correct code and statusCode", () => {
    const err = new InputBlockedError(["instruction_override"]);
    expect(err.code).toBe(AegisErrorCode.INPUT_BLOCKED);
    expect(err.statusCode).toBe(400);
    expect(err.message).toContain("bloqueado");
    expect(err.details).toEqual({ threats: ["instruction_override"] });
    expect(err).toBeInstanceOf(AegisError);
  });

  it("MissingApiKeyError has correct code and statusCode", () => {
    const err = new MissingApiKeyError("ANTHROPIC_API_KEY", "export ANTHROPIC_API_KEY=sk-ant-...");
    expect(err.code).toBe(AegisErrorCode.MISSING_API_KEY);
    expect(err.statusCode).toBe(500);
    expect(err.message).toContain("ANTHROPIC_API_KEY");
    expect(err.details).toEqual({ envVar: "ANTHROPIC_API_KEY", hint: "export ANTHROPIC_API_KEY=sk-ant-..." });
    expect(err).toBeInstanceOf(AegisError);
  });

  it("LLMConnectionError has correct code and statusCode", () => {
    const err = new LLMConnectionError("lmstudio");
    expect(err.code).toBe(AegisErrorCode.LLM_CONNECTION_FAILED);
    expect(err.statusCode).toBe(500);
    expect(err.details).toEqual({ llm: "lmstudio" });
    expect(err).toBeInstanceOf(AegisError);
  });

  it("LLMRequestError has correct code and statusCode", () => {
    const err = new LLMRequestError("claude", "timeout");
    expect(err.code).toBe(AegisErrorCode.LLM_REQUEST_FAILED);
    expect(err.statusCode).toBe(502);
    expect(err.details).toEqual({ llm: "claude" });
    expect(err).toBeInstanceOf(AegisError);
  });

  it("DatabaseError has correct code and statusCode", () => {
    const err = new DatabaseError("table not found");
    expect(err.code).toBe(AegisErrorCode.DATABASE_ERROR);
    expect(err.statusCode).toBe(500);
    expect(err.message).toBe("table not found");
    expect(err).toBeInstanceOf(AegisError);
  });

  it("TaskNotFoundError has correct code and statusCode", () => {
    const err = new TaskNotFoundError("abc123");
    expect(err.code).toBe(AegisErrorCode.TASK_NOT_FOUND);
    expect(err.statusCode).toBe(404);
    expect(err.message).toContain("no encontrada");
    expect(err.details).toEqual({ taskId: "abc123" });
    expect(err).toBeInstanceOf(AegisError);
  });

  it("EncryptionError with ENCRYPTION_KEY_MISSING", () => {
    const err = new EncryptionError(AegisErrorCode.ENCRYPTION_KEY_MISSING, "key missing");
    expect(err.code).toBe(AegisErrorCode.ENCRYPTION_KEY_MISSING);
    expect(err.statusCode).toBe(500);
    expect(err).toBeInstanceOf(AegisError);
  });

  it("EncryptionError with ENCRYPTION_FAILED", () => {
    const err = new EncryptionError(AegisErrorCode.ENCRYPTION_FAILED, "encrypt failed");
    expect(err.code).toBe(AegisErrorCode.ENCRYPTION_FAILED);
    expect(err.statusCode).toBe(500);
    expect(err).toBeInstanceOf(AegisError);
  });

  it("EncryptionError with DECRYPTION_FAILED", () => {
    const err = new EncryptionError(AegisErrorCode.DECRYPTION_FAILED, "decrypt failed");
    expect(err.code).toBe(AegisErrorCode.DECRYPTION_FAILED);
    expect(err.statusCode).toBe(500);
    expect(err).toBeInstanceOf(AegisError);
  });

  it("all subclasses are instanceof both AegisError and Error", () => {
    const errors = [
      new UnknownLLMError("x", []),
      new UnauthorizedSensitivityError("x", "y", []),
      new InputBlockedError([]),
      new MissingApiKeyError("X", "y"),
      new LLMConnectionError("x"),
      new LLMRequestError("x"),
      new DatabaseError("x"),
      new TaskNotFoundError("x"),
      new EncryptionError(AegisErrorCode.ENCRYPTION_FAILED, "x"),
    ];
    for (const err of errors) {
      expect(err).toBeInstanceOf(AegisError);
      expect(err).toBeInstanceOf(Error);
    }
  });
});
