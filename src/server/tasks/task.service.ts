import { Injectable, Inject } from "@nestjs/common";
import { TASK_TOKEN, HISTORY_TOKEN, AUDITOR_TOKEN } from "../../db/db.module.js";
import type { ITaskStore, Task, CreateTaskInput, UpdateTaskInput, TaskFilter } from "../../db/task-store.interface.js";
import type { IConversationHistory } from "../../core/history.interface.js";
import type { IAuditor } from "../../auditor/auditor.interface.js";
import { TaskNotFoundError } from "../../core/errors.js";
import { validateAndPrepare, type BriefingRequest } from "../../core/orchestrator.js";
import { validateResponse, ResponseThreatLevel } from "../../validator/validator.js";
import { DataSensitivity } from "../../router/router.js";
import { createHash } from "crypto";
import type { CreateTaskDto, UpdateTaskDto, TaskAssistDto, ReorderTaskDto, LinkProjectsDto } from "./task.dto.js";

@Injectable()
export class TaskService {
  constructor(
    @Inject(TASK_TOKEN) private taskStore: ITaskStore,
    @Inject(HISTORY_TOKEN) private history: IConversationHistory,
    @Inject(AUDITOR_TOKEN) private auditor: IAuditor,
  ) {}

  create(dto: CreateTaskDto): Task {
    const input: CreateTaskInput = {
      title: dto.title,
      description: dto.description,
      status: dto.status,
      priority: dto.priority,
      category: dto.category,
      source: dto.source,
      externalId: dto.externalId,
      externalUrl: dto.externalUrl,
      dueDate: dto.dueDate,
      epicId: dto.epicId,
      parentId: dto.parentId,
      position: dto.position,
      gitBranch: dto.gitBranch,
      projectIds: dto.projectIds,
    };
    return this.taskStore.create(input);
  }

  getById(id: string): Task {
    const task = this.taskStore.getById(id);
    if (!task) throw new TaskNotFoundError(id);
    return task;
  }

  list(filter?: TaskFilter): Task[] {
    return this.taskStore.list(filter);
  }

  update(id: string, dto: UpdateTaskDto): Task {
    const input: UpdateTaskInput = {};
    if (dto.title !== undefined) input.title = dto.title;
    if (dto.description !== undefined) input.description = dto.description;
    if (dto.status !== undefined) input.status = dto.status;
    if (dto.priority !== undefined) input.priority = dto.priority;
    if ("category" in dto) input.category = dto.category;
    if ("source" in dto) input.source = dto.source;
    if ("externalId" in dto) input.externalId = dto.externalId;
    if ("externalUrl" in dto) input.externalUrl = dto.externalUrl;
    if ("dueDate" in dto) input.dueDate = dto.dueDate;
    if ("epicId" in dto) input.epicId = dto.epicId;
    if ("parentId" in dto) input.parentId = dto.parentId;
    if (dto.position !== undefined) input.position = dto.position;
    if ("gitBranch" in dto) input.gitBranch = dto.gitBranch;
    if (dto.projectIds !== undefined) input.projectIds = dto.projectIds;

    const updated = this.taskStore.update(id, input);
    if (!updated) throw new TaskNotFoundError(id);
    return updated;
  }

  delete(id: string): void {
    const deleted = this.taskStore.delete(id);
    if (!deleted) throw new TaskNotFoundError(id);
  }

  reorder(id: string, dto: ReorderTaskDto): Task {
    const reordered = this.taskStore.reorder(id, dto.status, dto.position);
    if (!reordered) throw new TaskNotFoundError(id);
    return reordered;
  }

  linkProjects(id: string, dto: LinkProjectsDto): Task {
    const task = this.taskStore.getById(id);
    if (!task) throw new TaskNotFoundError(id);
    this.taskStore.linkProjects(id, dto.projectIds);
    return this.taskStore.getById(id)!;
  }

