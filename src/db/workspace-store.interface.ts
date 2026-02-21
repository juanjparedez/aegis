export interface Workspace {
    id: string;
    name: string;
    description: string | null;
    icon: string | null;
    color: string;
    isDefault: boolean;
    createdAt: string;
    updatedAt: string;
}

export interface CreateWorkspaceInput {
    name: string;
    description?: string;
    icon?: string;
    color?: string;
}

export interface UpdateWorkspaceInput {
    name?: string;
    description?: string;
    icon?: string;
    color?: string;
}

export interface IWorkspaceStore {
    create(input: CreateWorkspaceInput): Workspace;
    getById(id: string): Workspace | null;
    list(): Workspace[];
    update(id: string, input: UpdateWorkspaceInput): Workspace | null;
    delete(id: string): boolean;
    getDefault(): Workspace | null;
}
