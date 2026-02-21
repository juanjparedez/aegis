import { Injectable, Inject } from "@nestjs/common";
import { WORKSPACE_TOKEN, PROJECT_TOKEN, WORKSPACE_SETTINGS_TOKEN } from "../../db/db.module.js";
import type { IWorkspaceStore, Workspace } from "../../db/workspace-store.interface.js";
import type { IProjectStore, Project } from "../../db/project-store.interface.js";
import type { IWorkspaceSettingsStore, WorkspaceSettings, UpdateWorkspaceSettingsInput } from "../../db/workspace-settings-store.interface.js";
import { WorkspaceNotFoundError, WorkspaceDeleteDefaultError } from "../../core/errors.js";
import type { CreateWorkspaceDto, UpdateWorkspaceDto } from "./workspace.dto.js";

@Injectable()
export class WorkspaceService {
    constructor(
        @Inject(WORKSPACE_TOKEN) private workspaceStore: IWorkspaceStore,
        @Inject(PROJECT_TOKEN) private projectStore: IProjectStore,
        @Inject(WORKSPACE_SETTINGS_TOKEN) private settingsStore: IWorkspaceSettingsStore,
    ) {}

    create(dto: CreateWorkspaceDto): Workspace {
        return this.workspaceStore.create({
            name: dto.name,
            description: dto.description,
            icon: dto.icon,
            color: dto.color,
        });
    }

    getById(id: string): Workspace {
        const ws = this.workspaceStore.getById(id);
        if (!ws) throw new WorkspaceNotFoundError(id);
        return ws;
    }

    list(): Workspace[] {
        return this.workspaceStore.list();
    }

    update(id: string, dto: UpdateWorkspaceDto): Workspace {
        const updated = this.workspaceStore.update(id, {
            name: dto.name,
            description: dto.description,
            icon: dto.icon,
            color: dto.color,
        });
        if (!updated) throw new WorkspaceNotFoundError(id);
        return updated;
    }

    delete(id: string): void {
        const ws = this.workspaceStore.getById(id);
        if (!ws) throw new WorkspaceNotFoundError(id);
        if (ws.isDefault) throw new WorkspaceDeleteDefaultError();

        this.workspaceStore.delete(id);
    }

    getProjects(id: string): Project[] {
        const ws = this.workspaceStore.getById(id);
        if (!ws) throw new WorkspaceNotFoundError(id);
        return this.projectStore.listByWorkspace(id);
    }

    getSettings(id: string): WorkspaceSettings {
        const ws = this.workspaceStore.getById(id);
        if (!ws) throw new WorkspaceNotFoundError(id);
        return this.settingsStore.get(id);
    }

    updateSettings(id: string, input: UpdateWorkspaceSettingsInput): WorkspaceSettings {
        const ws = this.workspaceStore.getById(id);
        if (!ws) throw new WorkspaceNotFoundError(id);
        return this.settingsStore.upsert(id, input);
    }
}
