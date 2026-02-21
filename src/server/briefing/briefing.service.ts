import { Injectable, Inject } from "@nestjs/common";
import { validateAndPrepare, type BriefingRequest, type PrepareResult } from "../../core/orchestrator.js";
import { validateResponse, ResponseThreatLevel } from "../../validator/validator.js";
import type { IConversationHistory } from "../../core/history.interface.js";
import type { IAuditor } from "../../auditor/auditor.interface.js";
import type { ITaskStore, CreateTaskInput } from "../../db/task-store.interface.js";
import type { ToolDefinition, ToolCall, LLMAdapter } from "../../adapters/types.js";
import { HISTORY_TOKEN, AUDITOR_TOKEN, TASK_TOKEN, PROJECT_TOKEN } from "../../db/db.module.js";
import { LMStudioAdapter } from "../../adapters/lmstudio.js";
import { GeminiAdapter } from "../../adapters/gemini.js";
import { createHash } from "crypto";
import type { LLMMessage } from "../../adapters/types.js";
import type { BriefingDto } from "./briefing.dto.js";
import { FileSystemService } from "../filesystem/filesystem.service.js";
import type { IProjectStore } from "../../db/project-store.interface.js";

const TASK_TOOLS: ToolDefinition[] = [
  {
    name: "create_task",
    description: "Create a new task in the task management system",
    input_schema: {
      type: "object",
      properties: {
        title: { type: "string", description: "Brief title for the task" },
        description: { type: "string", description: "Detailed description of the task" },
        priority: { type: "string", enum: ["low", "medium", "high", "urgent"], description: "Task priority level" },
        category: { type: "string", description: "Optional category or project name" },
      },
      required: ["title", "description"],
    },
  },
  {
    name: "delete_task",
    description: "Delete a task by its ID or title",
    input_schema: {
      type: "object",
      properties: {
        id: { type: "string", description: "ID of the task to delete (preferable)" },
        title: { type: "string", description: "Title of the task to delete (if ID is unknown)" },
      },
    },
  },
  {
    name: "read_file",
    description: "Read the content of a file in the active project",
    input_schema: {
      type: "object",
      properties: {
        path: { type: "string", description: "Relative path to the file (e.g., 'src/index.ts')" },
        projectName: { type: "string", description: "Name of the project (required if multiple projects are active)" },
      },
      required: ["path"],
    },
  },
  {
    name: "write_file",
    description: "Write content to a file in the active project (overwrites if exists). create directories if needed.",
    input_schema: {
      type: "object",
      properties: {
        path: { type: "string", description: "Relative path to the file" },
        content: { type: "string", description: "Full content to write to the file" },
        projectName: { type: "string", description: "Name of the project (required if multiple projects are active)" },
      },
      required: ["path", "content"],
    },
  },
  {
    name: "list_files",
    description: "List files and directories in the active project",
    input_schema: {
      type: "object",
      properties: {
        path: { type: "string", description: "Relative path to list (default: root)" },
        projectName: { type: "string", description: "Name of the project (required if multiple projects are active)" },
      },
    },
  },
];

@Injectable()
export class BriefingService {
  constructor(
    @Inject(HISTORY_TOKEN) private history: IConversationHistory,
    @Inject(AUDITOR_TOKEN) private auditor: IAuditor,
    @Inject(TASK_TOKEN) private taskStore: ITaskStore,
    @Inject(PROJECT_TOKEN) private projectStore: IProjectStore,
    @Inject(FileSystemService) private fsService: FileSystemService,
  ) { }

  createSession(): string {
    return this.history.createSession();
  }

  getOrCreateSession(sessionId?: string): string {
    if (sessionId && this.history.hasSession(sessionId)) {
      return sessionId;
    }
    return this.history.createSession();
  }

  getAuditSummary() {
    return this.auditor.getThreatSummary();
  }

  private createAdapter(dto: BriefingDto, result: PrepareResult & { createAdapter: () => any }): LLMAdapter {
    if (dto.model) {
      if (dto.llm === "lmstudio") return new LMStudioAdapter(dto.model);
      if (dto.llm === "gemini") return new GeminiAdapter(dto.model);
    }
    return result.createAdapter();
  }

