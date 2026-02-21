import { describe, it, expect, vi } from "vitest";
import { SlackConnector } from "./slack.connector.js";

describe("SlackConnector", () => {
  const connector = new SlackConnector();

  it("has type slack", () => {
    expect(connector.type).toBe("slack");
  });

  it("testConnection fails without botToken", async () => {
    const result = await connector.testConnection({});
    expect(result.ok).toBe(false);
    expect(result.error).toContain("botToken");
  });

  it("sync returns empty without botToken", async () => {
    const result = await connector.sync({}, { channels: [] });
    expect(result.tasks).toEqual([]);
    expect(result.errors).toHaveLength(1);
  });
});
