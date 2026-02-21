import { GoogleGenerativeAI } from "@google/generative-ai";
import type { LLMAdapter, LLMRequest, StreamChunk, ToolCall } from "./types.js";
import { LLMConnectionError, MissingApiKeyError } from "../core/errors.js";

function mapSchemaToGemini(schema: any): any {
  if (!schema) return undefined;

  const typeMap: Record<string, string> = {
    "object": "OBJECT",
    "string": "STRING",
    "number": "NUMBER",
    "integer": "INTEGER",
    "boolean": "BOOLEAN",
    "array": "ARRAY"
  };

  const newSchema: any = {
    type: typeMap[schema.type?.toLowerCase()] || schema.type,
    description: schema.description,
  };

  if (schema.properties) {
    newSchema.properties = {};
    for (const key in schema.properties) {
      newSchema.properties[key] = mapSchemaToGemini(schema.properties[key]);
    }
  }

  if (schema.required) {
    newSchema.required = schema.required;
  }

  if (schema.items) {
    newSchema.items = mapSchemaToGemini(schema.items);
  }

  if (schema.enum) {
    newSchema.enum = schema.enum;
  }

  return newSchema;
}

export class GeminiAdapter implements LLMAdapter {
  readonly name = "gemini";
  private client: GoogleGenerativeAI;
  private model: string;

  constructor(model = "gemini-2.5-flash") {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) throw new MissingApiKeyError("GEMINI_API_KEY", "export GEMINI_API_KEY=...");
    this.client = new GoogleGenerativeAI(apiKey);
    this.model = model;
  }

  private prepareRequest(request: LLMRequest) {
    const tools = request.tools?.map((tool) => ({
      name: tool.name,
      description: tool.description,
      parameters: mapSchemaToGemini(tool.input_schema),
    }));

    const modelParams: any = {
      model: this.model,
      systemInstruction: request.systemPrompt,
    };

    if (tools && tools.length > 0) {
      modelParams.tools = [{ functionDeclarations: tools }];
    }

    const model = this.client.getGenerativeModel(modelParams);

    const contents = request.messages.map((m) => {
      let parts: any[] = [];
      if (typeof m.content === "string") {
        parts = [{ text: m.content }];
      } else {
        parts = m.content.map((c) => {
          if (c.type === "text") {
            return { text: c.text };
          } else if (c.type === "image") {
            return {
              inlineData: {
                mimeType: c.source.media_type,
                data: c.source.data,
              },
            };
          }
          return { text: "" };
        });
      }
      return {
        role: m.role === "assistant" ? "model" : "user",
        parts,
      };
    });

    return { model, contents };
  }

  async send(request: LLMRequest): Promise<string> {
    const { model, contents } = this.prepareRequest(request);
    const result = await model.generateContent({ contents });
    return result.response.text();
  }

  async listModels(): Promise<Array<{ id: string; displayName: string }>> {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) throw new MissingApiKeyError("GEMINI_API_KEY", "export GEMINI_API_KEY=...");

    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models?key=${apiKey}`
    );
    if (!res.ok) {
      throw new LLMConnectionError("gemini", `Failed to list models: ${res.status} ${res.statusText}`);
    }
    const data = await res.json() as {
      models: Array<{ name: string; displayName: string; supportedGenerationMethods: string[] }>;
    };

    return data.models
      .filter((m) => m.supportedGenerationMethods.includes("generateContent"))
      .map((m) => ({
        id: m.name.replace("models/", ""),
        displayName: m.displayName,
      }));
  }

  async stream(request: LLMRequest, onToken: (token: string) => void): Promise<string> {
    const { model, contents } = this.prepareRequest(request);

    const result = await model.generateContentStream({ contents });

    let full = "";
    for await (const chunk of result.stream) {
      let text = "";
      try {
        text = chunk.text();
      } catch (e) {
        // Ignore if no text (e.g. tool call or safety block)
      }

      if (text) {
        onToken(text);
        full += text;
      }
    }
    return full;
  }

  async streamWithTools(
    request: LLMRequest,
    onChunk: (chunk: StreamChunk) => void
  ): Promise<{ text: string; toolCalls: ToolCall[] }> {
    const { model, contents } = this.prepareRequest(request);
    const result = await model.generateContentStream({ contents });

    let fullText = "";
    const toolCalls: ToolCall[] = [];

    for await (const chunk of result.stream) {
      const candidates = chunk.candidates || [];
      const parts = candidates[0]?.content?.parts || [];

      for (const part of parts) {
        if (part.text) {
          fullText += part.text;
          onChunk({ type: "text", token: part.text });
        } else if (part.functionCall) {
          const toolCall: ToolCall = {
            name: part.functionCall.name,
            input: part.functionCall.args as Record<string, any>,
          };
          toolCalls.push(toolCall);
          onChunk({ type: "tool_call", toolCall });
        }
      }
    }

    return { text: fullText, toolCalls };
  }
}
