import { Controller, Get, Post, Patch, Delete, Body, Param, Query, HttpException, Inject } from "@nestjs/common";
import { ConnectorService } from "./connector.service.js";
import { AegisError } from "../../core/errors.js";
import type { CreateConnectorDto, UpdateConnectorDto, TestConnectorDto } from "./connector.dto.js";

@Controller("api/connectors")
export class ConnectorController {
    constructor(@Inject(ConnectorService) private readonly connectorService: ConnectorService) {}

    @Post()
    create(@Body() body: CreateConnectorDto) {
        if (!body.workspaceId || !body.type || !body.name || !body.credentials) {
            throw new HttpException({ error: "workspaceId, type, name y credentials son requeridos" }, 400);
        }
        try {
            return this.connectorService.create(body);
        } catch (err) {
            if (err instanceof AegisError) {
                throw new HttpException({ error: err.message, code: err.code }, err.statusCode);
            }
            throw err;
        }
    }

    @Post("test")
    async test(@Body() body: TestConnectorDto) {
        if (!body.type || !body.credentials) {
            throw new HttpException({ error: "type y credentials son requeridos" }, 400);
        }
        try {
            return await this.connectorService.testConnection(body);
        } catch (err) {
            if (err instanceof AegisError) {
                throw new HttpException({ error: err.message, code: err.code }, err.statusCode);
            }
            throw err;
        }
    }

    @Get("types")
    getSupportedTypes() {
        return this.connectorService.getSupportedTypes();
    }

    @Get()
    list(@Query("workspaceId") workspaceId?: string) {
        return this.connectorService.list(workspaceId);
    }

    @Get(":id/history")
    getHistory(@Param("id") id: string, @Query("limit") limit?: string) {
        try {
            return this.connectorService.getSyncHistory(id, limit ? parseInt(limit, 10) : undefined);
        } catch (err) {
            if (err instanceof AegisError) {
                throw new HttpException({ error: err.message, code: err.code }, err.statusCode);
            }
            throw err;
        }
    }

    @Get(":id")
    getById(@Param("id") id: string) {
        try {
            return this.connectorService.getById(id);
        } catch (err) {
            if (err instanceof AegisError) {
                throw new HttpException({ error: err.message, code: err.code }, err.statusCode);
            }
            throw err;
        }
    }

    @Post(":id/sync")
    async sync(@Param("id") id: string) {
        try {
            return await this.connectorService.sync(id);
        } catch (err) {
            if (err instanceof AegisError) {
                throw new HttpException({ error: err.message, code: err.code }, err.statusCode);
            }
            throw err;
        }
    }

    @Patch(":id")
    update(@Param("id") id: string, @Body() body: UpdateConnectorDto) {
        try {
            return this.connectorService.update(id, body);
        } catch (err) {
            if (err instanceof AegisError) {
                throw new HttpException({ error: err.message, code: err.code }, err.statusCode);
            }
            throw err;
        }
    }

    @Delete(":id")
    delete(@Param("id") id: string) {
        try {
            this.connectorService.delete(id);
            return { deleted: true };
        } catch (err) {
            if (err instanceof AegisError) {
                throw new HttpException({ error: err.message, code: err.code }, err.statusCode);
            }
            throw err;
        }
    }
}
