import { Controller, Get, Post, Patch, Delete, Body, Param, HttpException, Inject } from "@nestjs/common";
import { WorkspaceService } from "./workspace.service.js";
import { WorkspaceNotFoundError, WorkspaceDeleteDefaultError, AegisError } from "../../core/errors.js";
import type { CreateWorkspaceDto, UpdateWorkspaceDto } from "./workspace.dto.js";

@Controller("api/workspaces")
export class WorkspaceController {
    constructor(@Inject(WorkspaceService) private readonly workspaceService: WorkspaceService) {}

    @Post()
    create(@Body() body: CreateWorkspaceDto) {
        if (!body.name) {
            throw new HttpException({ error: "name es requerido" }, 400);
        }
        return this.workspaceService.create(body);
    }

    @Get()
    list() {
        return this.workspaceService.list();
    }

    @Get(":id/settings")
    getSettings(@Param("id") id: string) {
        try {
            return this.workspaceService.getSettings(id);
        } catch (err) {
            if (err instanceof AegisError) {
                throw new HttpException({ error: err.message, code: err.code }, err.statusCode);
            }
            throw err;
        }
    }

    @Patch(":id/settings")
    updateSettings(@Param("id") id: string, @Body() body: { defaultLlm?: string; defaultSensitivity?: string; terminalShell?: string | null }) {
        try {
            return this.workspaceService.updateSettings(id, body);
        } catch (err) {
            if (err instanceof AegisError) {
                throw new HttpException({ error: err.message, code: err.code }, err.statusCode);
            }
            throw err;
        }
    }

    @Get(":id/projects")
    getProjects(@Param("id") id: string) {
        try {
            return this.workspaceService.getProjects(id);
        } catch (err) {
            if (err instanceof AegisError) {
                throw new HttpException({ error: err.message, code: err.code }, err.statusCode);
            }
            throw err;
        }
    }

    @Get(":id")
    getById(@Param("id") id: string) {
        try {
            return this.workspaceService.getById(id);
        } catch (err) {
            if (err instanceof WorkspaceNotFoundError) {
                throw new HttpException({ error: err.message, code: err.code }, err.statusCode);
            }
            throw err;
        }
    }

    @Patch(":id")
    update(@Param("id") id: string, @Body() body: UpdateWorkspaceDto) {
        try {
            return this.workspaceService.update(id, body);
        } catch (err) {
            if (err instanceof AegisError) {
                throw new HttpException({ error: err.message, code: err.code }, err.statusCode);
            }
            throw err;
        }
    }

    @Delete(":id")
    delete(@Param("id") id: string) {
        try {
            this.workspaceService.delete(id);
            return { deleted: true };
        } catch (err) {
            if (err instanceof AegisError) {
                throw new HttpException({ error: err.message, code: err.code }, err.statusCode);
            }
            throw err;
        }
    }
}
