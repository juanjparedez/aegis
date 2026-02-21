import { describe, it, expect, afterEach } from "vitest";
import { TerminalService } from "./terminal.service.js";
import * as os from "os";

describe("TerminalService", () => {
  let service: TerminalService;

  afterEach(() => {
    // Clean up all sessions
    service?.onModuleDestroy();
  });

  function createService() {
    service = new TerminalService();
    return service;
  }

  describe("validateShell", () => {
    it("accepts allowed shells", () => {
      const svc = createService();
      expect(svc.validateShell("/bin/bash")).toBe("/bin/bash");
      expect(svc.validateShell("/bin/zsh")).toBe("/bin/zsh");
      expect(svc.validateShell("/bin/sh")).toBe("/bin/sh");
    });

    it("rejects disallowed shells", () => {
      const svc = createService();
      expect(() => svc.validateShell("/usr/bin/python3")).toThrow("Shell not allowed");
      expect(() => svc.validateShell("bash")).toThrow("Shell not allowed");
      expect(() => svc.validateShell("/bin/bash; rm -rf /")).toThrow("Shell not allowed");
    });
  });

  describe("validateCwd", () => {
    it("accepts valid directories", () => {
      const svc = createService();
      const home = os.homedir();
      expect(svc.validateCwd(home)).toBe(home);
      expect(svc.validateCwd("/tmp")).toBe("/tmp");
    });

    it("rejects blocked paths", () => {
      const svc = createService();
      expect(() => svc.validateCwd("/proc")).toThrow("Access denied");
      expect(() => svc.validateCwd("/sys")).toThrow("Access denied");
      expect(() => svc.validateCwd("/dev")).toThrow("Access denied");
      expect(() => svc.validateCwd("/proc/self")).toThrow("Access denied");
    });

    it("rejects non-existent directories", () => {
      const svc = createService();
      expect(() => svc.validateCwd("/nonexistent_dir_abc123")).toThrow("Directory not found");
    });
  });

  describe("validateInput", () => {
    it("accepts normal input", () => {
      const svc = createService();
      expect(() => svc.validateInput("ls -la\n")).not.toThrow();
    });

    it("rejects oversized input", () => {
      const svc = createService();
      const large = "x".repeat(5000);
      expect(() => svc.validateInput(large)).toThrow("exceeds maximum size");
    });
  });

  describe("create / kill / list", () => {
    it("creates a terminal session", () => {
      const svc = createService();
      const session = svc.create({ cwd: os.homedir() });
      expect(session.id).toBeTruthy();
      expect(session.cwd).toBe(os.homedir());
      expect(svc.sessionCount).toBe(1);
      expect(svc.list()).toHaveLength(1);
    });

    it("kills a session", () => {
      const svc = createService();
      const session = svc.create({ cwd: os.homedir() });
      expect(svc.kill(session.id)).toBe(true);
      expect(svc.sessionCount).toBe(0);
    });

    it("returns false for killing non-existent session", () => {
      const svc = createService();
      expect(svc.kill("nonexistent")).toBe(false);
    });

    it("throws when getting non-existent session", () => {
      const svc = createService();
      expect(() => svc.get("nonexistent")).toThrow("not found");
    });
  });

  describe("session limits", () => {
    it("enforces maximum session limit", () => {
      const svc = createService();
      for (let i = 0; i < 10; i++) {
        svc.create({ cwd: os.homedir() });
      }
      expect(() => svc.create({ cwd: os.homedir() })).toThrow("Maximum sessions");
    });
  });

  describe("resize", () => {
    it("resizes a terminal", () => {
      const svc = createService();
      const session = svc.create({ cwd: os.homedir() });
      // Should not throw
      expect(() => svc.resize(session.id, 120, 40)).not.toThrow();
    });

    it("clamps extreme values", () => {
      const svc = createService();
      const session = svc.create({ cwd: os.homedir() });
      // Should not throw even with extreme values
      expect(() => svc.resize(session.id, 1, 1)).not.toThrow();
      expect(() => svc.resize(session.id, 9999, 9999)).not.toThrow();
    });
  });
});
