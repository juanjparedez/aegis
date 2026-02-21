import type { AgentStepType } from "../db/agent-store.interface.js";

export interface AgentProjectContext {
    id: string;
    name: string;
    path: string;
    stack: string[];
    category: string;
}

export interface PlanStep {
    type: AgentStepType;
    description: string;
    input?: unknown;
    requiresApproval: boolean;
}

const READ_ONLY_TYPES: Set<AgentStepType> = new Set(["read_file", "search", "analyze"]);
const DESTRUCTIVE_TYPES: Set<AgentStepType> = new Set(["suggest_edit", "run_command", "create_task"]);

export function generatePlan(goal: string, projects?: AgentProjectContext[]): PlanStep[] {
    const steps: PlanStep[] = [];
    const hasProjects = projects && projects.length > 0;

    // Step 1: Always analyze the goal
    steps.push({
        type: "analyze",
        description: `Analizar objetivo: ${goal}`,
        input: { goal, projects: hasProjects ? projects : undefined },
        requiresApproval: false,
    });

    // Step 2: Search for relevant files (per project if multi-project)
    if (hasProjects) {
        for (const project of projects) {
            steps.push({
                type: "search",
                description: `Buscar archivos relevantes en ${project.name}`,
                input: { query: goal, projectId: project.id, path: project.path },
                requiresApproval: false,
            });
        }
    } else {
        steps.push({
            type: "search",
            description: "Buscar archivos relevantes",
            input: { query: goal },
            requiresApproval: false,
        });
    }

    // Step 3: Read key files
    steps.push({
        type: "read_file",
        description: "Leer archivos clave identificados",
        requiresApproval: false,
    });

    // Step 4: Suggest edits (requires approval)
    steps.push({
        type: "suggest_edit",
        description: "Sugerir cambios basados en el analisis",
        requiresApproval: true,
    });

    // Step 5: Create tasks for follow-up (requires approval)
    steps.push({
        type: "create_task",
        description: "Crear tareas de seguimiento si es necesario",
        requiresApproval: true,
    });

    return steps;
}

export function isReadOnly(type: AgentStepType): boolean {
    return READ_ONLY_TYPES.has(type);
}

export function isDestructive(type: AgentStepType): boolean {
    return DESTRUCTIVE_TYPES.has(type);
}

export function shouldAutoApprove(type: AgentStepType): boolean {
    return isReadOnly(type);
}
