import { Injectable, Inject } from "@nestjs/common";
import { PROJECT_TOKEN } from "../../db/db.module.js";
import type { IProjectStore } from "../../db/project-store.interface.js";
import { ProjectNotFoundError, GitOperationError, GitNotARepoError } from "../../core/errors.js";
import { execFile } from "child_process";
import { promisify } from "util";
import { access } from "fs/promises";
import { join } from "path";

const execFileAsync = promisify(execFile);

const BRANCH_REGEX = /^[a-zA-Z0-9\-_\/.]+$/;
const MAX_COMMIT_MESSAGE = 1000;
const MAX_FILES = 50;

function validateBranchName(name: string): void {
  if (!name || name.length === 0) {
    throw new GitOperationError("Branch name cannot be empty.");
  }
  if (name.startsWith("-")) {
    throw new GitOperationError("Branch name cannot start with a dash.");
  }
  if (name.includes("..")) {
    throw new GitOperationError("Branch name cannot contain '..'.");
  }
  if (!BRANCH_REGEX.test(name)) {
    throw new GitOperationError("Branch name contains invalid characters. Only [a-zA-Z0-9-_/.] allowed.");
  }
}

function validateFilePath(filePath: string): void {
  if (!filePath || filePath.length === 0) {
    throw new GitOperationError("File path cannot be empty.");
  }
  if (filePath.includes("..")) {
    throw new GitOperationError("File path cannot contain '..'.");
  }
  if (filePath.startsWith("/")) {
    throw new GitOperationError("File path cannot be absolute.");
  }
  if (filePath.startsWith("-")) {
    throw new GitOperationError("File path cannot start with a dash.");
  }
}

function validateCommitMessage(message: string): void {
  if (!message || message.trim().length === 0) {
    throw new GitOperationError("Commit message cannot be empty.");
  }
  if (message.length > MAX_COMMIT_MESSAGE) {
    throw new GitOperationError(`Commit message exceeds ${MAX_COMMIT_MESSAGE} characters.`);
  }
}

export interface EnhancedGitStatus {
  branch: string;
  ahead: number;
  behind: number;
  staged: { path: string; status: string }[];
  modified: { path: string; status: string }[];
  untracked: string[];
  conflicts: string[];
  isGitRepo: boolean;
  // backward compat
  files: { path: string; status: string }[];
}

@Injectable()
export class GitService {
  constructor(
    @Inject(PROJECT_TOKEN) private projectStore: IProjectStore,
  ) {}

  private getProjectPath(projectId: string): string {
    const project = this.projectStore.getById(projectId);
    if (!project) throw new ProjectNotFoundError(projectId);
    return project.path;
  }

  private async ensureGitRepo(cwd: string): Promise<void> {
    try {
      await access(join(cwd, ".git"));
    } catch {
      throw new GitNotARepoError(cwd);
    }
  }

  private async git(cwd: string, args: string[], timeout = 15000): Promise<string> {
    try {
      const { stdout } = await execFileAsync("git", args, {
        cwd,
        timeout,
        maxBuffer: 1024 * 1024,
      });
      return stdout;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      throw new GitOperationError(`Git operation failed: ${message}`);
    }
  }

  async getStatus(projectId: string): Promise<EnhancedGitStatus> {
    const cwd = this.getProjectPath(projectId);
    await this.ensureGitRepo(cwd);

    const statusOutput = await this.git(cwd, ["status", "--porcelain=v2", "--branch"]);
    const lines = statusOutput.split("\n");

    let branch = "";
    let ahead = 0;
    let behind = 0;
    const staged: { path: string; status: string }[] = [];
    const modified: { path: string; status: string }[] = [];
    const untracked: string[] = [];
    const conflicts: string[] = [];
    const allFiles: { path: string; status: string }[] = [];

    for (const line of lines) {
      if (!line.trim()) continue;

      // Branch headers
      if (line.startsWith("# branch.head ")) {
        branch = line.replace("# branch.head ", "");
      } else if (line.startsWith("# branch.ab ")) {
        const match = line.match(/\+(\d+) -(\d+)/);
        if (match) {
          ahead = parseInt(match[1], 10);
          behind = parseInt(match[2], 10);
        }
      } else if (line.startsWith("1 ") || line.startsWith("2 ")) {
        // Tracked changes: "1 XY sub mH mI mW hH hI path" or "2 XY ... path\torigPath"
        const parts = line.split(" ");
        const xy = parts[1];
        // path is the last space-separated token (for rename it has tab)
        let filePath: string;
        if (line.startsWith("2 ")) {
          // Rename: last element is "newPath\toldPath"
          const rest = parts.slice(9).join(" ");
          filePath = rest.split("\t")[0];
        } else {
          filePath = parts.slice(8).join(" ");
        }

        const indexStatus = xy[0];
        const worktreeStatus = xy[1];

        // Staged changes (index)
        if (indexStatus !== "." && indexStatus !== "?") {
          staged.push({ path: filePath, status: indexStatus });
        }
        // Worktree changes
        if (worktreeStatus !== "." && worktreeStatus !== "?") {
          modified.push({ path: filePath, status: worktreeStatus });
        }

        allFiles.push({ path: filePath, status: xy });
      } else if (line.startsWith("u ")) {
        // Unmerged/conflict
        const parts = line.split(" ");
        const filePath = parts.slice(10).join(" ");
        conflicts.push(filePath);
        allFiles.push({ path: filePath, status: "U" });
      } else if (line.startsWith("? ")) {
        // Untracked
        const filePath = line.substring(2);
        untracked.push(filePath);
        allFiles.push({ path: filePath, status: "?" });
      }
    }

    return {
      branch,
      ahead,
      behind,
      staged,
      modified,
      untracked,
      conflicts,
      isGitRepo: true,
      files: allFiles,
    };
  }

