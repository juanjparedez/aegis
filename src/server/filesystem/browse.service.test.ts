import { describe, it, expect, beforeAll, afterAll } from "vitest";
import * as fs from "fs/promises";
import * as path from "path";
import * as os from "os";
import { BrowseService } from "./browse.service.js";

describe("BrowseService", () => {
  const service = new BrowseService();
  let tmpDir: string;
  let subDir: string;
  let nestedDir: string;
  let hiddenDir: string;
  let nodeModulesDir: string;

  beforeAll(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "browse-test-"));
    subDir = path.join(tmpDir, "projects");
    nestedDir = path.join(subDir, "myapp");
    hiddenDir = path.join(tmpDir, ".hidden");
    nodeModulesDir = path.join(tmpDir, "node_modules");

    await fs.mkdir(subDir);
    await fs.mkdir(nestedDir);
    await fs.mkdir(hiddenDir);
    await fs.mkdir(nodeModulesDir);
    // Create a regular file to ensure it's filtered out
    await fs.writeFile(path.join(tmpDir, "readme.txt"), "hello");
  });

  afterAll(async () => {
    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  describe("getRoots", () => {
    it("should return at least the home directory", async () => {
      const roots = await service.getRoots();
      expect(roots.length).toBeGreaterThanOrEqual(1);
      const home = roots.find((r) => r.label === "Home");
      expect(home).toBeDefined();
      expect(home!.path).toBe(os.homedir());
      expect(home!.type).toBe("wsl");
    });
  });

  describe("browse", () => {
    it("should list only directories", async () => {
      const entries = await service.browse(tmpDir);
      // readme.txt should not appear
      expect(entries.every((e) => !e.name.includes("readme"))).toBe(true);
      // "projects" should appear
      expect(entries.find((e) => e.name === "projects")).toBeDefined();
    });

    it("should filter hidden directories", async () => {
      const entries = await service.browse(tmpDir);
      expect(entries.find((e) => e.name === ".hidden")).toBeUndefined();
    });

    it("should filter node_modules", async () => {
      const entries = await service.browse(tmpDir);
      expect(entries.find((e) => e.name === "node_modules")).toBeUndefined();
    });

    it("should report hasChildren correctly", async () => {
      const entries = await service.browse(tmpDir);
      const projects = entries.find((e) => e.name === "projects");
      expect(projects).toBeDefined();
      expect(projects!.hasChildren).toBe(true);

      // nestedDir "myapp" has no subdirectories
      const nested = await service.browse(subDir);
      const myapp = nested.find((e) => e.name === "myapp");
      expect(myapp).toBeDefined();
      expect(myapp!.hasChildren).toBe(false);
    });

    it("should return full paths", async () => {
      const entries = await service.browse(tmpDir);
      const projects = entries.find((e) => e.name === "projects");
      expect(projects!.path).toBe(path.join(tmpDir, "projects"));
    });

    it("should sort entries alphabetically", async () => {
      // Create dirs in random order
      const extraDir = path.join(tmpDir, "alpha");
      await fs.mkdir(extraDir);
      const entries = await service.browse(tmpDir);
      const names = entries.map((e) => e.name);
      expect(names).toEqual([...names].sort());
      await fs.rm(extraDir, { recursive: true });
    });

    it("should reject relative paths", async () => {
      await expect(service.browse("relative/path")).rejects.toThrow("Path must be absolute");
    });

    it("should reject path traversal", async () => {
      // Even though the input starts with /, resolve should normalize it
      await expect(service.browse("/proc/../proc")).rejects.toThrow("Access denied");
    });

    it("should block /proc", async () => {
      await expect(service.browse("/proc")).rejects.toThrow("Access denied: /proc");
    });

    it("should block /sys", async () => {
      await expect(service.browse("/sys")).rejects.toThrow("Access denied: /sys");
    });

    it("should block /dev", async () => {
      await expect(service.browse("/dev")).rejects.toThrow("Access denied: /dev");
    });
  });
});
