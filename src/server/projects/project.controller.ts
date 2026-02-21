import { Controller, Get, Post, Patch, Delete, Body, Param, Query, HttpException, Inject } from "@nestjs/common";
import { ProjectService } from "./project.service.js";
import { AiCategorizeService } from "./ai-categorize.service.js";
import { ProjectNotFoundError, AegisError } from "../../core/errors.js";
import type { CreateProjectDto, UpdateProjectDto } from "./project.dto.js";
import type { AiCategorizeRequestDto } from "./ai-categorize.dto.js";

@Controller("api/projects")
export class ProjectController {
    constructor(
        @Inject(ProjectService) private readonly projectService: ProjectService,
        @Inject(AiCategorizeService) private readonly aiCategorizeService: AiCategorizeService,
    ) { }

    @Post()
    async create(@Body() body: CreateProjectDto) {
        if (!body.name || !body.path) {
            throw new HttpException({ error: "name y path son requeridos" }, 400);
        }
        return this.projectService.create(body);
    }

    @Get()
    list(@Query("workspaceId") workspaceId?: string) {
        return this.projectService.list(workspaceId);
    }

    @Post(":id/ai-categorize")
    async aiCategorize(@Param("id") id: string, @Body() body: AiCategorizeRequestDto) {
        try {
            return await this.aiCategorizeService.categorize(id, body);
        } catch (err) {
            if (err instanceof ProjectNotFoundError) {
                throw new HttpException({ error: err.message, code: err.code }, err.statusCode);
            }
            if (err instanceof AegisError) {
                throw new HttpException({ error: err.message, code: err.code }, err.statusCode);
            }
            throw err;
        }
    }

    @Get(":id")
    getById(@Param("id") id: string) {
        try {
            return this.projectService.getById(id);
        } catch (err) {
            if (err instanceof ProjectNotFoundError) {
                throw new HttpException({ error: err.message, code: err.code }, err.statusCode);
            }
            throw err;
        }
    }

    @Patch(":id")
    async update(@Param("id") id: string, @Body() body: UpdateProjectDto) {
        try {
            return await this.projectService.update(id, body);
        } catch (err) {
            if (err instanceof ProjectNotFoundError) {
                throw new HttpException({ error: err.message, code: err.code }, err.statusCode);
            }
            throw err;
        }
    }

    @Post(":id/analyze")
    async analyze(@Param("id") id: string) {
        try {
            return await this.projectService.analyze(id);
        } catch (err) {
            if (err instanceof ProjectNotFoundError) {
                throw new HttpException({ error: err.message, code: err.code }, err.statusCode);
            }
            throw err;
        }
    }

    @Delete(":id")
    delete(@Param("id") id: string) {
        try {
            this.projectService.delete(id);
            return { deleted: true };
        } catch (err) {
            if (err instanceof ProjectNotFoundError) {
                throw new HttpException({ error: err.message, code: err.code }, err.statusCode);
            }
            throw err;
        }
    }
}
