import { Injectable, Inject } from "@nestjs/common";
import { PROJECT_TOKEN } from "../../db/db.module.js";
import type { IProjectStore, Project, CreateProjectInput, UpdateProjectInput } from "../../db/project-store.interface.js";
import { ProjectNotFoundError } from "../../core/errors.js";
import type { CreateProjectDto, UpdateProjectDto } from "./project.dto.js";
import { ProjectAnalyzerService } from "./project-analyzer.service.js";

@Injectable()
export class ProjectService {
    constructor(
        @Inject(PROJECT_TOKEN) private projectStore: IProjectStore,
        @Inject(ProjectAnalyzerService) private analyzer: ProjectAnalyzerService,
    ) { }

    async create(dto: CreateProjectDto): Promise<Project> {
        const input: CreateProjectInput = {
            name: dto.name,
            path: dto.path,
            description: dto.description,
            workspaceId: dto.workspaceId,
        };
        const project = this.projectStore.create(input);

        // Auto-analyze, fail silently
        try {
            const analysis = await this.analyzer.analyze(project.path);
            return this.projectStore.updateAnalysis(project.id, analysis) ?? project;
        } catch {
            return project;
        }
    }

    getById(id: string): Project {
        const project = this.projectStore.getById(id);
        if (!project) throw new ProjectNotFoundError(id);
        return project;
    }

    list(workspaceId?: string): Project[] {
        if (workspaceId) {
            return this.projectStore.listByWorkspace(workspaceId);
        }
        return this.projectStore.list();
    }

    async update(id: string, dto: UpdateProjectDto): Promise<Project> {
        const existing = this.projectStore.getById(id);
        if (!existing) throw new ProjectNotFoundError(id);

        const input: UpdateProjectInput = {};
        if (dto.name !== undefined) input.name = dto.name;
        if (dto.path !== undefined) input.path = dto.path;
        if (dto.description !== undefined) input.description = dto.description;
        if (dto.workspaceId !== undefined) input.workspaceId = dto.workspaceId;

        const updated = this.projectStore.update(id, input)!;

        // Re-analyze if path changed
        if (dto.path !== undefined && dto.path !== existing.path) {
            try {
                const analysis = await this.analyzer.analyze(updated.path);
                return this.projectStore.updateAnalysis(updated.id, analysis) ?? updated;
            } catch {
                return updated;
            }
        }

        return updated;
    }

    async analyze(id: string): Promise<Project> {
        const project = this.projectStore.getById(id);
        if (!project) throw new ProjectNotFoundError(id);

        const analysis = await this.analyzer.analyze(project.path);
        return this.projectStore.updateAnalysis(project.id, analysis) ?? project;
    }

    delete(id: string): void {
        const deleted = this.projectStore.delete(id);
        if (!deleted) throw new ProjectNotFoundError(id);
    }
}
