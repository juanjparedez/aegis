import { Controller, Get, Post, Patch, Delete, Body, Param, Query, Res, HttpException, Inject } from "@nestjs/common";
import type { Response } from "express";
import { TaskService } from "./task.service.js";
import { TaskNotFoundError, AegisError } from "../../core/errors.js";
import type { CreateTaskDto, UpdateTaskDto, TaskAssistDto, ReorderTaskDto, LinkProjectsDto } from "./task.dto.js";
import type { TaskStatus, TaskPriority } from "../../db/task-store.interface.js";

@Controller("api/tasks")
export class TaskController {
  constructor(@Inject(TaskService) private readonly taskService: TaskService) {}

  @Post()
  create(@Body() body: CreateTaskDto) {
    if (!body.title || !body.description) {
      throw new HttpException({ error: "title y description son requeridos" }, 400);
    }
    return this.taskService.create(body);
  }

  @Get()
  list(
    @Query("status") status?: TaskStatus,
    @Query("priority") priority?: TaskPriority,
    @Query("category") category?: string,
    @Query("source") source?: string,
  ) {
    const filter: Record<string, string> = {};
    if (status) filter.status = status;
    if (priority) filter.priority = priority;
    if (category) filter.category = category;
    if (source) filter.source = source;
    return this.taskService.list(Object.keys(filter).length > 0 ? filter as any : undefined);
  }

  // Sub-routes MUST come before :id to avoid NestJS matching them as params
  @Get(":id/subtasks")
  listSubtasks(@Param("id") id: string) {
    try {
      return this.taskService.listSubtasks(id);
    } catch (err) {
      if (err instanceof TaskNotFoundError) {
        throw new HttpException({ error: err.message, code: err.code }, err.statusCode);
      }
      throw err;
    }
  }

  @Post(":id/reorder")
  reorder(@Param("id") id: string, @Body() body: ReorderTaskDto) {
    if (!body.status || body.position === undefined) {
      throw new HttpException({ error: "status y position son requeridos" }, 400);
    }
    try {
      return this.taskService.reorder(id, body);
    } catch (err) {
      if (err instanceof TaskNotFoundError) {
        throw new HttpException({ error: err.message, code: err.code }, err.statusCode);
      }
      throw err;
    }
  }

  @Post(":id/projects")
  linkProjects(@Param("id") id: string, @Body() body: LinkProjectsDto) {
    if (!body.projectIds || !Array.isArray(body.projectIds)) {
      throw new HttpException({ error: "projectIds es requerido" }, 400);
    }
    try {
      return this.taskService.linkProjects(id, body);
    } catch (err) {
      if (err instanceof TaskNotFoundError) {
        throw new HttpException({ error: err.message, code: err.code }, err.statusCode);
      }
      throw err;
    }
  }

  @Delete(":id/projects/:pid")
  unlinkProject(@Param("id") id: string, @Param("pid") pid: string) {
    try {
      return this.taskService.unlinkProject(id, pid);
    } catch (err) {
      if (err instanceof TaskNotFoundError) {
        throw new HttpException({ error: err.message, code: err.code }, err.statusCode);
      }
      throw err;
    }
  }

  @Post(":id/assist")
  async assist(@Param("id") id: string, @Body() body: TaskAssistDto, @Res() res: Response) {
    // Validate task exists before starting SSE
    try {
      this.taskService.getById(id);
    } catch (err) {
      if (err instanceof AegisError) {
        res.status(err.statusCode).json({ error: err.message, code: err.code });
      } else {
        res.status(500).json({ error: err instanceof Error ? err.message : "Unknown error" });
      }
      return;
    }

    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");

    try {
      for await (const chunk of this.taskService.assistStream(id, body)) {
        if (chunk.sessionId) {
          res.write(`event: session\ndata: ${JSON.stringify({ sessionId: chunk.sessionId })}\n\n`);
        }
        if (chunk.token) {
          res.write(`data: ${JSON.stringify({ token: chunk.token })}\n\n`);
        }
      }
      res.write(`event: done\ndata: {}\n\n`);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unknown error";
      res.write(`event: error\ndata: ${JSON.stringify({ error: message })}\n\n`);
    } finally {
      res.end();
    }
  }

  @Get(":id")
  getById(@Param("id") id: string) {
    try {
      return this.taskService.getById(id);
    } catch (err) {
      if (err instanceof TaskNotFoundError) {
        throw new HttpException({ error: err.message, code: err.code }, err.statusCode);
      }
      throw err;
    }
  }

  @Patch(":id")
  update(@Param("id") id: string, @Body() body: UpdateTaskDto) {
    try {
      return this.taskService.update(id, body);
    } catch (err) {
      if (err instanceof TaskNotFoundError) {
        throw new HttpException({ error: err.message, code: err.code }, err.statusCode);
      }
      throw err;
    }
  }

  @Delete(":id")
  delete(@Param("id") id: string) {
    try {
      this.taskService.delete(id);
      return { deleted: true };
    } catch (err) {
      if (err instanceof TaskNotFoundError) {
        throw new HttpException({ error: err.message, code: err.code }, err.statusCode);
      }
      throw err;
    }
  }
}
