import { Controller, Get, Post, Patch, Delete, Body, Param, Query, HttpException, Inject } from "@nestjs/common";
import { EpicService } from "./epic.service.js";
import { EpicNotFoundError } from "../../core/errors.js";
import type { CreateEpicDto, UpdateEpicDto } from "./epic.dto.js";
import type { EpicStatus, EpicPriority } from "../../db/epic-store.interface.js";

@Controller("api/epics")
export class EpicController {
  constructor(@Inject(EpicService) private readonly epicService: EpicService) {}

  @Post()
  create(@Body() body: CreateEpicDto) {
    if (!body.title || !body.description) {
      throw new HttpException({ error: "title y description son requeridos" }, 400);
    }
    return this.epicService.create(body);
  }

  @Get()
  list(
    @Query("status") status?: EpicStatus,
    @Query("priority") priority?: EpicPriority,
    @Query("projectId") projectId?: string,
  ) {
    const filter: Record<string, string> = {};
    if (status) filter.status = status;
    if (priority) filter.priority = priority;
    if (projectId) filter.projectId = projectId;
    return this.epicService.list(Object.keys(filter).length > 0 ? filter as any : undefined);
  }

  @Get(":id/progress")
  getProgress(@Param("id") id: string) {
    try {
      return this.epicService.getProgress(id);
    } catch (err) {
      if (err instanceof EpicNotFoundError) {
        throw new HttpException({ error: err.message, code: err.code }, err.statusCode);
      }
      throw err;
    }
  }

  @Get(":id/tasks")
  getTasks(@Param("id") id: string) {
    try {
      return this.epicService.getTasks(id);
    } catch (err) {
      if (err instanceof EpicNotFoundError) {
        throw new HttpException({ error: err.message, code: err.code }, err.statusCode);
      }
      throw err;
    }
  }

  @Get(":id")
  getById(@Param("id") id: string) {
    try {
      return this.epicService.getById(id);
    } catch (err) {
      if (err instanceof EpicNotFoundError) {
        throw new HttpException({ error: err.message, code: err.code }, err.statusCode);
      }
      throw err;
    }
  }

  @Patch(":id")
  update(@Param("id") id: string, @Body() body: UpdateEpicDto) {
    try {
      return this.epicService.update(id, body);
    } catch (err) {
      if (err instanceof EpicNotFoundError) {
        throw new HttpException({ error: err.message, code: err.code }, err.statusCode);
      }
      throw err;
    }
  }

  @Delete(":id")
  delete(@Param("id") id: string) {
    try {
      this.epicService.delete(id);
      return { deleted: true };
    } catch (err) {
      if (err instanceof EpicNotFoundError) {
        throw new HttpException({ error: err.message, code: err.code }, err.statusCode);
      }
      throw err;
    }
  }
}
