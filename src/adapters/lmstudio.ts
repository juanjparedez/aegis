import OpenAI from "openai";
import type {
  LLMAdapter,
  LLMRequest,
  StreamChunk,
  ToolCall,
  ToolDefinition,
} from "./types.js";
import { LLMConnectionError } from "../core/errors.js";

export class LMStudioAdapter implements LLMAdapter {
  readonly name = "lmstudio";
  private client: OpenAI;
  private model: string;
  private baseURL: string;
  private apiKey: string | undefined;

  constructor(modelKey?: string) {
    this.model =
      modelKey || process.env.LMSTUDIO_MODEL || "qwen/qwen3-4b-2507";

    if (!this.model || this.model.trim().length === 0) {
      throw new LLMConnectionError(
        "lmstudio",
        "No model specified. Set LMSTUDIO_MODEL env var or install a model with: lms get qwen/qwen3-4b-2507",
      );
    }

    // Convert ws:// to http:// for backward compatibility
    const rawUrl = process.env.LMSTUDIO_BASE_URL || "http://127.0.0.1:1234";
    this.baseURL = rawUrl
      .replace(/^ws:\/\//, "http://")
      .replace(/^wss:\/\//, "https://")
      .replace(/\/+$/, "");
    this.apiKey = process.env.LMSTUDIO_API_KEY;

    this.client = new OpenAI({
      baseURL: `${this.baseURL}/v1`,
      apiKey: this.apiKey || "lm-studio", // SDK requires non-empty string
    });
  }

  async send(request: LLMRequest): Promise<string> {
    try {
      const response = await this.client.chat.completions.create({
        model: this.model,
        temperature: 0.7,
        max_tokens: request.maxTokens ?? 1024,
        messages: [
          { role: "system", content: request.systemPrompt },
          ...(request.messages as any),
        ],
        tools: request.tools ? this.convertTools(request.tools) : undefined,
      });

      return response.choices[0]?.message?.content ?? "";
    } catch (err) {
      throw new LLMConnectionError(
        "lmstudio",
        `Failed to execute model "${this.model}": ${err instanceof Error ? err.message : String(err)}. Make sure LM Studio server is running at ${this.baseURL}`,
      );
    }
  }

  async stream(
    request: LLMRequest,
    onToken: (token: string) => void,
  ): Promise<string> {
    try {
      const stream = await this.client.chat.completions.create({
        model: this.model,
        temperature: 0.7,
        max_tokens: request.maxTokens ?? 1024,
        stream: true,
        messages: [
          { role: "system", content: request.systemPrompt },
          ...(request.messages as any),
        ],
        tools: request.tools ? this.convertTools(request.tools) : undefined,
      });

      let full = "";
      for await (const chunk of stream) {
        const text = chunk.choices[0]?.delta?.content;
        if (text) {
          onToken(text);
          full += text;
        }
      }
      return full;
    } catch (err) {
      throw new LLMConnectionError(
        "lmstudio",
        `Failed to stream model "${this.model}": ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }

  async streamWithTools(
    request: LLMRequest,
    onChunk: (chunk: StreamChunk) => void,
  ): Promise<{ text: string; toolCalls: ToolCall[] }> {
    try {
      const stream = await this.client.chat.completions.create({
        model: this.model,
        temperature: 0.7,
        max_tokens: request.maxTokens ?? 2048,
        stream: true,
        messages: [
          { role: "system", content: request.systemPrompt },
          ...(request.messages as any),
        ],
        tools: request.tools ? this.convertTools(request.tools) : undefined,
      });

      let fullText = "";
      const toolCalls: ToolCall[] = [];
      // Accumulate streaming tool calls by index
      const pendingToolCalls = new Map<
        number,
        { name: string; arguments: string }
      >();

      for await (const chunk of stream) {
        const delta = chunk.choices[0]?.delta;

        if (delta?.content) {
          onChunk({ type: "text", token: delta.content });
          fullText += delta.content;
        }

        // Tool calls arrive incrementally
        if (delta?.tool_calls) {
          for (const tc of delta.tool_calls) {
            const idx = tc.index;
            if (!pendingToolCalls.has(idx)) {
              pendingToolCalls.set(idx, { name: "", arguments: "" });
            }
            const pending = pendingToolCalls.get(idx)!;
            if (tc.function?.name) {
              pending.name = tc.function.name;
            }
            if (tc.function?.arguments) {
              pending.arguments += tc.function.arguments;
            }
          }
        }

        // Emit completed tool calls on finish
        if (
          chunk.choices[0]?.finish_reason === "tool_calls" ||
          chunk.choices[0]?.finish_reason === "stop"
        ) {
          for (const [, pending] of pendingToolCalls) {
            if (!pending.name) continue;
            try {
              const toolCall: ToolCall = {
                name: pending.name,
                input: JSON.parse(pending.arguments),
              };
              toolCalls.push(toolCall);
              onChunk({ type: "tool_call", toolCall });
            } catch (parseErr) {
              console.warn(
                "[LMStudio] Failed to parse tool call arguments:",
                parseErr,
              );
            }
          }
          pendingToolCalls.clear();
        }
      }

      return { text: fullText, toolCalls };
    } catch (err) {
      throw new LLMConnectionError(
        "lmstudio",
        `Failed to stream with tools using "${this.model}": ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }

  async listModels(): Promise<
    Array<{ modelKey: string; displayName: string; sizeBytes: number }>
  > {
    try {
      const res = await this.lmFetch("/v1/models");
      if (!res.ok) throw new Error(`HTTP ${res.status}: ${res.statusText}`);

      const data = (await res.json()) as {
        data: Array<{ id: string; owned_by?: string }>;
      };

      return data.data.map((m) => ({
        modelKey: m.id,
        displayName: m.id,
        sizeBytes: 0,
      }));
    } catch (err) {
      throw new LLMConnectionError(
        "lmstudio",
        `Failed to list models: ${err instanceof Error ? err.message : String(err)}. Make sure LM Studio is running at ${this.baseURL}`,
      );
    }
  }

  async listDownloadedModels(): Promise<
    Array<{
      modelKey: string;
      displayName: string;
      sizeBytes: number;
      maxContextLength: number;
      vision: boolean;
      trainedForToolUse: boolean;
    }>
  > {
    try {
      const res = await this.lmFetch("/v1/models");
      if (!res.ok) throw new Error(`HTTP ${res.status}: ${res.statusText}`);

      const data = (await res.json()) as {
        data: Array<{ id: string; owned_by?: string }>;
      };

      return data.data.map((m) => ({
        modelKey: m.id,
        displayName: m.id,
        sizeBytes: 0,
        maxContextLength: 0,
        vision: false,
        trainedForToolUse: false,
      }));
    } catch (err) {
      throw new LLMConnectionError(
        "lmstudio",
        `Failed to list downloaded models: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }

  async loadModel(
    modelKey: string,
    _ttl?: number,
  ): Promise<{ identifier: string }> {
    try {
      const res = await this.lmFetch("/v1/models", {
        method: "POST",
        body: JSON.stringify({ model: modelKey }),
      });
      if (!res.ok) {
        const text = await res.text();
        throw new Error(`HTTP ${res.status}: ${text}`);
      }
      const data = (await res.json()) as { id?: string };
      return { identifier: data.id ?? modelKey };
    } catch (err) {
      throw new LLMConnectionError(
        "lmstudio",
        `Failed to load model "${modelKey}": ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }

  async unloadModel(identifier: string): Promise<void> {
    try {
      const res = await this.lmFetch(`/v1/models/${encodeURIComponent(identifier)}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const text = await res.text();
        throw new Error(`HTTP ${res.status}: ${text}`);
      }
    } catch (err) {
      throw new LLMConnectionError(
        "lmstudio",
        `Failed to unload model "${identifier}": ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }

  private async lmFetch(
    path: string,
    options: RequestInit = {},
  ): Promise<Response> {
    const url = `${this.baseURL}${path}`;
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      ...((options.headers as Record<string, string>) || {}),
    };
    if (this.apiKey) {
      headers["Authorization"] = `Bearer ${this.apiKey}`;
    }
    return fetch(url, { ...options, headers });
  }

  private convertTools(
    tools: ToolDefinition[],
  ): OpenAI.Chat.Completions.ChatCompletionTool[] {
    return tools.map((tool) => ({
      type: "function" as const,
      function: {
        name: tool.name,
        description: tool.description,
        parameters: tool.input_schema,
      },
    }));
  }
}
