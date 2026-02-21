# AEGIS — Tool Calling Implementation

## What was implemented

### 1. **Prompt Update** (`.personal/system-prompt.md`)

Added distinction between **PROJECTS** (strategic) and **TASKS** (operational):

- **Projects**: Subject to strict anti-dispersion rules (max 4 active)
- **Tasks**: Unlimited backlog, no restrictions
- Added tool definition for `create_task` in the system prompt

### 2. **Backend Tool Calling** (`src/adapters/`, `src/server/briefing/`)

**New interfaces** (`src/adapters/types.ts`):

```typescript
interface ToolDefinition {
  name: string;
  description: string;
  input_schema: { ... }
}

interface ToolCall {
  name: string;
  input: Record<string, any>;
}

interface StreamChunk {
  type: "text" | "tool_call";
  token?: string;
  toolCall?: ToolCall;
}
```

**Claude adapter** (`src/adapters/claude.ts`):

- Added `streamWithTools()` method
- Parses tool use blocks from Claude API
- Returns both text and tool calls

**Briefing service** (`src/server/briefing/briefing.service.ts`):

- Tool definition: `create_task` with parameters (title, description, priority, category)
- `streamWithToolSupport()`: Detects tool calls and executes them
- `executeToolCall()`: Creates tasks in database via `SqliteTaskStore`
- Injects confirmation message into stream: "✅ Tarea creada: ..."

### 3. **Task Creation Flow**

User → Chat → LLM (with tools) → Tool call detected → Task created in DB → Notification in stream

Example conversation:

```
User: "Crear una tarea para mejorar la UI de AEGIS"
AEGIS: [calls create_task tool]
✅ Tarea creada: "Mejorar UI de AEGIS" (medium)
```

## How to use

### 1. Start the server

```bash
# Terminal 1
npm run server
```

### 2. Start the frontend

```bash
# Terminal 2
cd web && npm run dev
```

### 3. Chat with AEGIS

Open http://localhost:5173 and ask to create tasks:

- "Crear una tarea para investigar X"
- "Agregar al backlog: diseñar feature Y"
- "Necesito una tarea urgente para fix Z"

AEGIS will:

1. Create the task in the database
2. Notify you in the chat: "✅ Tarea creada: ..."
3. Auto-populate title, description, priority, category

### 4. View tasks

Click on "Tareas" tab to see created tasks. They'll have:

- `source: "llm_assistant"` (to distinguish from manual tasks)
- Priority suggested by AEGIS based on context
- Category extracted from conversation

## Current Limitations

1. **Claude and LMStudio support tools**: Gemini, GPT, and Grok fall back to text-only mode
2. **Task list doesn't auto-refresh**: Switch to tasks tab or reload page to see new tasks
3. **One-way tool calls**: LLM creates tasks but can't read/update/delete them (yet)

## LLM Support Matrix

| LLM          | Tool Calling | Notes                                   |
| ------------ | ------------ | --------------------------------------- |
| **Claude**   | ✅ Yes       | Full support via Anthropic API          |
| **LMStudio** | ✅ Yes       | Uses OpenAI-compatible function calling |
| **Gemini**   | ❌ No        | Text-only mode                          |
| **GPT**      | ❌ No        | Not implemented yet (API supports it)   |
| **Grok**     | ❌ No        | Not implemented yet                     |

## Future Improvements

- [ ] Add tools: `list_tasks`, `update_task`, `delete_task`
- [ ] Auto-refresh task list when tool calls are detected
- [ ] Support tools in Gemini/GPT adapters
- [ ] Add more tools: `set_reminder`, `create_project`, etc.
- [ ] Test tool calling with different LMStudio models

## Why LMStudio is Perfect for This

LMStudio with tool calling gives you:

- **100% local task creation** — No data leaves your machine
- **No API costs** — Run as many task operations as you want
- **Privacy-first** — Financial/personal tasks stay on your hardware
- **Fast iteration** — Load/unload models on-demand

Recommended models for tool calling:

- `qwen/qwen3-4b-2507` (default, fast, good accuracy)
- `mistral/mistral-7b-instruct` (better reasoning)
- `llama3-8b-instruct` (good balance)

## Test Results

All 241 tests passing ✅

Tool calling was tested manually (no automated tests yet for tool execution).
