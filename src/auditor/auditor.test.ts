import { describe, it, expect, beforeEach } from "vitest";
import { Auditor, type AuditEntry } from "./auditor.js";

describe("Auditor", () => {
  let auditor: Auditor;

  beforeEach(() => {
    auditor = new Auditor();
  });

  it("logs a request event", () => {
    auditor.logRequest({
      source: "cli",
      targetLLM: "claude",
      sensitivity: "work",
      inputThreatLevel: 0,
      inputThreats: [],
    });

    const entries = auditor.getEntries();
    expect(entries).toHaveLength(1);
    expect(entries[0].type).toBe("request");
    expect(entries[0].targetLLM).toBe("claude");
    expect(entries[0].timestamp).toBeTruthy();
  });

  it("logs a response event", () => {
    auditor.logResponse({
      targetLLM: "claude",
      responseThreatLevel: 0,
      responseThreats: [],
      action: "allowed",
    });

    const entries = auditor.getEntries();
    expect(entries).toHaveLength(1);
    expect(entries[0].type).toBe("response");
    expect(entries[0].action).toBe("allowed");
  });

  it("logs blocked requests", () => {
    auditor.logRequest({
      source: "api",
      targetLLM: "gpt",
      sensitivity: "work",
      inputThreatLevel: 3,
      inputThreats: ["instruction_override"],
      action: "blocked",
    });

    const entries = auditor.getEntries();
    expect(entries[0].action).toBe("blocked");
    expect(entries[0].inputThreatLevel).toBe(3);
  });

  it("never stores raw input content", () => {
    auditor.logRequest({
      source: "cli",
      targetLLM: "claude",
      sensitivity: "work",
      inputThreatLevel: 0,
      inputThreats: [],
      inputHash: "sha256:abc123",
    });

    const entries = auditor.getEntries();
    const serialized = JSON.stringify(entries);
    expect(serialized).not.toContain("buenos días");
    expect(entries[0].inputHash).toBe("sha256:abc123");
  });

  it("enforces max entries", () => {
    const auditor = new Auditor({ maxEntries: 5 });
    for (let i = 0; i < 10; i++) {
      auditor.logRequest({
        source: "cli",
        targetLLM: "claude",
        sensitivity: "work",
        inputThreatLevel: 0,
        inputThreats: [],
      });
    }
    expect(auditor.getEntries()).toHaveLength(5);
  });

  it("filters entries by type", () => {
    auditor.logRequest({ source: "cli", targetLLM: "claude", sensitivity: "work", inputThreatLevel: 0, inputThreats: [] });
    auditor.logResponse({ targetLLM: "claude", responseThreatLevel: 0, responseThreats: [], action: "allowed" });
    auditor.logRequest({ source: "api", targetLLM: "gemini", sensitivity: "public", inputThreatLevel: 0, inputThreats: [] });

    expect(auditor.getEntries({ type: "request" })).toHaveLength(2);
    expect(auditor.getEntries({ type: "response" })).toHaveLength(1);
  });

  it("filters entries by LLM", () => {
    auditor.logRequest({ source: "cli", targetLLM: "claude", sensitivity: "work", inputThreatLevel: 0, inputThreats: [] });
    auditor.logRequest({ source: "api", targetLLM: "gemini", sensitivity: "public", inputThreatLevel: 0, inputThreats: [] });

    expect(auditor.getEntries({ targetLLM: "claude" })).toHaveLength(1);
  });

  it("returns threat summary", () => {
    auditor.logRequest({ source: "cli", targetLLM: "claude", sensitivity: "work", inputThreatLevel: 3, inputThreats: ["instruction_override"], action: "blocked" });
    auditor.logRequest({ source: "cli", targetLLM: "claude", sensitivity: "work", inputThreatLevel: 2, inputThreats: ["prompt_leak"], action: "warned" });
    auditor.logRequest({ source: "api", targetLLM: "gemini", sensitivity: "public", inputThreatLevel: 0, inputThreats: [] });
    auditor.logResponse({ targetLLM: "claude", responseThreatLevel: 2, responseThreats: ["credential_leak"], action: "redacted" });

    const summary = auditor.getThreatSummary();
    expect(summary.totalRequests).toBe(3);
    expect(summary.totalResponses).toBe(1);
    expect(summary.blocked).toBe(1);
    expect(summary.warnings).toBe(1);
    expect(summary.threatCategories).toContain("instruction_override");
    expect(summary.threatCategories).toContain("prompt_leak");
    expect(summary.threatCategories).toContain("credential_leak");
  });

  it("clears all entries", () => {
    auditor.logRequest({ source: "cli", targetLLM: "claude", sensitivity: "work", inputThreatLevel: 0, inputThreats: [] });
    auditor.clear();
    expect(auditor.getEntries()).toHaveLength(0);
  });
});
