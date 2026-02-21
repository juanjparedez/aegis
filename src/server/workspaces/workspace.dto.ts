export class CreateWorkspaceDto {
    name!: string;
    description?: string;
    icon?: string;
    color?: string;
}

export class UpdateWorkspaceDto {
    name?: string;
    description?: string;
    icon?: string;
    color?: string;
}
