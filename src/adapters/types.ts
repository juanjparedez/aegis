export interface LLMMessage {
  role: "user" | "assistant";
  content:
  | string
  | Array<
    | { type: "text"; text: string }
    | {
      type: "image";
      source: { type: "base64"; media_type: string; data: string };
    }
  >;
}

export interface ToolDefinition {
  name: string;
  description: string;
  input_schema: {
    type: "object";
    properties: Record<string, any>;
    required?: string[];
  };
}

export interface ToolCall {
  name: string;
  input: Record<string, any>;
}

export interface LLMRequest {
  systemPrompt: string;
  messages: LLMMessage[];
  maxTokens?: number;
  tools?: ToolDefinition[];
}

export interface StreamChunk {
  type: "text" | "tool_call";
  token?: string;
  toolCall?: ToolCall;
}

export interface LLMAdapter {
  readonly name: string;
  send(request: LLMRequest): Promise<string>;
  stream(request: LLMRequest, onToken: (token: string) => void): Promise<string>;
  streamWithTools?(
    request: LLMRequest,
    onChunk: (chunk: StreamChunk) => void
  ): Promise<{ text: string; toolCalls: ToolCall[] }>;
}
