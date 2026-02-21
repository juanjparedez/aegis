export interface ProjectAnalysis {
    stack: string[];
    category: string;
    summary: string | null;
    keyFiles: Record<string, string>;
    detectedLanguages: string[];
    dependencies: { runtime: string[]; dev: string[] };
    analyzedAt: string;
}

export interface Project {
    id: string;
    name: string;
    path: string;
    description: string | null;
    workspaceId: string | null;
    analysis: ProjectAnalysis | null;
    createdAt: string;
    updatedAt: string;
}

export interface CreateProjectInput {
    name: string;
    path: string;
    description?: string;
    workspaceId?: string;
}

export interface UpdateProjectInput {
    name?: string;
    path?: string;
    description?: string;
    workspaceId?: string;
}

export interface UpdateProjectAnalysisInput {
    stack: string[];
    category: string;
    summary: string | null;
    keyFiles: Record<string, string>;
    detectedLanguages: string[];
    dependencies: { runtime: string[]; dev: string[] };
}

export interface IProjectStore {
    create(input: CreateProjectInput): Project;
    getById(id: string): Project | null;
    list(): Project[];
    listByWorkspace(workspaceId: string): Project[];
    update(id: string, input: UpdateProjectInput): Project | null;
    updateAnalysis(id: string, analysis: UpdateProjectAnalysisInput): Project | null;
    delete(id: string): boolean;
}
