import { Injectable, Inject } from "@nestjs/common";
import { PROJECT_TOKEN, AUDITOR_TOKEN } from "../../db/db.module.js";
import type { IProjectStore } from "../../db/project-store.interface.js";
import type { IAuditor } from "../../auditor/auditor.interface.js";
import { validateAndPrepare } from "../../core/orchestrator.js";
import { LMStudioAdapter } from "../../adapters/lmstudio.js";
import { GeminiAdapter } from "../../adapters/gemini.js";
import { ProjectNotFoundError } from "../../core/errors.js";
import type { AiCategorizeRequestDto, AiCategorizeResponseDto } from "./ai-categorize.dto.js";
import { createHash } from "crypto";

@Injectable()
export class AiCategorizeService {
  constructor(
    @Inject(PROJECT_TOKEN) private projectStore: IProjectStore,
    @Inject(AUDITOR_TOKEN) private auditor: IAuditor,
  ) {}

  async categorize(projectId: string, dto: AiCategorizeRequestDto): Promise<AiCategorizeResponseDto> {
    const project = this.projectStore.getById(projectId);
    if (!project) throw new ProjectNotFoundError(projectId);

    // Validate LLM via orchestrator
    const prompt = this.buildPrompt(project);
    const result = validateAndPrepare({
      llm: dto.llm,
      message: prompt,
      sensitivity: (dto.sensitivity as any) || "public",
      slack: false,
      slackChannels: [],
    });

    if ("error" in result) throw result.error;

    // Create adapter (support custom models)
    let adapter;
    if (dto.model) {
      if (dto.llm === "lmstudio") adapter = new LMStudioAdapter(dto.model);
      else if (dto.llm === "gemini") adapter = new GeminiAdapter(dto.model);
      else adapter = result.createAdapter();
    } else {
      adapter = result.createAdapter();
    }

    const inputHash = `sha256:${createHash("sha256").update(prompt).digest("hex").slice(0, 16)}`;

    this.auditor.logRequest({
      source: "api",
      targetLLM: dto.llm,
      sensitivity: dto.sensitivity || "public",
      inputThreatLevel: 0,
      inputThreats: [],
      inputHash,
      action: "allowed",
    });

    const rawResponse = await adapter.send({
      systemPrompt: "You are a project analysis assistant. You analyze software projects and provide structured categorization. Always respond with valid JSON only, no markdown code fences.",
      messages: [{ role: "user", content: prompt }],
    });

    this.auditor.logResponse({
      targetLLM: dto.llm,
      responseThreatLevel: 0,
      responseThreats: [],
      action: "allowed",
    });

    const parsed = this.parseResponse(rawResponse);
    return { ...parsed, rawResponse };
  }

  private buildPrompt(project: any): string {
    const analysis = project.analysis;
    let context = `Project: "${project.name}"\nPath: ${project.path}\n`;

    if (project.description) context += `Current description: ${project.description}\n`;

    if (analysis) {
      if (analysis.stack.length > 0) context += `Stack: ${analysis.stack.join(", ")}\n`;
      if (analysis.category) context += `Detected category: ${analysis.category}\n`;
      if (analysis.detectedLanguages.length > 0) context += `Languages: ${analysis.detectedLanguages.join(", ")}\n`;
      if (analysis.summary) context += `Summary: ${analysis.summary}\n`;

      const deps = analysis.dependencies;
      if (deps.runtime.length > 0) context += `Runtime dependencies: ${deps.runtime.slice(0, 15).join(", ")}\n`;
      if (deps.dev.length > 0) context += `Dev dependencies: ${deps.dev.slice(0, 15).join(", ")}\n`;

      // Include key files content (truncated)
      for (const [fileName, content] of Object.entries(analysis.keyFiles || {})) {
        if (fileName === "CLAUDE.md" || fileName === "ESTADO.md" || fileName === "README.md" || fileName === "package.json") {
          const truncated = (content as string).slice(0, 1500);
          context += `\n--- ${fileName} ---\n${truncated}\n`;
        }
      }
    }

    return `Analyze the following software project and provide categorization suggestions.

${context}

Respond with a JSON object (no code fences, no markdown) with exactly this structure:
{
  "suggestedName": "A concise, descriptive project name",
  "suggestedDescription": "A rich description of what this project does, its purpose, and key features (2-4 sentences)",
  "suggestedCategory": "One of: fullstack, frontend, api, cli, library, devops, mobile, data, ai-ml, game, project",
  "suggestedEpics": [
    {
      "title": "Epic title",
      "description": "What this epic covers",
      "priority": "low|medium|high|urgent",
      "tasks": [
        {
          "title": "Task title",
          "description": "What this task involves",
          "priority": "low|medium|high|urgent"
        }
      ]
    }
  ]
}

Rules:
- suggestedEpics: 3-5 epics max
- Each epic: 2-4 tasks max
- Priorities should be realistic (not everything is urgent)
- Description should be informative and professional
- Category should match the actual project type
- Epics should represent meaningful work streams for this specific project`;
  }

  private parseResponse(raw: string): Omit<AiCategorizeResponseDto, "rawResponse"> {
    // Try direct parse first
    try {
      const parsed = JSON.parse(raw);
      return this.validateParsed(parsed);
    } catch {
      // Fallback: extract JSON from code blocks
    }

    // Try extracting from ```json ... ``` code blocks
    const codeBlockMatch = raw.match(/```(?:json)?\s*\n?([\s\S]*?)\n?```/);
    if (codeBlockMatch) {
      try {
        const parsed = JSON.parse(codeBlockMatch[1]);
        return this.validateParsed(parsed);
      } catch {
        // Continue to next fallback
      }
    }

    // Try finding a JSON object in the raw text
    const jsonMatch = raw.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      try {
        const parsed = JSON.parse(jsonMatch[0]);
        return this.validateParsed(parsed);
      } catch {
        // All parsing failed
      }
    }

    throw new Error("Failed to parse AI response as JSON");
  }

  private validateParsed(parsed: any): Omit<AiCategorizeResponseDto, "rawResponse"> {
    return {
      suggestedName: String(parsed.suggestedName || ""),
      suggestedDescription: String(parsed.suggestedDescription || ""),
      suggestedCategory: String(parsed.suggestedCategory || "project"),
      suggestedEpics: Array.isArray(parsed.suggestedEpics)
        ? parsed.suggestedEpics.map((e: any) => ({
            title: String(e.title || ""),
            description: String(e.description || ""),
            priority: ["low", "medium", "high", "urgent"].includes(e.priority) ? e.priority : "medium",
            tasks: Array.isArray(e.tasks)
              ? e.tasks.map((t: any) => ({
                  title: String(t.title || ""),
                  description: String(t.description || ""),
                  priority: ["low", "medium", "high", "urgent"].includes(t.priority) ? t.priority : "medium",
                }))
              : [],
          }))
        : [],
    };
  }
}
