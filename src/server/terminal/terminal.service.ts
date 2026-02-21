import { Injectable, OnModuleDestroy, Logger } from "@nestjs/common";
import * as pty from "node-pty";
import * as crypto from "crypto";
import * as path from "path";
import * as fs from "fs";

export interface TerminalSession {
  id: string;
  pty: pty.IPty;
  cwd: string;
  createdAt: number;
  lastActivity: number;
  workspaceId?: string;
  projectId?: string;
  name?: string;
}

const ALLOWED_SHELLS = ["/bin/bash", "/bin/zsh", "/bin/sh"];
const BLOCKED_PATHS = ["/proc", "/sys", "/dev", "/run", "/boot", "/root"];
const MAX_SESSIONS = 10;
const MAX_INPUT_BYTES = 4096;
const INACTIVITY_TIMEOUT_MS = 30 * 60 * 1000; // 30 minutes

@Injectable()
export class TerminalService implements OnModuleDestroy {
  private readonly logger = new Logger(TerminalService.name);
  private readonly sessions = new Map<string, TerminalSession>();
  private cleanupInterval: ReturnType<typeof setInterval> | null = null;

  constructor() {
    this.cleanupInterval = setInterval(() => this.cleanupInactive(), 60_000);
  }

  onModuleDestroy() {
    if (this.cleanupInterval) {
      clearInterval(this.cleanupInterval);
      this.cleanupInterval = null;
    }
    for (const [id] of this.sessions) {
      this.kill(id);
    }
  }

  validateShell(shell: string): string {
    if (!ALLOWED_SHELLS.includes(shell)) {
      throw new Error(`Shell not allowed: ${shell}. Allowed: ${ALLOWED_SHELLS.join(", ")}`);
    }
    return shell;
  }

  validateCwd(cwd: string): string {
    const resolved = path.resolve(cwd);
    for (const blocked of BLOCKED_PATHS) {
      if (resolved === blocked || resolved.startsWith(blocked + "/")) {
        throw new Error(`Access denied: ${blocked}`);
      }
    }
    if (!fs.existsSync(resolved) || !fs.statSync(resolved).isDirectory()) {
      throw new Error(`Directory not found: ${resolved}`);
    }
    return resolved;
  }

  validateInput(data: string): void {
    if (Buffer.byteLength(data, "utf8") > MAX_INPUT_BYTES) {
      throw new Error(`Input exceeds maximum size of ${MAX_INPUT_BYTES} bytes`);
    }
  }

  create(opts: { cwd: string; shell?: string; cols?: number; rows?: number; workspaceId?: string; projectId?: string; name?: string }): TerminalSession {
    if (this.sessions.size >= MAX_SESSIONS) {
      throw new Error(`Maximum sessions (${MAX_SESSIONS}) exceeded`);
    }

    const cwd = this.validateCwd(opts.cwd);
    const shell = this.validateShell(opts.shell || this.defaultShell());
    const cols = Math.min(Math.max(opts.cols || 80, 10), 500);
    const rows = Math.min(Math.max(opts.rows || 24, 2), 200);

    const id = crypto.randomUUID();
    const ptyProcess = pty.spawn(shell, [], {
      name: "xterm-256color",
      cols,
      rows,
      cwd,
      env: { ...process.env, TERM: "xterm-256color" } as Record<string, string>,
    });

    const session: TerminalSession = {
      id,
      pty: ptyProcess,
      cwd,
      createdAt: Date.now(),
      lastActivity: Date.now(),
      workspaceId: opts.workspaceId,
      projectId: opts.projectId,
      name: opts.name,
    };

    this.sessions.set(id, session);
    this.logger.log(`Terminal created: ${id} (shell=${shell}, cwd=${cwd})`);
    return session;
  }

  write(sessionId: string, data: string): void {
    this.validateInput(data);
    const session = this.get(sessionId);
    session.lastActivity = Date.now();
    session.pty.write(data);
  }

  resize(sessionId: string, cols: number, rows: number): void {
    const session = this.get(sessionId);
    const safeCols = Math.min(Math.max(cols, 10), 500);
    const safeRows = Math.min(Math.max(rows, 2), 200);
    session.pty.resize(safeCols, safeRows);
    session.lastActivity = Date.now();
  }

  kill(sessionId: string): boolean {
    const session = this.sessions.get(sessionId);
    if (!session) return false;
    try {
      session.pty.kill();
    } catch {
      // Already dead
    }
    this.sessions.delete(sessionId);
    this.logger.log(`Terminal killed: ${sessionId}`);
    return true;
  }

  get(sessionId: string): TerminalSession {
    const session = this.sessions.get(sessionId);
    if (!session) {
      throw new Error(`Terminal session not found: ${sessionId}`);
    }
    return session;
  }

  list(filter?: { workspaceId?: string; projectId?: string }): Array<{ id: string; cwd: string; createdAt: number; workspaceId?: string; projectId?: string; name?: string }> {
    let sessions = Array.from(this.sessions.values());
    if (filter?.workspaceId) {
      sessions = sessions.filter((s) => s.workspaceId === filter.workspaceId);
    }
    if (filter?.projectId) {
      sessions = sessions.filter((s) => s.projectId === filter.projectId);
    }
    return sessions.map((s) => ({
      id: s.id,
      cwd: s.cwd,
      createdAt: s.createdAt,
      workspaceId: s.workspaceId,
      projectId: s.projectId,
      name: s.name,
    }));
  }

  get sessionCount(): number {
    return this.sessions.size;
  }

  private defaultShell(): string {
    const envShell = process.env.SHELL;
    if (envShell && ALLOWED_SHELLS.includes(envShell)) return envShell;
    return "/bin/bash";
  }

  private cleanupInactive(): void {
    const now = Date.now();
    for (const [id, session] of this.sessions) {
      if (now - session.lastActivity > INACTIVITY_TIMEOUT_MS) {
        this.logger.warn(`Terminal ${id} timed out (inactive ${Math.round((now - session.lastActivity) / 60000)}min)`);
        this.kill(id);
      }
    }
  }
}