  validate(dto: BriefingDto): PrepareResult {
    let systemPromptAppendix = "";

    // Tools availability instruction
    if (["claude", "lmstudio", "gemini"].includes(dto.llm)) {
      systemPromptAppendix += `\n\nTOOL USAGE:\nYou have access to tools including task management and filesystem access.\n- To manage tasks, use create_task/delete_task.\n- To access files, use read_file/write_file/list_files. IMPORTANT: Filesystem tools require an ACTIVE PROJECT. If no project is listed below in "ACTIVE PROJECT CONTEXT", you must ask the user to select a project before you can read/write files.`;
    }

    const activeProjectIds = dto.projectIds || (dto.projectId ? [dto.projectId] : []);

    if (activeProjectIds.length > 0) {
      systemPromptAppendix += `\n\nACTIVE PROJECT CONTEXT:\n`;
      for (const pid of activeProjectIds) {
        const project = this.projectStore.getById(pid);
        if (project) {
          systemPromptAppendix += `\n- Project: "${project.name}"\n  Path: ${project.path}\n  Description: ${project.description || "N/A"}`;

          if (project.analysis) {
            const a = project.analysis;
            if (a.stack.length > 0) systemPromptAppendix += `\n  Stack: ${a.stack.join(", ")}`;
            if (a.category) systemPromptAppendix += `\n  Category: ${a.category}`;
            if (a.detectedLanguages.length > 0) systemPromptAppendix += `\n  Languages: ${a.detectedLanguages.join(", ")}`;
            if (a.summary) systemPromptAppendix += `\n  Summary: ${a.summary}`;
            const topDeps = a.dependencies.runtime.slice(0, 20);
            if (topDeps.length > 0) systemPromptAppendix += `\n  Dependencies: ${topDeps.join(", ")}`;
            if (a.keyFiles["CLAUDE.md"]) systemPromptAppendix += `\n  --- CLAUDE.md ---\n${a.keyFiles["CLAUDE.md"]}\n  --- end CLAUDE.md ---`;
            if (a.keyFiles["ESTADO.md"]) systemPromptAppendix += `\n  --- ESTADO.md ---\n${a.keyFiles["ESTADO.md"]}\n  --- end ESTADO.md ---`;
          }
        }
      }
      if (activeProjectIds.length > 1) {
        systemPromptAppendix += `\n\nMULTIPLE PROJECTS ACTIVE: When using filesystem tools (read_file, etc.), you MUST provide the 'projectName' parameter to specify which project you are targeting.`;
      } else {
        systemPromptAppendix += `\n\nYou can use filesystem tools for this project.`;
      }
    }

    const req: BriefingRequest = {
      llm: dto.llm,
      message: dto.message,
      sensitivity: dto.sensitivity,
      slack: false,
      slackChannels: [],
      images: dto.images,
    };
    const result = validateAndPrepare(req);

    if ("systemPrompt" in result && systemPromptAppendix) {
      (result as any).systemPrompt += systemPromptAppendix;
    }

    const inputHash = `sha256:${createHash("sha256").update(dto.message).digest("hex").slice(0, 16)}`;
    if ("error" in result) {
      this.auditor.logRequest({
        source: "api",
        targetLLM: dto.llm,
        sensitivity: dto.sensitivity,
        inputThreatLevel: result.error.statusCode === 400 ? 3 : 0,
        inputThreats: [],
        inputHash,
        action: "blocked",
      });
    } else {
      this.auditor.logRequest({
        source: "api",
        targetLLM: dto.llm,
        sensitivity: dto.sensitivity,
        inputThreatLevel: result.warnings.length > 0 ? 2 : 0,
        inputThreats: result.warnings,
        inputHash,
        action: result.warnings.length > 0 ? "warned" : "allowed",
      });
    }

    return result;
  }

  async complete(dto: BriefingDto): Promise<{ content: string; warnings: string[]; sessionId: string }> {
    const result = this.validate(dto);
    if ("error" in result) {
      throw result.error;
    }

    const sessionId = this.getOrCreateSession(dto.sessionId);

    // Construct user content (text + images)
    const userContent: LLMMessage["content"] = dto.images && dto.images.length > 0
      ? [
        { type: "text", text: result.sanitizedContent },
        ...dto.images.map(img => ({
          type: "image" as const,
          source: { type: "base64" as const, media_type: img.mediaType, data: img.data }
        }))
      ]
      : result.sanitizedContent;

    this.history.addMessage(sessionId, "user", userContent);

    const adapter = this.createAdapter(dto, result);
    const messages = this.history.getMessages(sessionId);

    const rawContent = await adapter.send({
      systemPrompt: result.systemPrompt,
      messages,
    });

    const validation = validateResponse(rawContent);
    const warnings = [...result.warnings];
    if (validation.threatLevel >= ResponseThreatLevel.MEDIUM) {
      warnings.push(`Response validator: ${validation.threats.map((t) => t.category).join(", ")}`);
    }

    this.history.addMessage(sessionId, "assistant", validation.redacted);

    this.auditor.logResponse({
      targetLLM: dto.llm,
      responseThreatLevel: validation.threatLevel,
      responseThreats: validation.threats.map((t) => t.category),
      action: validation.threatLevel >= ResponseThreatLevel.HIGH ? "redacted" : "allowed",
    });

    return { content: validation.redacted, warnings, sessionId };
  }

