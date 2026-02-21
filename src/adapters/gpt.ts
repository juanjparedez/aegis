import OpenAI from "openai";
import type { LLMAdapter, LLMRequest } from "./types.js";

export class GPTAdapter implements LLMAdapter {
  readonly name = "gpt";
  private client: OpenAI;
  private model: string;

  constructor(model = "gpt-4o") {
    this.client = new OpenAI();
    this.model = model;
  }

  async send(request: LLMRequest): Promise<string> {
    const response = await this.client.chat.completions.create({
      model: this.model,
      max_tokens: request.maxTokens ?? 1024,
      messages: [
        { role: "system", content: request.systemPrompt },
        ...(request.messages as any),
      ],
    });

    return response.choices[0]?.message?.content ?? "";
  }

  async stream(request: LLMRequest, onToken: (token: string) => void): Promise<string> {
    const stream = await this.client.chat.completions.create({
      model: this.model,
      max_tokens: request.maxTokens ?? 1024,
      stream: true,
      messages: [
        { role: "system", content: request.systemPrompt },
        ...(request.messages as any),
      ],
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
  }
}
