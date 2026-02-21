import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { GitService } from "./git.service.js";
import { GitOperationError, GitNotARepoError, ProjectNotFoundError } from "../../core/errors.js";
import { AegisDatabase } from "../../db/database.js";
import { SqliteProjectStore } from "../../db/sqlite-project-store.js";
import { execSync } from "child_process";
import { mkdtempSync, rmSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";

describe("GitService", () => {
  let db: AegisDatabase;
  let projectStore: SqliteProjectStore;
  let service: GitService;
  let tempDir: string;
  let projectId: string;

  beforeAll(() => {
    db = new AegisDatabase({ path: ":memory:" });
    projectStore = new SqliteProjectStore(db);
    service = new GitService(projectStore as any);

    // Create temp git repo
    tempDir = mkdtempSync(join(tmpdir(), "aegis-git-test-"));
    execSync("git init", { cwd: tempDir });
    execSync("git config user.email 'test@test.com'", { cwd: tempDir });
    execSync("git config user.name 'Test'", { cwd: tempDir });

    // Initial commit
    writeFileSync(join(tempDir, "README.md"), "# Test");
    execSync("git add README.md && git commit -m 'initial commit'", { cwd: tempDir });

    // Create project pointing to temp repo
    const project = projectStore.create({ name: "test-project", path: tempDir });
    projectId = project.id;
  });

  afterAll(() => {
    db.close();
    rmSync(tempDir, { recursive: true, force: true });
  });

  // === Security tests FIRST ===

  describe("branch name validation", () => {
    it("rejects empty branch name", async () => {
      await expect(service.checkout(projectId, "")).rejects.toThrow(GitOperationError);
    });

    it("rejects branch name starting with dash", async () => {
      await expect(service.checkout(projectId, "-evil")).rejects.toThrow("cannot start with a dash");
    });

    it("rejects branch name with ..", async () => {
      await expect(service.checkout(projectId, "foo/../bar")).rejects.toThrow("cannot contain '..'");
    });

    it("rejects branch name with invalid characters", async () => {
      await expect(service.checkout(projectId, "branch;rm -rf")).rejects.toThrow("invalid characters");
    });

    it("rejects branch name with spaces", async () => {
      await expect(service.checkout(projectId, "branch name")).rejects.toThrow("invalid characters");
    });
  });

  describe("file path validation", () => {
    it("rejects file path with ..", async () => {
      await expect(service.commit(projectId, "msg", ["../etc/passwd"])).rejects.toThrow("cannot contain '..'");
    });

    it("rejects absolute file path", async () => {
      await expect(service.commit(projectId, "msg", ["/etc/passwd"])).rejects.toThrow("cannot be absolute");
    });

    it("rejects file path starting with dash", async () => {
      await expect(service.commit(projectId, "msg", ["-evil"])).rejects.toThrow("cannot start with a dash");
    });

    it("rejects empty file path", async () => {
      await expect(service.commit(projectId, "msg", [""])).rejects.toThrow("cannot be empty");
    });

    it("rejects too many files", async () => {
      const files = Array.from({ length: 51 }, (_, i) => `file${i}.txt`);
      await expect(service.commit(projectId, "msg", files)).rejects.toThrow("Too many files");
    });
  });

  describe("commit message validation", () => {
    it("rejects empty commit message", async () => {
      await expect(service.commit(projectId, "", ["file.txt"])).rejects.toThrow("cannot be empty");
    });

    it("rejects commit message over 1000 chars", async () => {
      const longMsg = "x".repeat(1001);
      await expect(service.commit(projectId, longMsg, ["file.txt"])).rejects.toThrow("exceeds");
    });
  });

  describe("non-repo validation", () => {
    it("throws GitNotARepoError for non-git directory", async () => {
      const nonGitDir = mkdtempSync(join(tmpdir(), "aegis-nongit-"));
      const proj = projectStore.create({ name: "non-git", path: nonGitDir });
      await expect(service.getStatus(proj.id)).rejects.toThrow(GitNotARepoError);
      rmSync(nonGitDir, { recursive: true, force: true });
    });
  });

  describe("project validation", () => {
    it("throws ProjectNotFoundError for unknown project", async () => {
      await expect(service.getStatus("nonexistent")).rejects.toThrow(ProjectNotFoundError);
    });
  });

  // === Functional tests ===

  describe("getStatus", () => {
    it("returns current branch and files", async () => {
      const status = await service.getStatus(projectId);
      expect(status.branch).toBeTruthy();
      expect(Array.isArray(status.files)).toBe(true);
    });
  });

  describe("getBranches", () => {
    it("returns list of branches with current", async () => {
      const result = await service.getBranches(projectId);
      expect(result.current).toBeTruthy();
      expect(result.branches.length).toBeGreaterThan(0);
    });
  });

  describe("getLog", () => {
    it("returns commit log", async () => {
      const log = await service.getLog(projectId);
      expect(log.length).toBeGreaterThan(0);
      expect(log[0].hash).toBeTruthy();
    });
  });

  describe("createBranch and checkout", () => {
    it("creates new branch", async () => {
      const result = await service.createBranch(projectId, "feature/test-branch");
      expect(result.branch).toBe("feature/test-branch");
    });

    it("checks out existing branch", async () => {
      // Get the default branch name first
      const branches = await service.getBranches(projectId);
      const defaultBranch = branches.branches.find((b) => b !== "feature/test-branch") || branches.branches[0];
      await service.checkout(projectId, defaultBranch);
      const status = await service.getStatus(projectId);
      expect(status.branch).toBe(defaultBranch);
    });
  });

  describe("commit", () => {
    it("stages files and commits", async () => {
      writeFileSync(join(tempDir, "new-file.txt"), "content");
      const result = await service.commit(projectId, "add new file", ["new-file.txt"]);
      expect(result.hash).toBeTruthy();
      expect(result.message).toBe("add new file");
    });

    it("rejects commit with no files", async () => {
      await expect(service.commit(projectId, "msg", [])).rejects.toThrow("No files specified");
    });
  });
});