  async *streamTokens(dto: BriefingDto): AsyncGenerator<{ token?: string; sessionId?: string }> {
    const result = this.validate(dto);
    if ("error" in result) {
      throw result.error;
    }

    // Narrowing for TypeScript
    const successResult = result as PrepareResult & { createAdapter: () => any } & { systemPrompt: string };

    const sessionId = this.getOrCreateSession(dto.sessionId);

    // Construct user content (text + images)
    const userContent: LLMMessage["content"] = dto.images && dto.images.length > 0
      ? [
        { type: "text", text: result.sanitizedContent },
        ...dto.images.map(img => ({
          type: "image" as const,
          source: { type: "base64" as const, media_type: img.mediaType, data: img.data }
        }))
      ]
      : result.sanitizedContent;

    this.history.addMessage(sessionId, "user", userContent);

    // Emit sessionId first
    yield { sessionId };

    const adapter = this.createAdapter(dto, result);
    const messages = this.history.getMessages(sessionId);

    // Check if adapter supports tools
    if (adapter.streamWithTools && (dto.llm === "claude" || dto.llm === "lmstudio" || dto.llm === "gemini")) {
      yield* this.streamWithToolSupport(adapter, successResult, messages, sessionId, dto);
    } else {
      yield* this.streamWithoutTools(adapter, successResult, messages, sessionId, dto);
    }
  }

  private async *streamWithoutTools(
    adapter: any,
    result: { systemPrompt: string },
    messages: LLMMessage[],
    sessionId: string,
    dto: BriefingDto
  ): AsyncGenerator<{ token?: string }> {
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

    // Save assistant response to history
    this.history.addMessage(sessionId, "assistant", accumulated);

    // Post-stream validation
    const validation = validateResponse(accumulated);
    this.auditor.logResponse({
      targetLLM: dto.llm,
      responseThreatLevel: validation.threatLevel,
      responseThreats: validation.threats.map((t) => t.category),
      action: validation.threatLevel >= ResponseThreatLevel.HIGH ? "redacted" : "allowed",
    });

    if (validation.threatLevel >= ResponseThreatLevel.HIGH) {
      yield { token: `\n\n[AEGIS SECURITY: Response contained ${validation.threats.map((t) => t.category).join(", ")}. Content may have been partially redacted.]` };
    }
  }