  async getBranches(projectId: string): Promise<{ current: string; branches: string[] }> {
    const cwd = this.getProjectPath(projectId);
    await this.ensureGitRepo(cwd);

    const output = await this.git(cwd, ["branch", "--no-color"]);
    const lines = output.split("\n").filter((l) => l.trim().length > 0);

    let current = "";
    const branches: string[] = [];
    for (const line of lines) {
      const name = line.replace(/^\*\s+/, "").trim();
      if (line.startsWith("*")) current = name;
      branches.push(name);
    }

    return { current, branches };
  }

  async getLog(projectId: string, limit = 20): Promise<{ hash: string; message: string; author: string; date: string }[]> {
    const cwd = this.getProjectPath(projectId);
    await this.ensureGitRepo(cwd);

    const safeLimit = Math.min(Math.max(1, limit), 100);
    const output = await this.git(cwd, [
      "log",
      `--max-count=${safeLimit}`,
      "--format=%H|%s|%an|%aI",
    ]);

    return output
      .split("\n")
      .filter((l) => l.trim().length > 0)
      .map((line) => {
        const [hash, message, author, date] = line.split("|");
        return { hash, message, author, date };
      });
  }

  async getDiff(projectId: string, file?: string): Promise<{ diff: string; original: string; modified: string }> {
    const cwd = this.getProjectPath(projectId);
    await this.ensureGitRepo(cwd);

    if (file) {
      validateFilePath(file);
    }

    // Get the unified diff
    const diffArgs = ["diff"];
    if (file) diffArgs.push("--", file);
    const diff = await this.git(cwd, diffArgs);

    // Get original (HEAD version) and modified (working tree) for side-by-side
    let original = "";
    let modified = "";
    if (file) {
      try {
        original = await this.git(cwd, ["show", `HEAD:${file}`]);
      } catch {
        original = ""; // New file
      }
      try {
        const { readFile } = await import("fs/promises");
        modified = await readFile(join(cwd, file), "utf-8");
      } catch {
        modified = ""; // Deleted file
      }
    }

    return { diff, original, modified };
  }

  async stage(projectId: string, files: string[]): Promise<void> {
    if (!files || files.length === 0) {
      throw new GitOperationError("No files specified for staging.");
    }
    if (files.length > MAX_FILES) {
      throw new GitOperationError(`Too many files (${files.length}). Maximum is ${MAX_FILES}.`);
    }
    for (const f of files) {
      validateFilePath(f);
    }

    const cwd = this.getProjectPath(projectId);
    await this.ensureGitRepo(cwd);
    await this.git(cwd, ["add", "--", ...files]);
  }

  async unstage(projectId: string, files: string[]): Promise<void> {
    if (!files || files.length === 0) {
      throw new GitOperationError("No files specified for unstaging.");
    }
    if (files.length > MAX_FILES) {
      throw new GitOperationError(`Too many files (${files.length}). Maximum is ${MAX_FILES}.`);
    }
    for (const f of files) {
      validateFilePath(f);
    }

    const cwd = this.getProjectPath(projectId);
    await this.ensureGitRepo(cwd);
    await this.git(cwd, ["restore", "--staged", "--", ...files]);
  }

  async pull(projectId: string): Promise<{ output: string }> {
    const cwd = this.getProjectPath(projectId);
    await this.ensureGitRepo(cwd);
    const output = await this.git(cwd, ["pull"], 30000);
    return { output: output.trim() };
  }

  async push(projectId: string): Promise<{ output: string }> {
    const cwd = this.getProjectPath(projectId);
    await this.ensureGitRepo(cwd);
    const output = await this.git(cwd, ["push"], 30000);
    return { output: output.trim() };
  }

  async checkout(projectId: string, branch: string): Promise<{ branch: string }> {
    validateBranchName(branch);
    const cwd = this.getProjectPath(projectId);
    await this.ensureGitRepo(cwd);

    await this.git(cwd, ["checkout", branch]);
    return { branch };
  }

  async createBranch(projectId: string, name: string, from?: string): Promise<{ branch: string }> {
    validateBranchName(name);
    if (from) validateBranchName(from);

    const cwd = this.getProjectPath(projectId);
    await this.ensureGitRepo(cwd);

    const args = ["checkout", "-b", name];
    if (from) args.push(from);
    await this.git(cwd, args);
    return { branch: name };
  }

  async commit(projectId: string, message: string, files: string[]): Promise<{ hash: string; message: string }> {
    validateCommitMessage(message);

    if (!files || files.length === 0) {
      throw new GitOperationError("No files specified for commit.");
    }
    if (files.length > MAX_FILES) {
      throw new GitOperationError(`Too many files (${files.length}). Maximum is ${MAX_FILES}.`);
    }
    for (const f of files) {
      validateFilePath(f);
    }

    const cwd = this.getProjectPath(projectId);
    await this.ensureGitRepo(cwd);

    await this.git(cwd, ["add", "--", ...files]);
    await this.git(cwd, ["commit", "-m", message]);

    const hashOutput = await this.git(cwd, ["rev-parse", "HEAD"]);
    return { hash: hashOutput.trim(), message };
  }
}
