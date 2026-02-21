import { describe, it, expect } from "vitest";
import { JiraConnector } from "./jira.connector.js";

describe("JiraConnector", () => {
  const connector = new JiraConnector();

  it("has type jira", () => {
    expect(connector.type).toBe("jira");
  });

  it("testConnection fails without required fields", async () => {
    const result = await connector.testConnection({});
    expect(result.ok).toBe(false);
    expect(result.error).toContain("domain");
  });

  it("testConnection fails with partial credentials", async () => {
    const result = await connector.testConnection({ domain: "test.atlassian.net" });
    expect(result.ok).toBe(false);
  });

  it("sync returns empty without credentials", async () => {
    const result = await connector.sync({}, { projectKey: "TEST" });
    expect(result.tasks).toEqual([]);
    expect(result.errors).toHaveLength(1);
  });
});
