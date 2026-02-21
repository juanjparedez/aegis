export class CreateAgentSessionDto {
    workspaceId!: string;
    /** @deprecated Use projectIds instead */
    projectId?: string;
    projectIds?: string[];
    taskId?: string;
    name!: string;
    goal!: string;
    llm?: string;
}

export class ApproveStepDto {
    // intentionally empty, action is in the route
}
