import { Injectable } from "@nestjs/common";
import * as fs from "fs/promises";
import * as path from "path";
import * as os from "os";
import type { FolderRoot, FolderEntry } from "./browse.dto.js";

const BLOCKED_PATHS = ["/proc", "/sys", "/dev", "/run", "/boot", "/root"];
const HIDDEN_OR_IGNORED = new Set(["node_modules", ".git", ".cache", ".local", ".npm"]);

@Injectable()
export class BrowseService {
  async getRoots(): Promise<FolderRoot[]> {
    const roots: FolderRoot[] = [];

    // WSL home
    const home = os.homedir();
    roots.push({ label: "Home", path: home, type: "wsl" });

    // Windows drives mounted at /mnt/
    try {
      const mntEntries = await fs.readdir("/mnt", { withFileTypes: true });
      for (const entry of mntEntries) {
        if (entry.isDirectory() && /^[a-z]$/i.test(entry.name)) {
          const drivePath = `/mnt/${entry.name}`;
          roots.push({
            label: `Windows (${entry.name.toUpperCase()}:)`,
            path: drivePath,
            type: "windows",
          });
        }
      }
    } catch {
      // /mnt doesn't exist or not accessible (not WSL)
    }

    return roots;
  }

  async browse(absolutePath: string): Promise<FolderEntry[]> {
    this.validatePath(absolutePath);

    const resolved = path.resolve(absolutePath);
    this.validatePath(resolved); // re-check after resolve

    const entries: FolderEntry[] = [];

    const dirEntries = await fs.readdir(resolved, { withFileTypes: true });
    for (const entry of dirEntries) {
      if (!entry.isDirectory()) continue;
      if (entry.name.startsWith(".")) continue;
      if (HIDDEN_OR_IGNORED.has(entry.name)) continue;

      const fullPath = path.join(resolved, entry.name);
      let hasChildren = false;
      try {
        const subEntries = await fs.readdir(fullPath, { withFileTypes: true });
        hasChildren = subEntries.some(
          (e) => e.isDirectory() && !e.name.startsWith(".") && !HIDDEN_OR_IGNORED.has(e.name),
        );
      } catch {
        // Permission denied or similar
      }

      entries.push({ name: entry.name, path: fullPath, hasChildren });
    }

    entries.sort((a, b) => a.name.localeCompare(b.name));
    return entries;
  }

  private validatePath(p: string): void {
    if (!p.startsWith("/")) {
      throw new Error("Path must be absolute");
    }

    const normalized = path.resolve(p);
    for (const blocked of BLOCKED_PATHS) {
      if (normalized === blocked || normalized.startsWith(blocked + "/")) {
        throw new Error(`Access denied: ${blocked}`);
      }
    }
  }
}
