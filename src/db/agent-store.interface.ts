export type AgentSessionStatus = "planning" | "awaiting_approval" | "executing" | "paused" | "completed" | "failed" | "cancelled";
export type AgentStepType = "read_file" | "suggest_edit" | "run_command" | "create_task" | "search" | "analyze";
export type AgentStepStatus = "pending" | "approved" | "rejected" | "executing" | "completed" | "failed" | "skipped";

export interface AgentSession {
    id: string;
    workspaceId: string;
    /** @deprecated Use projectIds instead */
    projectId: string | null;
    projectIds: string[];
    taskId: string | null;
    name: string;
    llm: string;
    status: AgentSessionStatus;
    plan: unknown | null;
    context: unknown | null;
    createdAt: string;
    updatedAt: string;
}

export interface AgentStep {
    id: number;
    sessionId: string;
    seq: number;
    type: AgentStepType;
    description: string;
    input: unknown | null;
    output: unknown | null;
    status: AgentStepStatus;
    requiresApproval: boolean;
    approvedAt: string | null;
    executedAt: string | null;
    error: string | null;
}

export interface CreateAgentSessionInput {
    workspaceId: string;
    /** @deprecated Use projectIds instead */
    projectId?: string;
    projectIds?: string[];
    taskId?: string;
    name: string;
    llm?: string;
}

export interface UpdateAgentSessionInput {
    status?: AgentSessionStatus;
    plan?: unknown;
    context?: unknown;
}

export interface CreateAgentStepInput {
    sessionId: string;
    seq: number;
    type: AgentStepType;
    description: string;
    input?: unknown;
    requiresApproval?: boolean;
}

export interface UpdateAgentStepInput {
    status?: AgentStepStatus;
    output?: unknown;
    approvedAt?: string;
    executedAt?: string;
    error?: string;
}

export interface AgentSessionFilter {
    workspaceId?: string;
    status?: AgentSessionStatus;
    projectId?: string;
}

export interface IAgentStore {
    createSession(input: CreateAgentSessionInput): AgentSession;
    getSession(id: string): AgentSession | null;
    listSessions(filter?: AgentSessionFilter): AgentSession[];
    updateSession(id: string, input: UpdateAgentSessionInput): AgentSession | null;
    deleteSession(id: string): boolean;

    createStep(input: CreateAgentStepInput): AgentStep;
    getStep(id: number): AgentStep | null;
    listSteps(sessionId: string): AgentStep[];
    updateStep(id: number, input: UpdateAgentStepInput): AgentStep | null;
    getPendingApprovalSteps(sessionId: string): AgentStep[];
}
