import { Injectable, Inject } from "@nestjs/common";
import { AGENT_TOKEN, PROJECT_TOKEN } from "../../db/db.module.js";
import type { IAgentStore, AgentSession, AgentStep, AgentSessionFilter } from "../../db/agent-store.interface.js";
import type { IProjectStore } from "../../db/project-store.interface.js";
import { AgentSessionNotFoundError, AgentStepNotFoundError } from "../../core/errors.js";
import { generatePlan, shouldAutoApprove } from "../../agents/agent.engine.js";
import type { AgentProjectContext } from "../../agents/agent.engine.js";
import type { CreateAgentSessionDto } from "./agent.dto.js";

@Injectable()
export class AgentService {
    constructor(
        @Inject(AGENT_TOKEN) private agentStore: IAgentStore,
        @Inject(PROJECT_TOKEN) private projectStore: IProjectStore,
    ) {}

    create(dto: CreateAgentSessionDto): { session: AgentSession; steps: AgentStep[] } {
        // Normalize projectId → projectIds for backward compat
        const projectIds = dto.projectIds ?? (dto.projectId ? [dto.projectId] : []);

        const session = this.agentStore.createSession({
            workspaceId: dto.workspaceId,
            projectIds,
            taskId: dto.taskId,
            name: dto.name,
            llm: dto.llm,
        });

        // Build AgentProjectContext[] from project store
        const projectContexts: AgentProjectContext[] = [];
        for (const pid of projectIds) {
            const project = this.projectStore.getById(pid);
            if (project) {
                projectContexts.push({
                    id: project.id,
                    name: project.name,
                    path: project.path,
                    stack: project.analysis?.stack ?? [],
                    category: project.analysis?.category ?? "",
                });
            }
        }

        const plan = generatePlan(dto.goal, projectContexts.length > 0 ? projectContexts : undefined);
        this.agentStore.updateSession(session.id, { plan });

        const steps: AgentStep[] = [];
        for (let i = 0; i < plan.length; i++) {
            const step = this.agentStore.createStep({
                sessionId: session.id,
                seq: i + 1,
                type: plan[i].type,
                description: plan[i].description,
                input: plan[i].input,
                requiresApproval: plan[i].requiresApproval,
            });
            steps.push(step);
        }

        // Auto-approve read-only steps
        for (const step of steps) {
            if (shouldAutoApprove(step.type)) {
                this.agentStore.updateStep(step.id, { status: "approved", approvedAt: new Date().toISOString() });
            }
        }

        // Check if any steps need approval
        const pendingApproval = this.agentStore.getPendingApprovalSteps(session.id);
        const newStatus = pendingApproval.length > 0 ? "awaiting_approval" : "executing";
        const updated = this.agentStore.updateSession(session.id, { status: newStatus })!;

        return { session: updated, steps: this.agentStore.listSteps(session.id) };
    }

    getById(id: string): { session: AgentSession; steps: AgentStep[] } {
        const session = this.agentStore.getSession(id);
        if (!session) throw new AgentSessionNotFoundError(id);
        const steps = this.agentStore.listSteps(id);
        return { session, steps };
    }

    list(filter?: AgentSessionFilter): AgentSession[] {
        return this.agentStore.listSessions(filter);
    }

    approveStep(sessionId: string, stepId: number): AgentStep {
        const session = this.agentStore.getSession(sessionId);
        if (!session) throw new AgentSessionNotFoundError(sessionId);

        const step = this.agentStore.getStep(stepId);
        if (!step || step.sessionId !== sessionId) throw new AgentStepNotFoundError(stepId);

        const updated = this.agentStore.updateStep(stepId, {
            status: "approved",
            approvedAt: new Date().toISOString(),
        })!;

        // Check if all pending approval steps are now approved
        const pending = this.agentStore.getPendingApprovalSteps(sessionId);
        if (pending.length === 0 && session.status === "awaiting_approval") {
            this.agentStore.updateSession(sessionId, { status: "executing" });
        }

        return updated;
    }

    rejectStep(sessionId: string, stepId: number): AgentStep {
        const session = this.agentStore.getSession(sessionId);
        if (!session) throw new AgentSessionNotFoundError(sessionId);

        const step = this.agentStore.getStep(stepId);
        if (!step || step.sessionId !== sessionId) throw new AgentStepNotFoundError(stepId);

        return this.agentStore.updateStep(stepId, { status: "rejected" })!;
    }

    approveAll(sessionId: string): AgentStep[] {
        const session = this.agentStore.getSession(sessionId);
        if (!session) throw new AgentSessionNotFoundError(sessionId);

        const pending = this.agentStore.getPendingApprovalSteps(sessionId);
        const approved: AgentStep[] = [];
        const now = new Date().toISOString();

        for (const step of pending) {
            const updated = this.agentStore.updateStep(step.id, { status: "approved", approvedAt: now })!;
            approved.push(updated);
        }

        if (session.status === "awaiting_approval") {
            this.agentStore.updateSession(sessionId, { status: "executing" });
        }

        return approved;
    }

    executeStep(sessionId: string, stepId: number): AgentStep {
        const session = this.agentStore.getSession(sessionId);
        if (!session) throw new AgentSessionNotFoundError(sessionId);

        const step = this.agentStore.getStep(stepId);
        if (!step || step.sessionId !== sessionId) throw new AgentStepNotFoundError(stepId);

        // Mark as executing
        this.agentStore.updateStep(stepId, { status: "executing", executedAt: new Date().toISOString() });

        // Simulate execution (real implementation would call LLM/tools)
        const updated = this.agentStore.updateStep(stepId, {
            status: "completed",
            output: { result: `Ejecutado: ${step.description}` },
        })!;

        // Check if all steps are done
        const allSteps = this.agentStore.listSteps(sessionId);
        const allDone = allSteps.every((s) =>
            s.status === "completed" || s.status === "rejected" || s.status === "skipped"
        );
        if (allDone) {
            this.agentStore.updateSession(sessionId, { status: "completed" });
        }

        return updated;
    }

    pause(sessionId: string): AgentSession {
        const session = this.agentStore.getSession(sessionId);
        if (!session) throw new AgentSessionNotFoundError(sessionId);
        return this.agentStore.updateSession(sessionId, { status: "paused" })!;
    }

    resume(sessionId: string): AgentSession {
        const session = this.agentStore.getSession(sessionId);
        if (!session) throw new AgentSessionNotFoundError(sessionId);

        const pending = this.agentStore.getPendingApprovalSteps(sessionId);
        const newStatus = pending.length > 0 ? "awaiting_approval" : "executing";
        return this.agentStore.updateSession(sessionId, { status: newStatus })!;
    }

    cancel(sessionId: string): AgentSession {
        const session = this.agentStore.getSession(sessionId);
        if (!session) throw new AgentSessionNotFoundError(sessionId);

        // Skip all pending steps
        const steps = this.agentStore.listSteps(sessionId);
        for (const step of steps) {
            if (step.status === "pending" || step.status === "approved") {
                this.agentStore.updateStep(step.id, { status: "skipped" });
            }
        }

        return this.agentStore.updateSession(sessionId, { status: "cancelled" })!;
    }

    getPendingApprovalCount(workspaceId: string): number {
        const sessions = this.agentStore.listSessions({ workspaceId, status: "awaiting_approval" });
        let count = 0;
        for (const session of sessions) {
            count += this.agentStore.getPendingApprovalSteps(session.id).length;
        }
        return count;
    }
}
