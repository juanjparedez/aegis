import { describe, it, expect } from "vitest";
import { AsanaConnector } from "./asana.connector.js";

describe("AsanaConnector", () => {
  const connector = new AsanaConnector();

  it("has type asana", () => {
    expect(connector.type).toBe("asana");
  });

  it("testConnection fails without token", async () => {
    const result = await connector.testConnection({});
    expect(result.ok).toBe(false);
    expect(result.error).toContain("personalAccessToken");
  });

  it("sync fails without projectGid", async () => {
    const result = await connector.sync({ personalAccessToken: "pat" }, {});
    expect(result.tasks).toEqual([]);
    expect(result.errors[0]).toContain("projectGid");
  });
});
