import { Controller, Get, Post, Body, Query, HttpException, Inject } from "@nestjs/common";
import { FileSystemService } from "./filesystem.service.js";
import { BrowseService } from "./browse.service.js";

@Controller("api/filesystem")
export class FileSystemController {
    constructor(
        @Inject(FileSystemService) private readonly fsService: FileSystemService,
        @Inject(BrowseService) private readonly browseService: BrowseService,
    ) {}

    @Get("roots")
    async roots() {
        return this.browseService.getRoots();
    }

    @Get("browse")
    async browse(@Query("path") browsePath: string) {
        if (!browsePath) throw new HttpException("path is required", 400);
        try {
            return await this.browseService.browse(browsePath);
        } catch (err: any) {
            throw new HttpException(err.message || "Browse failed", 400);
        }
    }

    @Get("list")
    async list(
        @Query("projectPath") projectPath: string,
        @Query("path") relativePath: string = "",
    ) {
        if (!projectPath) throw new HttpException("projectPath is required", 400);
        return this.fsService.listFiles(projectPath, relativePath);
    }

    @Get("content")
    async read(
        @Query("projectPath") projectPath: string,
        @Query("path") relativePath: string,
    ) {
        if (!projectPath) throw new HttpException("projectPath is required", 400);
        if (!relativePath) throw new HttpException("path is required", 400);
        const content = await this.fsService.readFile(projectPath, relativePath);
        return { content };
    }

    @Post("content")
    async write(
        @Body() body: { projectPath: string; path: string; content: string },
    ) {
        if (!body.projectPath) throw new HttpException("projectPath is required", 400);
        if (!body.path) throw new HttpException("path is required", 400);

        // content can be empty string
        if (typeof body.content !== "string") throw new HttpException("content must be a string", 400);

        await this.fsService.writeFile(body.projectPath, body.path, body.content);
        return { success: true };
    }

    @Post("create")
    async create(
        @Body() body: { projectPath: string; path: string; type: "file" | "directory" },
    ) {
        if (!body.projectPath) throw new HttpException("projectPath is required", 400);
        if (!body.path) throw new HttpException("path is required", 400);
        if (!body.type || !["file", "directory"].includes(body.type)) {
            throw new HttpException("type must be 'file' or 'directory'", 400);
        }

        await this.fsService.createFileOrDir(body.projectPath, body.path, body.type);
        return { success: true };
    }

    @Post("delete")
    async deleteItem(
        @Body() body: { projectPath: string; path: string },
    ) {
        if (!body.projectPath) throw new HttpException("projectPath is required", 400);
        if (!body.path) throw new HttpException("path is required", 400);

        await this.fsService.deleteFileOrDir(body.projectPath, body.path);
        return { success: true };
    }

    @Post("rename")
    async rename(
        @Body() body: { projectPath: string; oldPath: string; newPath: string },
    ) {
        if (!body.projectPath) throw new HttpException("projectPath is required", 400);
        if (!body.oldPath) throw new HttpException("oldPath is required", 400);
        if (!body.newPath) throw new HttpException("newPath is required", 400);

        await this.fsService.renameFileOrDir(body.projectPath, body.oldPath, body.newPath);
        return { success: true };
    }
}
