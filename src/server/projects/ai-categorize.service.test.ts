import { describe, it, expect, vi, beforeEach } from "vitest";
import { AiCategorizeService } from "./ai-categorize.service.js";
import { ProjectNotFoundError } from "../../core/errors.js";

const VALID_JSON_RESPONSE = JSON.stringify({
  suggestedName: "Aegis Security Platform",
  suggestedDescription: "A comprehensive security orchestration platform.",
  suggestedCategory: "fullstack",
  suggestedEpics: [
    {
      title: "Authentication System",
      description: "Implement auth flows",
      priority: "high",
      tasks: [
        { title: "Login page", description: "Create login form", priority: "high" },
        { title: "JWT tokens", description: "Implement JWT", priority: "medium" },
      ],
    },
  ],
});

const CODE_BLOCK_RESPONSE = "Here is the analysis:\n```json\n" + VALID_JSON_RESPONSE + "\n```\nHope this helps!";

const fakeProject = {
  id: "p1",
  name: "TestProject",
  path: "/home/user/test",
  description: "A test project",
  analysis: {
    stack: ["node", "typescript", "react"],
    category: "fullstack",
    summary: "A fullstack app",
    keyFiles: { "package.json": '{ "name": "test" }' },
    detectedLanguages: ["typescript"],
    dependencies: { runtime: ["react", "express"], dev: ["vitest"] },
    analyzedAt: "2024-01-01",
  },
  createdAt: "2024-01-01",
  updatedAt: "2024-01-01",
};

function createMockService(overrides?: {
  getById?: (id: string) => any;
  adapterSend?: (req: any) => Promise<string>;
}) {
  const mockProjectStore = {
    getById: overrides?.getById ?? ((id: string) => (id === "p1" ? fakeProject : null)),
    create: vi.fn(),
    list: vi.fn(),
    update: vi.fn(),
    updateAnalysis: vi.fn(),
    delete: vi.fn(),
  };

  const mockAuditor = {
    logRequest: vi.fn(),
    logResponse: vi.fn(),
    getEntries: vi.fn(),
    getThreatSummary: vi.fn(),
    clear: vi.fn(),
  };

  const service = new AiCategorizeService(mockProjectStore as any, mockAuditor);

  // Mock the orchestrator + adapter by overriding the categorize internals
  // We need to intercept the adapter.send call
  if (overrides?.adapterSend) {
    const origCategorize = service.categorize.bind(service);
    // We'll mock at a lower level via vi.mock - but since orchestrator is complex,
    // let's use a simpler approach: test the parseResponse logic directly
  }

  return { service, mockProjectStore, mockAuditor };
}

describe("AiCategorizeService", () => {
  describe("parseResponse (via validateParsed)", () => {
    // We test parse logic by accessing the private method through any cast
    let service: AiCategorizeService;

    beforeEach(() => {
      const { service: svc } = createMockService();
      service = svc;
    });

    it("should parse valid JSON response", () => {
      const result = (service as any).parseResponse(VALID_JSON_RESPONSE);
      expect(result.suggestedName).toBe("Aegis Security Platform");
      expect(result.suggestedCategory).toBe("fullstack");
      expect(result.suggestedEpics).toHaveLength(1);
      expect(result.suggestedEpics[0].tasks).toHaveLength(2);
    });

    it("should parse JSON from code blocks", () => {
      const result = (service as any).parseResponse(CODE_BLOCK_RESPONSE);
      expect(result.suggestedName).toBe("Aegis Security Platform");
      expect(result.suggestedCategory).toBe("fullstack");
    });

    it("should extract JSON object from mixed text", () => {
      const messy = "Sure! Here is my analysis:\n" + VALID_JSON_RESPONSE + "\nLet me know!";
      const result = (service as any).parseResponse(messy);
      expect(result.suggestedName).toBe("Aegis Security Platform");
    });

    it("should throw on completely invalid response", () => {
      expect(() => (service as any).parseResponse("This is not JSON at all")).toThrow(
        "Failed to parse AI response as JSON",
      );
    });

    it("should default invalid priority to medium", () => {
      const data = {
        suggestedName: "Test",
        suggestedDescription: "Desc",
        suggestedCategory: "api",
        suggestedEpics: [
          {
            title: "Epic",
            description: "Desc",
            priority: "INVALID",
            tasks: [{ title: "Task", description: "Desc", priority: "banana" }],
          },
        ],
      };
      const result = (service as any).parseResponse(JSON.stringify(data));
      expect(result.suggestedEpics[0].priority).toBe("medium");
      expect(result.suggestedEpics[0].tasks[0].priority).toBe("medium");
    });

    it("should handle missing fields gracefully", () => {
      const data = { suggestedName: "X" };
      const result = (service as any).parseResponse(JSON.stringify(data));
      expect(result.suggestedName).toBe("X");
      expect(result.suggestedDescription).toBe("");
      expect(result.suggestedCategory).toBe("project");
      expect(result.suggestedEpics).toEqual([]);
    });

    it("should handle missing tasks array in epics", () => {
      const data = {
        suggestedName: "X",
        suggestedDescription: "D",
        suggestedCategory: "api",
        suggestedEpics: [{ title: "E1", description: "D1", priority: "high" }],
      };
      const result = (service as any).parseResponse(JSON.stringify(data));
      expect(result.suggestedEpics[0].tasks).toEqual([]);
    });
  });

  describe("categorize", () => {
    it("should throw ProjectNotFoundError for unknown project", async () => {
      const { service } = createMockService();
      await expect(service.categorize("unknown-id", { llm: "claude" })).rejects.toThrow(ProjectNotFoundError);
    });

    it("should build prompt with project analysis", () => {
      const { service } = createMockService();
      const prompt = (service as any).buildPrompt(fakeProject);
      expect(prompt).toContain("TestProject");
      expect(prompt).toContain("node, typescript, react");
      expect(prompt).toContain("fullstack");
      expect(prompt).toContain("package.json");
    });
  });
});
