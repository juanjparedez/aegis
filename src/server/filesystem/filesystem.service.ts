import { Injectable, HttpException } from "@nestjs/common";
import * as fs from "fs/promises";
import * as path from "path";

export interface FileEntry {
    name: string;
    type: "file" | "directory";
    size?: number;
    updatedAt: string;
}

@Injectable()
export class FileSystemService {
    async listFiles(projectPath: string, relativePath: string = ""): Promise<FileEntry[]> {
        const fullPath = this.resolvePath(projectPath, relativePath);
        try {
            const stats = await fs.stat(fullPath);
            if (!stats.isDirectory()) {
                throw new HttpException("Path is not a directory", 400);
            }

            const files = await fs.readdir(fullPath, { withFileTypes: true });
            const entries: FileEntry[] = [];

            for (const file of files) {
                // Skip hidden files/dirs (simple rule for now)
                if (file.name.startsWith(".")) continue;
                // Skip node_modules to avoid massive lists
                if (file.name === "node_modules") continue;

                const fileStat = await fs.stat(path.join(fullPath, file.name));
                entries.push({
                    name: file.name,
                    type: file.isDirectory() ? "directory" : "file",
                    size: file.isDirectory() ? undefined : fileStat.size,
                    updatedAt: fileStat.mtime.toISOString(),
                });
            }

            // Sort: directories first, then files by name
            return entries.sort((a, b) => {
                if (a.type === b.type) return a.name.localeCompare(b.name);
                return a.type === "directory" ? -1 : 1;
            });
        } catch (err) {
            if (err instanceof HttpException) throw err;
            throw new HttpException(`Failed to list files: ${err instanceof Error ? err.message : "Unknown error"}`, 500);
        }
    }

    async readFile(projectPath: string, relativePath: string): Promise<string> {
        const fullPath = this.resolvePath(projectPath, relativePath);
        try {
            const stats = await fs.stat(fullPath);
            if (!stats.isFile()) {
                throw new HttpException("Path is not a file", 400);
            }
            return fs.readFile(fullPath, "utf-8");
        } catch (err) {
            if ((err as any).code === 'ENOENT') {
                throw new HttpException("File not found", 404);
            }
            if (err instanceof HttpException) throw err;
            throw new HttpException(`Failed to read file: ${err instanceof Error ? err.message : "Unknown error"}`, 500);
        }
    }

    async writeFile(projectPath: string, relativePath: string, content: string): Promise<void> {
        const fullPath = this.resolvePath(projectPath, relativePath);
        try {
            // Ensure directory exists
            await fs.mkdir(path.dirname(fullPath), { recursive: true });
            await fs.writeFile(fullPath, content, "utf-8");
        } catch (err) {
            if (err instanceof HttpException) throw err;
            throw new HttpException(`Failed to write file: ${err instanceof Error ? err.message : "Unknown error"}`, 500);
        }
    }

    async createFileOrDir(projectPath: string, relativePath: string, type: "file" | "directory"): Promise<void> {
        const fullPath = this.resolvePath(projectPath, relativePath);
        try {
            if (type === "directory") {
                await fs.mkdir(fullPath, { recursive: true });
            } else {
                // Ensure parent dir exists
                await fs.mkdir(path.dirname(fullPath), { recursive: true });
                await fs.writeFile(fullPath, "", "utf-8");
            }
        } catch (err) {
            if (err instanceof HttpException) throw err;
            throw new HttpException(`Failed to create ${type}: ${err instanceof Error ? err.message : "Unknown error"}`, 500);
        }
    }

    async deleteFileOrDir(projectPath: string, relativePath: string): Promise<void> {
        const fullPath = this.resolvePath(projectPath, relativePath);
        try {
            const stats = await fs.stat(fullPath);
            if (stats.isDirectory()) {
                await fs.rm(fullPath, { recursive: true });
            } else {
                await fs.unlink(fullPath);
            }
        } catch (err) {
            if ((err as any).code === 'ENOENT') {
                throw new HttpException("Path not found", 404);
            }
            if (err instanceof HttpException) throw err;
            throw new HttpException(`Failed to delete: ${err instanceof Error ? err.message : "Unknown error"}`, 500);
        }
    }

    async renameFileOrDir(projectPath: string, oldRelativePath: string, newRelativePath: string): Promise<void> {
        const oldFullPath = this.resolvePath(projectPath, oldRelativePath);
        const newFullPath = this.resolvePath(projectPath, newRelativePath);
        try {
            // Ensure destination parent dir exists
            await fs.mkdir(path.dirname(newFullPath), { recursive: true });
            await fs.rename(oldFullPath, newFullPath);
        } catch (err) {
            if ((err as any).code === 'ENOENT') {
                throw new HttpException("Source path not found", 404);
            }
            if (err instanceof HttpException) throw err;
            throw new HttpException(`Failed to rename: ${err instanceof Error ? err.message : "Unknown error"}`, 500);
        }
    }

    private resolvePath(projectPath: string, relativePath: string): string {
        // Prevent directory traversal in relativePath
        const safeRelative = path.normalize(relativePath).replace(/^(\.\.(\/|\\|$))+/, "");
        const fullPath = path.resolve(projectPath, safeRelative);

        if (!fullPath.startsWith(path.resolve(projectPath))) {
            throw new HttpException("Access denied: Path outside project directory", 403);
        }

        return fullPath;
    }
}
