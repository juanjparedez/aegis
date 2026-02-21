import { describe, it, expect, vi, beforeEach } from "vitest";
import { ProjectAnalyzerService } from "./project-analyzer.service.js";

// Mock fs/promises
vi.mock("fs/promises", () => ({
  stat: vi.fn(),
  readFile: vi.fn(),
}));

import * as fs from "fs/promises";

const mockStat = vi.mocked(fs.stat);
const mockReadFile = vi.mocked(fs.readFile);

describe("ProjectAnalyzerService", () => {
  let service: ProjectAnalyzerService;

  beforeEach(() => {
    service = new ProjectAnalyzerService();
    vi.resetAllMocks();
  });

  function setupFiles(files: Record<string, string>) {
    mockStat.mockImplementation(async (p) => {
      const name = String(p).split("/").pop()!;
      if (files[name] !== undefined) {
        return { isFile: () => true } as any;
      }
      throw new Error("ENOENT");
    });

    mockReadFile.mockImplementation(async (p) => {
      const name = String(p).split("/").pop()!;
      if (files[name] !== undefined) return files[name] as any;
      throw new Error("ENOENT");
    });
  }

  describe("detectStack", () => {
    it("detects node + typescript + react + nestjs from package.json", () => {
      const keyFiles = {
        "package.json": JSON.stringify({
          dependencies: { react: "^18", "@nestjs/core": "^10" },
          devDependencies: { typescript: "^5" },
        }),
        "tsconfig.json": "{}",
      };
      const stack = service.detectStack(keyFiles);
      expect(stack).toContain("node");
      expect(stack).toContain("typescript");
      expect(stack).toContain("react");
      expect(stack).toContain("nestjs");
    });

    it("detects vite and express", () => {
      const keyFiles = {
        "package.json": JSON.stringify({
          dependencies: { express: "^4" },
          devDependencies: { vite: "^5" },
        }),
      };
      const stack = service.detectStack(keyFiles);
      expect(stack).toContain("node");
      expect(stack).toContain("express");
      expect(stack).toContain("vite");
    });

    it("detects rust from Cargo.toml", () => {
      const stack = service.detectStack({ "Cargo.toml": "[package]\nname = \"myapp\"" });
      expect(stack).toContain("rust");
    });

    it("detects go from go.mod", () => {
      const stack = service.detectStack({ "go.mod": "module example.com/myapp" });
      expect(stack).toContain("go");
    });

    it("detects python from pyproject.toml", () => {
      const stack = service.detectStack({ "pyproject.toml": "[tool.poetry]\nname = \"myapp\"" });
      expect(stack).toContain("python");
    });

    it("detects python from requirements.txt", () => {
      const stack = service.detectStack({ "requirements.txt": "flask==2.0\nrequests>=2.28" });
      expect(stack).toContain("python");
    });

    it("detects docker", () => {
      const stack = service.detectStack({ "Dockerfile": "FROM node:18" });
      expect(stack).toContain("docker");
    });
  });

  describe("detectCategory", () => {
    it("returns fullstack for react + nestjs", () => {
      const category = service.detectCategory(["node", "typescript", "react", "nestjs"], {});
      expect(category).toBe("fullstack");
    });

    it("returns frontend for react without backend", () => {
      const category = service.detectCategory(["node", "react", "vite"], {});
      expect(category).toBe("frontend");
    });

    it("returns api for nestjs without frontend", () => {
      const category = service.detectCategory(["node", "typescript", "nestjs"], {});
      expect(category).toBe("api");
    });

    it("returns cli when package.json has bin field", () => {
      const keyFiles = {
        "package.json": JSON.stringify({ bin: { mycli: "./dist/cli.js" } }),
      };
      const category = service.detectCategory(["node", "typescript"], keyFiles);
      expect(category).toBe("cli");
    });

    it("returns library for rust project without web indicators", () => {
      const category = service.detectCategory(["rust"], {});
      expect(category).toBe("library");
    });

    it("returns project as fallback", () => {
      const category = service.detectCategory([], {});
      expect(category).toBe("project");
    });
  });

  describe("extractSummary", () => {
    it("extracts first paragraph from README", () => {
      const keyFiles = {
        "README.md": "# My Project\n\nThis is a cool project that does things.\n\n## Installation\n...",
      };
      const summary = service.extractSummary(keyFiles);
      expect(summary).toBe("This is a cool project that does things.");
    });

    it("falls back to package.json description", () => {
      const keyFiles = {
        "package.json": JSON.stringify({ description: "A CLI tool for testing" }),
      };
      const summary = service.extractSummary(keyFiles);
      expect(summary).toBe("A CLI tool for testing");
    });

    it("returns null for empty directory", () => {
      const summary = service.extractSummary({});
      expect(summary).toBeNull();
    });

    it("truncates summary to 1000 chars", () => {
      const longParagraph = "A".repeat(1500);
      const keyFiles = {
        "README.md": `# Title\n\n${longParagraph}\n\n## Next`,
      };
      const summary = service.extractSummary(keyFiles);
      expect(summary!.length).toBe(1000);
    });
  });

  describe("extractDependencies", () => {
    it("extracts runtime and dev dependencies from package.json", () => {
      const keyFiles = {
        "package.json": JSON.stringify({
          dependencies: { react: "^18", "react-dom": "^18" },
          devDependencies: { typescript: "^5", vitest: "^1" },
        }),
      };
      const deps = service.extractDependencies(keyFiles);
      expect(deps.runtime).toEqual(["react", "react-dom"]);
      expect(deps.dev).toEqual(["typescript", "vitest"]);
    });

    it("limits to 20 dependencies each", () => {
      const manyDeps: Record<string, string> = {};
      for (let i = 0; i < 30; i++) manyDeps[`dep-${i}`] = "1.0.0";
      const keyFiles = {
        "package.json": JSON.stringify({ dependencies: manyDeps }),
      };
      const deps = service.extractDependencies(keyFiles);
      expect(deps.runtime.length).toBe(20);
    });

    it("extracts dependencies from Cargo.toml", () => {
      const keyFiles = {
        "Cargo.toml": "[package]\nname = \"myapp\"\n\n[dependencies]\nserde = \"1.0\"\ntokio = { version = \"1\" }",
      };
      const deps = service.extractDependencies(keyFiles);
      expect(deps.runtime).toContain("serde");
      expect(deps.runtime).toContain("tokio");
    });

    it("extracts dependencies from requirements.txt", () => {
      const keyFiles = {
        "requirements.txt": "flask==2.0\nrequests>=2.28\nnumpy\n",
      };
      const deps = service.extractDependencies(keyFiles);
      expect(deps.runtime).toEqual(["flask", "requests", "numpy"]);
    });
  });

  describe("analyze (integration via readKeyFiles)", () => {
    it("returns empty analysis for empty directory", async () => {
      setupFiles({});
      const result = await service.analyze("/fake/path");
      expect(result.stack).toEqual([]);
      expect(result.category).toBe("project");
      expect(result.summary).toBeNull();
      expect(result.detectedLanguages).toEqual([]);
      expect(result.dependencies).toEqual({ runtime: [], dev: [] });
    });

    it("fully analyzes a Node/TS/React project", async () => {
      setupFiles({
        "package.json": JSON.stringify({
          description: "My fullstack app",
          dependencies: { react: "^18", "@nestjs/core": "^10" },
          devDependencies: { typescript: "^5", vite: "^5" },
        }),
        "tsconfig.json": "{}",
        "README.md": "# My App\n\nA fullstack application built with React and NestJS.\n\n## Setup\n...",
      });

      const result = await service.analyze("/fake/project");
      expect(result.stack).toContain("node");
      expect(result.stack).toContain("typescript");
      expect(result.stack).toContain("react");
      expect(result.stack).toContain("nestjs");
      expect(result.category).toBe("fullstack");
      expect(result.summary).toBe("A fullstack application built with React and NestJS.");
      expect(result.detectedLanguages).toContain("typescript");
      expect(result.dependencies.runtime).toContain("react");
    });
  });

  describe("detectLanguages", () => {
    it("detects typescript when tsconfig exists", () => {
      const langs = service.detectLanguages({ "package.json": "{}", "tsconfig.json": "{}" });
      expect(langs).toContain("typescript");
      expect(langs).not.toContain("javascript");
    });

    it("detects javascript without tsconfig", () => {
      const langs = service.detectLanguages({ "package.json": "{}" });
      expect(langs).toContain("javascript");
    });

    it("detects multiple languages", () => {
      const langs = service.detectLanguages({
        "package.json": "{}",
        "tsconfig.json": "{}",
        "go.mod": "module example.com",
      });
      expect(langs).toContain("typescript");
      expect(langs).toContain("go");
    });
  });

  describe("key files truncation", () => {
    it("truncates files longer than 2000 chars", async () => {
      const longContent = "X".repeat(3000);
      setupFiles({
        "README.md": longContent,
      });

      const result = await service.analyze("/fake/path");
      expect(result.keyFiles["README.md"].length).toBeLessThanOrEqual(2020); // 2000 + "\n... (truncated)"
      expect(result.keyFiles["README.md"]).toContain("... (truncated)");
    });
  });
});
