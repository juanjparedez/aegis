import { Controller, Get, Post, Body, Param, Query, HttpException, Inject } from "@nestjs/common";
import { AgentService } from "./agent.service.js";
import { AegisError } from "../../core/errors.js";
import type { CreateAgentSessionDto } from "./agent.dto.js";
import type { AgentSessionStatus } from "../../db/agent-store.interface.js";

@Controller("api/agents")
export class AgentController {
    constructor(@Inject(AgentService) private readonly agentService: AgentService) {}

    @Post()
    create(@Body() body: CreateAgentSessionDto) {
        if (!body.workspaceId || !body.name || !body.goal) {
            throw new HttpException({ error: "workspaceId, name y goal son requeridos" }, 400);
        }
        try {
            return this.agentService.create(body);
        } catch (err) {
            if (err instanceof AegisError) {
                throw new HttpException({ error: err.message, code: err.code }, err.statusCode);
            }
            throw err;
        }
    }

    @Get()
    list(
        @Query("workspaceId") workspaceId?: string,
        @Query("status") status?: AgentSessionStatus,
    ) {
        const filter: Record<string, string> = {};
        if (workspaceId) filter.workspaceId = workspaceId;
        if (status) filter.status = status;
        return this.agentService.list(Object.keys(filter).length > 0 ? filter as any : undefined);
    }

    @Get("pending-count")
    getPendingCount(@Query("workspaceId") workspaceId: string) {
        if (!workspaceId) throw new HttpException({ error: "workspaceId requerido" }, 400);
        return { count: this.agentService.getPendingApprovalCount(workspaceId) };
    }

    @Get(":id")
    getById(@Param("id") id: string) {
        try {
            return this.agentService.getById(id);
        } catch (err) {
            if (err instanceof AegisError) {
                throw new HttpException({ error: err.message, code: err.code }, err.statusCode);
            }
            throw err;
        }
    }

    @Post(":id/approve/:stepId")
    approveStep(@Param("id") id: string, @Param("stepId") stepId: string) {
        try {
            return this.agentService.approveStep(id, parseInt(stepId, 10));
        } catch (err) {
            if (err instanceof AegisError) {
                throw new HttpException({ error: err.message, code: err.code }, err.statusCode);
            }
            throw err;
        }
    }

    @Post(":id/reject/:stepId")
    rejectStep(@Param("id") id: string, @Param("stepId") stepId: string) {
        try {
            return this.agentService.rejectStep(id, parseInt(stepId, 10));
        } catch (err) {
            if (err instanceof AegisError) {
                throw new HttpException({ error: err.message, code: err.code }, err.statusCode);
            }
            throw err;
        }
    }

    @Post(":id/approve-all")
    approveAll(@Param("id") id: string) {
        try {
            return this.agentService.approveAll(id);
        } catch (err) {
            if (err instanceof AegisError) {
                throw new HttpException({ error: err.message, code: err.code }, err.statusCode);
            }
            throw err;
        }
    }

    @Post(":id/execute/:stepId")
    executeStep(@Param("id") id: string, @Param("stepId") stepId: string) {
        try {
            return this.agentService.executeStep(id, parseInt(stepId, 10));
        } catch (err) {
            if (err instanceof AegisError) {
                throw new HttpException({ error: err.message, code: err.code }, err.statusCode);
            }
            throw err;
        }
    }

    @Post(":id/pause")
    pause(@Param("id") id: string) {
        try {
            return this.agentService.pause(id);
        } catch (err) {
            if (err instanceof AegisError) {
                throw new HttpException({ error: err.message, code: err.code }, err.statusCode);
            }
            throw err;
        }
    }

    @Post(":id/resume")
    resume(@Param("id") id: string) {
        try {
            return this.agentService.resume(id);
        } catch (err) {
            if (err instanceof AegisError) {
                throw new HttpException({ error: err.message, code: err.code }, err.statusCode);
            }
            throw err;
        }
    }

    @Post(":id/cancel")
    cancel(@Param("id") id: string) {
        try {
            return this.agentService.cancel(id);
        } catch (err) {
            if (err instanceof AegisError) {
                throw new HttpException({ error: err.message, code: err.code }, err.statusCode);
            }
            throw err;
        }
    }
}
