export class CreateProjectDto {
    name!: string;
    path!: string;
    description?: string;
    workspaceId?: string;
}

export class UpdateProjectDto {
    name?: string;
    path?: string;
    description?: string;
    workspaceId?: string;
}