  private async *streamWithToolSupport(
    adapter: any,
    result: { systemPrompt: string },
    messages: LLMMessage[],
    sessionId: string,
    dto: BriefingDto
  ): AsyncGenerator<{ token?: string }> {
    const chunks: Array<{ type: string; token?: string; toolCall?: ToolCall }> = [];
    let resolve: (() => void) | null = null;

    const onChunk = (chunk: any) => {
      chunks.push(chunk);
      if (resolve) {
        resolve();
        resolve = null;
      }
    };

    let done = false;
    let streamResult: { text: string; toolCalls: ToolCall[] } | null = null;
    const streamPromise = adapter.streamWithTools(
      {
        systemPrompt: result.systemPrompt,
        messages,
        tools: TASK_TOOLS,
      },
      onChunk,
    ).then((res: any) => {
      streamResult = res;
      done = true;
      if (resolve) {
        resolve();
        resolve = null;
      }
    });

    let accumulated = "";
    while (!done || chunks.length > 0) {
      if (chunks.length > 0) {
        const chunk = chunks.shift()!;
        if (chunk.type === "text" && chunk.token) {
          accumulated += chunk.token;
          yield { token: chunk.token };
        } else if (chunk.type === "tool_call" && chunk.toolCall) {
          // Execute tool call
          const activeProjectIds = dto.projectIds || (dto.projectId ? [dto.projectId] : []);
          const toolResult = await this.executeToolCall(chunk.toolCall, activeProjectIds);
          let notification = "";

          if (chunk.toolCall.name === "create_task") {
            notification = `\n\n✅ Tarea creada: "${toolResult.title}" (${toolResult.priority})\n`;
          } else if (chunk.toolCall.name === "delete_task") {
            if (toolResult.deleted) {
              notification = `\n\n🗑️ Tarea eliminada: ${toolResult.id || toolResult.title}\n`;
            } else {
              notification = `\n\n⚠️ No pude eliminar la tarea: ${toolResult.error}\n`;
            }
          } else if (chunk.toolCall.name === "list_files") {
            notification = `\n\n📂 Archivos listados:\n\`\`\`\n${typeof toolResult === 'string' ? toolResult : JSON.stringify(toolResult, null, 2)}\n\`\`\`\n`;
          } else if (chunk.toolCall.name === "read_file") {
            const content = typeof toolResult === 'string' ? toolResult : JSON.stringify(toolResult, null, 2);
            // Limit content length to avoid massive output in UI or context
            const preview = content.length > 2000 ? content.slice(0, 2000) + "\n... (truncated)" : content;
            notification = `\n\n📄 Contenido de ${chunk.toolCall.input.path}:\n\`\`\`\n${preview}\n\`\`\`\n`;
          } else if (chunk.toolCall.name === "write_file") {
            notification = `\n\n💾 Archivo guardado: ${chunk.toolCall.input.path}\n`;
          }

          yield { token: notification };
          accumulated += notification;
        }
      } else if (!done) {
        await new Promise<void>((r) => { resolve = r; });
      }
    }

    await streamPromise;

    // Save assistant response to history
    this.history.addMessage(sessionId, "assistant", accumulated);

    // Post-stream validation
    const validation = validateResponse(accumulated);
    this.auditor.logResponse({
      targetLLM: dto.llm,
      responseThreatLevel: validation.threatLevel,
      responseThreats: validation.threats.map((t) => t.category),
      action: validation.threatLevel >= ResponseThreatLevel.HIGH ? "redacted" : "allowed",
    });

    if (validation.threatLevel >= ResponseThreatLevel.HIGH) {
      yield { token: `\n\n[AEGIS SECURITY: Response contained ${validation.threats.map((t) => t.category).join(", ")}. Content may have been partially redacted.]` };
    }
  }

  private async executeToolCall(toolCall: ToolCall, projectIds: string[] = []): Promise<any> {
    if (toolCall.name === "create_task") {
      const input: CreateTaskInput = {
        title: toolCall.input.title,
        description: toolCall.input.description,
        priority: toolCall.input.priority || "medium",
        category: toolCall.input.category || null,
        source: "llm_assistant",
      };
      const task = this.taskStore.create(input);
      return task;
    }

    if (toolCall.name === "delete_task") {
      const id = toolCall.input.id;
      if (id) {
        this.taskStore.delete(id);
        return { deleted: true, id };
      }

      if (toolCall.input.title) {
        // Naive find by title
        const tasks = this.taskStore.list();
        const task = tasks.find(t => t.title.toLowerCase().includes(toolCall.input.title.toLowerCase()));
        if (task) {
          this.taskStore.delete(task.id);
          return { deleted: true, title: task.title };
        }
        return { error: "Task not found with that title" };
      }
      return { error: "ID or Title required" };
    }

    // Filesystem Tools
    if (["read_file", "write_file", "list_files"].includes(toolCall.name)) {
      if (projectIds.length === 0) return { error: "No active project. Please select a project first." };

      let project: any = null;

      // 1. Try to find by projectName in tool input
      if (toolCall.input.projectName) {
        const targetName = toolCall.input.projectName.toLowerCase();
        // search in active projects
        for (const pid of projectIds) {
          const p = this.projectStore.getById(pid);
          if (p && p.name.toLowerCase() === targetName) {
            project = p;
            break;
          }
        }
        if (!project) return { error: `Project '${toolCall.input.projectName}' not found in active projects.` };
      }
      // 2. If no projectName, and only 1 active project, use it
      else if (projectIds.length === 1) {
        project = this.projectStore.getById(projectIds[0]);
      }
      // 3. Ambiguity
      else {
        return { error: "Multiple projects active. Please specify 'projectName' in the tool usage." };
      }

      if (!project) return { error: "Project not found" };

      try {
        if (toolCall.name === "list_files") {
          const files = await this.fsService.listFiles(project.path, toolCall.input.path || "");
          return files.map(f => `${f.name} (${f.type})`).join("\n");
        }
        if (toolCall.name === "read_file") {
          const content = await this.fsService.readFile(project.path, toolCall.input.path);
          return content;
        }
        if (toolCall.name === "write_file") {
          await this.fsService.writeFile(project.path, toolCall.input.path, toolCall.input.content);
          return { success: true, path: toolCall.input.path };
        }
      } catch (err: any) {
        return { error: err.message };
      }
    }

    throw new Error(`Unknown tool: ${toolCall.name}`);
  }
}
