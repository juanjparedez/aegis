import { Injectable } from "@nestjs/common";
import * as fs from "fs/promises";
import * as path from "path";
import type { UpdateProjectAnalysisInput } from "../../db/project-store.interface.js";

const KEY_FILE_NAMES = [
  "package.json",
  "tsconfig.json",
  "Cargo.toml",
  "go.mod",
  "pyproject.toml",
  "requirements.txt",
  "README.md",
  "CLAUDE.md",
  "ESTADO.md",
  "docker-compose.yml",
  "Dockerfile",
];

const KEY_FILE_MAX_LENGTH = 2000;
const SUMMARY_MAX_LENGTH = 1000;

@Injectable()
export class ProjectAnalyzerService {
  async analyze(projectPath: string): Promise<UpdateProjectAnalysisInput> {
    const keyFiles = await this.readKeyFiles(projectPath);
    const stack = this.detectStack(keyFiles);
    const detectedLanguages = this.detectLanguages(keyFiles);
    const category = this.detectCategory(stack, keyFiles);
    const summary = this.extractSummary(keyFiles);
    const dependencies = this.extractDependencies(keyFiles);

    return {
      stack,
      category,
      summary,
      keyFiles: this.truncateKeyFiles(keyFiles),
      detectedLanguages,
      dependencies,
    };
  }

  async readKeyFiles(projectPath: string): Promise<Record<string, string>> {
    const result: Record<string, string> = {};

    for (const name of KEY_FILE_NAMES) {
      try {
        const fullPath = path.join(projectPath, name);
        const stat = await fs.stat(fullPath);
        if (stat.isFile()) {
          result[name] = await fs.readFile(fullPath, "utf-8");
        }
      } catch {
        // File doesn't exist, skip
      }
    }

    return result;
  }

  detectStack(keyFiles: Record<string, string>): string[] {
    const stack: string[] = [];

    if (keyFiles["package.json"]) {
      stack.push("node");
      const pkg = this.safeJsonParse(keyFiles["package.json"]);
      if (pkg) {
        const allDeps = { ...pkg.dependencies, ...pkg.devDependencies };
        if (allDeps.typescript || keyFiles["tsconfig.json"]) stack.push("typescript");
        if (allDeps.react || allDeps["react-dom"]) stack.push("react");
        if (allDeps["@nestjs/core"]) stack.push("nestjs");
        if (allDeps.vite) stack.push("vite");
        if (allDeps.express) stack.push("express");
        if (allDeps.next) stack.push("next");
        if (allDeps.vue) stack.push("vue");
        if (allDeps.angular || allDeps["@angular/core"]) stack.push("angular");
        if (allDeps.tailwindcss) stack.push("tailwindcss");
        if (allDeps.prisma || allDeps["@prisma/client"]) stack.push("prisma");
      }
    }

    if (keyFiles["tsconfig.json"] && !stack.includes("typescript")) {
      stack.push("typescript");
    }

    if (keyFiles["Cargo.toml"]) stack.push("rust");
    if (keyFiles["go.mod"]) stack.push("go");
    if (keyFiles["pyproject.toml"] || keyFiles["requirements.txt"]) stack.push("python");
    if (keyFiles["docker-compose.yml"] || keyFiles["Dockerfile"]) stack.push("docker");

    return stack;
  }

  detectLanguages(keyFiles: Record<string, string>): string[] {
    const languages: string[] = [];

    if (keyFiles["package.json"] || keyFiles["tsconfig.json"]) {
      if (keyFiles["tsconfig.json"]) {
        languages.push("typescript");
      } else {
        languages.push("javascript");
      }
    }
    if (keyFiles["Cargo.toml"]) languages.push("rust");
    if (keyFiles["go.mod"]) languages.push("go");
    if (keyFiles["pyproject.toml"] || keyFiles["requirements.txt"]) languages.push("python");

    return languages;
  }