  unlinkProject(id: string, projectId: string): Task {
    const task = this.taskStore.getById(id);
    if (!task) throw new TaskNotFoundError(id);
    this.taskStore.unlinkProject(id, projectId);
    return this.taskStore.getById(id)!;
  }

  listSubtasks(id: string): Task[] {
    const task = this.taskStore.getById(id);
    if (!task) throw new TaskNotFoundError(id);
    return this.taskStore.listSubtasks(id);
  }

  async *assistStream(id: string, dto: TaskAssistDto): AsyncGenerator<{ token?: string; sessionId?: string }> {
    const task = this.taskStore.getById(id);
    if (!task) throw new TaskNotFoundError(id);

    const llm = dto.llm ?? "claude";
    const sensitivity = (dto.sensitivity ?? "work") as DataSensitivity;

    const taskContext = `Tarea: ${task.title}\nDescripción: ${task.description}\nEstado: ${task.status}\nPrioridad: ${task.priority}${task.category ? `\nCategoría: ${task.category}` : ""}`;
    const userPrompt = dto.prompt
      ? `${taskContext}\n\nPedido del usuario: ${dto.prompt}`
      : `${taskContext}\n\nGenerá contenido útil para esta tarea. Podés sugerir pasos, investigar el contexto, o generar un borrador relevante.`;

    const req: BriefingRequest = {
      llm,
      message: userPrompt,
      sensitivity,
      slack: false,
      slackChannels: [],
    };

    const result = validateAndPrepare(req);
    const inputHash = `sha256:${createHash("sha256").update(userPrompt).digest("hex").slice(0, 16)}`;

    if ("error" in result) {
      this.auditor.logRequest({
        source: "task-assist",
        targetLLM: llm,
        sensitivity,
        inputThreatLevel: result.error.statusCode === 400 ? 3 : 0,
        inputThreats: [],
        inputHash,
        action: "blocked",
      });
      throw result.error;
    }

    this.auditor.logRequest({
      source: "task-assist",
      targetLLM: llm,
      sensitivity,
      inputThreatLevel: result.warnings.length > 0 ? 2 : 0,
      inputThreats: result.warnings,
      inputHash,
      action: result.warnings.length > 0 ? "warned" : "allowed",
    });

    const sessionId = this.history.createSession();
    this.history.addMessage(sessionId, "user", result.sanitizedContent);

    yield { sessionId };

    const adapter = result.createAdapter();
    const messages = this.history.getMessages(sessionId);
    const tokens: string[] = [];
    let resolve: (() => void) | null = null;

    const onToken = (token: string) => {
      tokens.push(token);
      if (resolve) {
        resolve();
        resolve = null;
      }
    };

    let done = false;
    const streamPromise = adapter.stream(
      {
        systemPrompt: result.systemPrompt,
        messages,
      },
      onToken,
    ).then(() => {
      done = true;
      if (resolve) {
        resolve();
        resolve = null;
      }
    });

    let accumulated = "";
    while (!done || tokens.length > 0) {
      if (tokens.length > 0) {
        const t = tokens.shift()!;
        accumulated += t;
        yield { token: t };
      } else if (!done) {
        await new Promise<void>((r) => { resolve = r; });
      }
    }

    await streamPromise;

    this.history.addMessage(sessionId, "assistant", accumulated);

    const validation = validateResponse(accumulated);
    this.auditor.logResponse({
      targetLLM: llm,
      responseThreatLevel: validation.threatLevel,
      responseThreats: validation.threats.map((t) => t.category),
      action: validation.threatLevel >= ResponseThreatLevel.HIGH ? "redacted" : "allowed",
    });

    if (validation.threatLevel >= ResponseThreatLevel.HIGH) {
      yield { token: `\n\n[AEGIS SECURITY: Response contained ${validation.threats.map((t) => t.category).join(", ")}. Content may have been partially redacted.]` };
    }
  }
}
