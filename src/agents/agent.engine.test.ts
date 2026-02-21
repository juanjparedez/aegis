import { describe, it, expect } from "vitest";
import { generatePlan, isReadOnly, isDestructive, shouldAutoApprove } from "./agent.engine.js";
import type { AgentProjectContext } from "./agent.engine.js";

describe("AgentEngine", () => {
  it("generatePlan returns steps", () => {
    const plan = generatePlan("Refactor auth module");
    expect(plan.length).toBeGreaterThan(0);
    expect(plan[0].type).toBe("analyze");
  });

  it("read-only steps dont require approval", () => {
    const plan = generatePlan("test goal");
    const readOnlySteps = plan.filter((s) => !s.requiresApproval);
    expect(readOnlySteps.length).toBeGreaterThan(0);
    for (const step of readOnlySteps) {
      expect(isReadOnly(step.type)).toBe(true);
    }
  });

  it("destructive steps require approval", () => {
    const plan = generatePlan("test goal");
    const approvalSteps = plan.filter((s) => s.requiresApproval);
    expect(approvalSteps.length).toBeGreaterThan(0);
    for (const step of approvalSteps) {
      expect(isDestructive(step.type)).toBe(true);
    }
  });

  it("isReadOnly identifies read types", () => {
    expect(isReadOnly("read_file")).toBe(true);
    expect(isReadOnly("search")).toBe(true);
    expect(isReadOnly("analyze")).toBe(true);
    expect(isReadOnly("run_command")).toBe(false);
  });

  it("isDestructive identifies write types", () => {
    expect(isDestructive("suggest_edit")).toBe(true);
    expect(isDestructive("run_command")).toBe(true);
    expect(isDestructive("create_task")).toBe(true);
    expect(isDestructive("read_file")).toBe(false);
  });

  it("shouldAutoApprove matches isReadOnly", () => {
    expect(shouldAutoApprove("read_file")).toBe(true);
    expect(shouldAutoApprove("run_command")).toBe(false);
  });

  it("generatePlan with multi-project context creates per-project search steps", () => {
    const projects: AgentProjectContext[] = [
      { id: "p1", name: "Backend", path: "/app/backend", stack: ["nestjs", "typescript"], category: "api" },
      { id: "p2", name: "Frontend", path: "/app/frontend", stack: ["react", "vite"], category: "web" },
    ];
    const plan = generatePlan("Add auth flow", projects);
    const searchSteps = plan.filter((s) => s.type === "search");
    expect(searchSteps).toHaveLength(2);
    expect((searchSteps[0].input as any).projectId).toBe("p1");
    expect((searchSteps[1].input as any).projectId).toBe("p2");
    // Analyze step includes projects context
    const analyzeStep = plan.find((s) => s.type === "analyze")!;
    expect((analyzeStep.input as any).projects).toHaveLength(2);
  });

  it("generatePlan without projects still works (backward compat)", () => {
    const plan = generatePlan("Fix bug");
    const searchSteps = plan.filter((s) => s.type === "search");
    expect(searchSteps).toHaveLength(1);
    expect((searchSteps[0].input as any).projectId).toBeUndefined();
  });
});