  detectCategory(stack: string[], keyFiles: Record<string, string>): string {
    const hasReact = stack.includes("react");
    const hasVue = stack.includes("vue");
    const hasAngular = stack.includes("angular");
    const hasNext = stack.includes("next");
    const hasFrontend = hasReact || hasVue || hasAngular || hasNext;

    const hasNestjs = stack.includes("nestjs");
    const hasExpress = stack.includes("express");
    const hasBackend = hasNestjs || hasExpress;

    // Check for CLI indicator
    if (keyFiles["package.json"]) {
      const pkg = this.safeJsonParse(keyFiles["package.json"]);
      if (pkg?.bin) return "cli";
    }

    if (hasFrontend && hasBackend) return "fullstack";
    if (hasNext) return "fullstack";
    if (hasFrontend) return "frontend";
    if (hasBackend) return "api";

    // Rust/Go/Python with no web indicators
    if (stack.includes("rust") || stack.includes("go")) {
      if (keyFiles["package.json"]) return "fullstack";
      return "library";
    }

    if (stack.includes("python")) {
      const pyproject = keyFiles["pyproject.toml"] || "";
      if (pyproject.includes("[tool.poetry.scripts]") || pyproject.includes("[project.scripts]")) return "cli";
      return "library";
    }

    return "project";
  }

  extractSummary(keyFiles: Record<string, string>): string | null {
    // Try README first
    const readme = keyFiles["README.md"];
    if (readme) {
      const summary = this.extractFirstParagraph(readme);
      if (summary) return summary.slice(0, SUMMARY_MAX_LENGTH);
    }

    // Fallback to package.json description
    if (keyFiles["package.json"]) {
      const pkg = this.safeJsonParse(keyFiles["package.json"]);
      if (pkg?.description) return pkg.description.slice(0, SUMMARY_MAX_LENGTH);
    }

    return null;
  }

  extractDependencies(keyFiles: Record<string, string>): { runtime: string[]; dev: string[] } {
    const result = { runtime: [] as string[], dev: [] as string[] };

    if (keyFiles["package.json"]) {
      const pkg = this.safeJsonParse(keyFiles["package.json"]);
      if (pkg) {
        if (pkg.dependencies) result.runtime = Object.keys(pkg.dependencies).slice(0, 20);
        if (pkg.devDependencies) result.dev = Object.keys(pkg.devDependencies).slice(0, 20);
      }
    }

    // Rust dependencies from Cargo.toml
    if (keyFiles["Cargo.toml"] && result.runtime.length === 0) {
      const deps = this.extractTomlDeps(keyFiles["Cargo.toml"]);
      result.runtime = deps.slice(0, 20);
    }

    // Python dependencies from requirements.txt
    if (keyFiles["requirements.txt"] && result.runtime.length === 0) {
      result.runtime = keyFiles["requirements.txt"]
        .split("\n")
        .map(line => line.trim().split(/[=<>!~]/)[0].trim())
        .filter(Boolean)
        .slice(0, 20);
    }

    return result;
  }

  private extractFirstParagraph(markdown: string): string | null {
    const lines = markdown.split("\n");
    let paragraphLines: string[] = [];
    let inParagraph = false;

    for (const line of lines) {
      const trimmed = line.trim();

      // Skip headings and empty lines at the start
      if (!inParagraph) {
        if (trimmed === "" || trimmed.startsWith("#") || trimmed.startsWith("---") || trimmed.startsWith("===") || trimmed.startsWith(">")) continue;
        inParagraph = true;
      }

      if (inParagraph) {
        if (trimmed === "") break; // End of paragraph
        if (trimmed.startsWith("#")) break; // New heading
        paragraphLines.push(trimmed);
      }
    }

    return paragraphLines.length > 0 ? paragraphLines.join(" ") : null;
  }

  private extractTomlDeps(toml: string): string[] {
    const deps: string[] = [];
    const lines = toml.split("\n");
    let inDeps = false;

    for (const line of lines) {
      const trimmed = line.trim();
      if (trimmed === "[dependencies]") {
        inDeps = true;
        continue;
      }
      if (trimmed.startsWith("[") && inDeps) break;
      if (inDeps && trimmed.includes("=")) {
        const name = trimmed.split("=")[0].trim();
        if (name) deps.push(name);
      }
    }

    return deps;
  }

  private truncateKeyFiles(keyFiles: Record<string, string>): Record<string, string> {
    const truncated: Record<string, string> = {};
    for (const [name, content] of Object.entries(keyFiles)) {
      truncated[name] = content.length > KEY_FILE_MAX_LENGTH
        ? content.slice(0, KEY_FILE_MAX_LENGTH) + "\n... (truncated)"
        : content;
    }
    return truncated;
  }

  private safeJsonParse(str: string): any {
    try {
      return JSON.parse(str);
    } catch {
      return null;
    }
  }
}
