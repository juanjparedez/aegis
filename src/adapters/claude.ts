import Anthropic from "@anthropic-ai/sdk";
import type { LLMAdapter, LLMRequest, StreamChunk, ToolCall } from "./types.js";

export class ClaudeAdapter implements LLMAdapter {
  readonly name = "claude";
  private client: Anthropic;
  private model: string;

  constructor(model = "claude-sonnet-4-5-20250929") {
    this.client = new Anthropic();
    this.model = model;
  }

  async send(request: LLMRequest): Promise<string> {
    const response = await this.client.messages.create({
      model: this.model,
      max_tokens: request.maxTokens ?? 1024,
      system: request.systemPrompt,
      messages: request.messages as any,
      tools: request.tools,
    });

    return response.content
      .filter((block) => block.type === "text")
      .map((block) => block.text)
      .join("");
  }

  async stream(request: LLMRequest, onToken: (token: string) => void): Promise<string> {
    const stream = await this.client.messages.stream({
      model: this.model,
      max_tokens: request.maxTokens ?? 1024,
      system: request.systemPrompt,
      messages: request.messages as any,
      tools: request.tools,
    });

    let full = "";
    for await (const event of stream) {
      if (event.type === "content_block_delta" && event.delta.type === "text_delta") {
        onToken(event.delta.text);
        full += event.delta.text;
      }
    }
    return full;
  }

  async streamWithTools(
    request: LLMRequest,
    onChunk: (chunk: StreamChunk) => void
  ): Promise<{ text: string; toolCalls: ToolCall[] }> {
    const stream = await this.client.messages.stream({
      model: this.model,
      max_tokens: request.maxTokens ?? 2048,
      system: request.systemPrompt,
      messages: request.messages as any,
      tools: request.tools,
    });

    let fullText = "";
    const toolCalls: ToolCall[] = [];
    let currentToolCall: Partial<ToolCall> | null = null;

    for await (const event of stream) {
      if (event.type === "content_block_start") {
        if (event.content_block.type === "tool_use") {
          currentToolCall = {
            name: event.content_block.name,
            input: {},
          };
        }
      } else if (event.type === "content_block_delta") {
        if (event.delta.type === "text_delta") {
          onChunk({ type: "text", token: event.delta.text });
          fullText += event.delta.text;
        } else if (event.delta.type === "input_json_delta" && currentToolCall) {
          // Accumulate JSON input
          currentToolCall.input = {
            ...currentToolCall.input,
            ...JSON.parse(event.delta.partial_json || "{}"),
          };
        }
      } else if (event.type === "content_block_stop" && currentToolCall) {
        toolCalls.push(currentToolCall as ToolCall);
        onChunk({ type: "tool_call", toolCall: currentToolCall as ToolCall });
        currentToolCall = null;
      }
    }

    return { text: fullText, toolCalls };
  }
}
