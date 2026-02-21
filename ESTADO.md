# AEGIS — Estado del proyecto

> Actualizado: 2026-02-15

## Fase actual: Multi-workspace con UX/UI avanzado

### Implementado

#### Core & Security
- [x] CLI de briefing matutino (`npm run briefing`)
- [x] System prompt del orquestador (`src/prompts/orchestrator.ts`)
- [x] Sanitizer con defensa contra prompt injection — hardened (40 tests)
- [x] Interfaz `LLMAdapter` para soporte multi-LLM
- [x] Adapters: Claude, Gemini, GPT, Grok, LMStudio (local)
- [x] Router con segmentación dinámica por trust tier (21 tests)
- [x] Response Validator — credentials, prompt leak, destructive cmds, exfiltration (28 tests)
- [x] Error Taxonomy — AegisError hierarchy con códigos machine-readable (14 tests)
- [x] SQLite + cifrado — AES-256-GCM, better-sqlite3, migrations v11 (8 + 10 tests)

#### Backend (NestJS)
- [x] Health, LLM, Briefing endpoints con SSE streaming
- [x] **Tasks CRUD** — task.controller con subtareas, reorder, AI assist streaming
- [x] **Projects CRUD** — project.controller con AI categorization service
- [x] **Epics CRUD** — epic.controller con junction tables task↔epic, project↔epic
- [x] **Workspaces** — workspace.controller con settings (default LLM, sensitivity, shell)
- [x] **Dashboard configs** — dashboard.controller, persistencia SQLite + localStorage sync
- [x] **Connectors** — connector.controller (Slack, Jira, Asana), credentials cifradas
- [x] **Agents** — agent.controller, semi-autónomo con plan/approve/execute flow, multi-proyecto (N:N junction)
- [x] **Terminal** — TerminalService (node-pty) + TerminalGateway (WebSocket `/ws/terminal`)
- [x] **File system** — browse.service para exploración de archivos
- [x] **Git** — git.controller para operaciones git por proyecto

#### Frontend (Vite + React + Ant Design)
- [x] **Chat** — streaming SSE, conversation branching, retry con prev/next, prompt templates (/slash), A/B comparison, thinking indicator, markdown rendering, token count
- [x] **Workspace Panel** — kanban + lista, drag & drop, filtros (épica, proyecto, status, prioridad), búsqueda de texto, stale task alerts, JSON import
- [x] **Task Detail** — drawer con campos editables, subtareas, insights inteligentes (priority score, bloqueadores, duplicados semánticos, subtareas sugeridas), AI assist con streaming
- [x] **Epics** — create modal, detail modal con tareas asociadas, filtro en workspace
- [x] **Dashboard** — 10 widgets configurables (react-grid-layout), drag & resize, persistencia
  - Widgets: clock, weather, dólar, crypto, news, projects, converter, quickActions, systemMonitor, alerts
- [x] **IDE** — MonacoEditor + FileTree + EditorTabs + TerminalPanel (WebSocket, node-pty)
- [x] **Connectors UI** — ConnectorList + ConnectorForm + SyncHistory
- [x] **Agents UI** — AgentPanel + AgentDetail (muestra proyectos vinculados) + CreateAgentDialog (Select multiple)
- [x] **Config** — LLM selector, sensitivity picker, workspace settings
- [x] **Command Palette** — Ctrl+K, búsqueda en tareas/épicas/proyectos/workspaces + acciones rápidas, filtrado por proyecto, prefijo `>` para acciones
- [x] **Workspace Quick Switch** — Ctrl+Shift+W overlay
- [x] **Sidebar** — hover expand/collapse, pin (localStorage), Badge counts (tasks/agents)

#### Data Layer (SQLite v11)
- [x] Workspaces + workspace_settings
- [x] Projects con workspace_id FK
- [x] Epics con junction tables (epic_projects, task_projects)
- [x] Tasks con epic_id, parent_id, position, git_branch, dueDate
- [x] Dashboard configs (JSON)
- [x] Connectors con credentials cifradas
- [x] Agent sessions + steps con plan/context/input/output cifrados
- [x] Agent session ↔ projects N:N junction (agent_session_projects)
- [x] Conversation history cifrada
- [x] Audit log persistente

### Pendiente (próximo paso natural)
- [ ] Open-Meteo integration — 3era fuente meteorológica sin API key (documentado en `docs/OPEN-METEO-INTEGRATION.md`)
- [ ] Email (IMAP) integration
- [ ] Calendar (CalDAV) integration
- [ ] PWA
- [ ] Deploy a cloud

---

## Arquitectura actual

```
src/
├── briefing.ts              ← CLI wrapper (importa core/orchestrator)
├── core/
│   ├── orchestrator.ts      ← Lógica de negocio: validate, prepare, routing
│   ├── errors.ts            ← AegisError hierarchy (10 error codes, 8 subclases)
│   └── history.ts           ← Conversación in-memory (implements IConversationHistory)
├── auditor/
│   └── auditor.ts           ← Audit logging in-memory (implements IAuditor)
├── db/
│   ├── database.ts          ← AegisDatabase (better-sqlite3, WAL, migrations v11)
│   ├── encryption.ts        ← AES-256-GCM encrypt/decrypt con IV random
│   ├── db.module.ts         ← NestJS DI tokens (DATABASE, HISTORY, AUDITOR, TASK_STORE, PROJECT_STORE, EPIC_TOKEN, WORKSPACE_TOKEN, CONNECTOR_TOKEN, AGENT_TOKEN, WORKSPACE_SETTINGS_TOKEN)
│   ├── sqlite-history.ts    ← SqliteHistory (cifrado)
│   ├── sqlite-auditor.ts    ← SqliteAuditor
│   ├── sqlite-task-store.ts ← Tasks CRUD + subtasks + reorder
│   ├── sqlite-project-store.ts
│   ├── sqlite-epic-store.ts
│   ├── sqlite-workspace-store.ts
│   ├── sqlite-workspace-settings-store.ts
│   ├── sqlite-connector-store.ts
│   └── sqlite-agent-store.ts
├── server/
│   ├── main.ts              ← NestJS bootstrap + WsAdapter
│   ├── app.module.ts        ← Module principal
│   ├── health/              ← GET /api/health
│   ├── llm/                 ← GET /api/llms
│   ├── briefing/            ← POST /api/briefing, /api/briefing/stream
│   ├── tasks/               ← CRUD /api/tasks, subtasks, reorder, AI assist
│   ├── projects/            ← CRUD /api/projects, AI categorization
│   ├── epics/               ← CRUD /api/epics
│   ├── workspaces/          ← CRUD /api/workspaces, settings
│   ├── dashboard/           ← GET/PUT /api/dashboard/config, weather
│   ├── connectors/          ← CRUD /api/connectors, sync, test
│   ├── agents/              ← CRUD /api/agents, sessions, steps, approve/cancel
│   ├── git/                 ← Git operations por proyecto
│   ├── terminal/            ← TerminalService (node-pty) + TerminalGateway (WS)
│   └── filesystem/          ← File browsing service
├── connectors/
│   ├── connector.interface.ts  ← IConnector: testConnection() + sync()
│   ├── connector.registry.ts  ← ConnectorType → implementation map
│   ├── slack.connector.ts
│   ├── jira.connector.ts
│   └── asana.connector.ts
├── agents/
│   └── agent.engine.ts      ← AgentProjectContext, generatePlan() multi-proyecto, shouldAutoApprove()
├── validator/               ← Response validation (28 tests)
├── adapters/                ← Claude, Gemini, GPT, Grok, LMStudio
├── integrations/            ← Slack, Weather
├── router/                  ← Trust tier routing (21 tests)
├── sanitizer/               ← Prompt injection defense (40 tests)
└── prompts/                 ← System prompt

web/                         ← Frontend (Vite + React + Ant Design)
├── src/
│   ├── App.tsx              ← Layout, sidebar (hover expand, pin, badges), tab routing
│   ├── WorkspaceContext.tsx  ← Global workspace state + CRUD
│   ├── types/index.ts       ← Shared types (WorkspaceTask, Epic, Connector, Agent, etc.)
│   ├── components/
│   │   ├── ChatPanel.tsx         ← Chat con streaming, branching, A/B comparison
│   │   ├── CommandPalette.tsx    ← Ctrl+K search overlay
│   │   ├── WorkspaceQuickSwitch.tsx ← Ctrl+Shift+W workspace switch
│   │   ├── ConfigPanel.tsx       ← LLM/sensitivity/workspace settings
│   │   ├── Dashboard.tsx         ← Dashboard wrapper
│   │   ├── workspace/
│   │   │   ├── WorkspacePanel.tsx    ← Vista principal: kanban/lista, filtros, búsqueda
│   │   │   ├── TaskDetailPanel.tsx   ← Drawer detalle: insights, AI assist, subtareas
│   │   │   ├── TaskListView.tsx      ← Tabla con status icons, priority colors, due dates
│   │   │   ├── KanbanBoard.tsx       ← Board drag & drop
│   │   │   ├── KanbanCard.tsx        ← Card con status icon, priority, due date
│   │   │   ├── KanbanColumn.tsx      ← Columna con drop zone, empty state
│   │   │   ├── SubtaskList.tsx       ← Lista de subtareas con CRUD
│   │   │   ├── GitPanel.tsx          ← Git operations UI
│   │   │   ├── EpicCreateModal.tsx
│   │   │   ├── EpicDetailModal.tsx
│   │   │   └── taskUtils.ts          ← Shared: PRIORITY_COLORS, STATUS_CONFIG, isOverdue, formatDueDate
│   │   ├── dashboard/
│   │   │   ├── DashboardContainer.tsx ← react-grid-layout, drag & resize
│   │   │   ├── widgetRegistry.ts     ← 10 widget definitions
│   │   │   └── widgets/              ← Clock, Weather, Dolar, Crypto, News, Projects, Converter, QuickActions, SystemMonitor, Alerts
│   │   ├── ide/
│   │   │   ├── IdePanel.tsx          ← Layout: FileTree + Editors + Terminal
│   │   │   ├── FileTree.tsx          ← Árbol de archivos
│   │   │   ├── MonacoEditor.tsx      ← Editor Monaco
│   │   │   ├── EditorTabs.tsx        ← Tabs de archivos abiertos
│   │   │   └── TerminalPanel.tsx     ← Terminal XTerm.js + WebSocket
│   │   ├── connectors/              ← ConnectorList, ConnectorForm, ConnectorSyncHistory
│   │   └── agents/                  ← AgentPanel, AgentDetail, CreateAgentDialog
│   ├── hooks/
│   │   ├── useStream.ts        ← SSE streaming via POST
│   │   ├── useTaskAssist.ts    ← AI assist streaming for tasks
│   │   └── useTerminal.ts      ← WebSocket terminal con reconnect backoff
│   ├── utils/
│   │   └── taskAnalytics.ts    ← Priority score, blockers, duplicates, suggestions, stale alerts
│   ├── styles/
│   │   ├── theme.ts            ← Ant Design dark theme tokens
│   │   ├── typography.ts       ← Shared LABEL_STYLE constant
│   │   └── animations.css
│   └── services/
│       └── api.ts              ← Fetch wrapper para /api/* (tasks, projects, epics, workspaces, connectors, agents, dashboard, git, terminal, filesystem)
```

## API Endpoints

| Método | Path | Descripción |
|--------|------|-------------|
| GET | /api/health | Health check |
| GET | /api/llms | Lista LLMs con trust tier |
| POST | /api/briefing | Respuesta completa |
| POST | /api/briefing/stream | SSE streaming con conversation history |
| CRUD | /api/tasks | Tareas + subtareas + reorder + assist |
| CRUD | /api/projects | Proyectos + AI categorization |
| CRUD | /api/epics | Épicas + junction tables |
| CRUD | /api/workspaces | Workspaces + settings |
| GET/PUT | /api/dashboard/config | Dashboard widget config |
| GET | /api/dashboard/weather | Clima multi-fuente |
| CRUD | /api/connectors | Connectors (Slack/Jira/Asana) + sync + test |
| CRUD | /api/agents | Agent sessions + steps + approve/cancel |
| CRUD | /api/git/:projectId | Git operations por proyecto |
| WS | /ws/terminal | Terminal WebSocket (node-pty) |
| GET | /api/filesystem/browse | File system browsing |

## Security Model — Defense in Depth

| Capa | Componente | Función |
|------|-----------|---------|
| 1 | Sanitizer | Input: strip unicode, homoglyphs, base64, context stuffing, 19+ patterns |
| 2 | Router | Segmentación por trust tier + data sensitivity |
| 3 | Validator | Output: credential leaks, prompt leak, destructive cmds, exfiltration |
| 4 | Auditor | Logging: request/response audit trail, input hashing, threat summary |
| 5 | Encryption | AES-256-GCM para descriptions, credentials, agent data at rest |
| 6 | Terminal | Shell whitelist, blocked paths, max 10 sessions, 4KB input, 30min timeout |

## Router — Modelo de confianza

| Trust Tier | LLMs | Acceso a datos |
|------------|-------|---------------|
| `HIGH` | claude | public, work, personal, health |
| `MEDIUM` | gemini | public, personal |
| `LOW` | gpt, grok | public |
| `LOCAL_ONLY` | lmstudio | public + **financial** (datos nunca salen de la máquina) |
| — | — | credentials: NUNCA, ningún LLM |

## Uso

```bash
# CLI
npm run briefing
npm run briefing -- --llm gemini --sensitivity public "análisis"
npm run briefing -- --slack --slack-channels general,dev

# Server
npm run server
# → http://localhost:3001

# Frontend dev
cd web && npm run dev
# → http://localhost:5173 (proxy to :3001)

# Tests
npm test  # 460 tests (34 test files)
```

## Variables de entorno

| Variable | Uso |
|----------|-----|
| `ANTHROPIC_API_KEY` | Claude adapter |
| `GEMINI_API_KEY` | Gemini adapter |
| `OPENAI_API_KEY` | GPT adapter |
| `XAI_API_KEY` | Grok adapter |
| `SLACK_BOT_TOKEN` | Integración Slack (lectura) |
| `LMSTUDIO_MODEL` | Modelo a usar en LMStudio (default: qwen/qwen3-4b-2507) |
| `AEGIS_DB_PATH` | Path al archivo SQLite (default: `aegis.db`) |
| `AEGIS_ENCRYPTION_KEY` | 32 bytes hex para AES-256-GCM |
| `OPENWEATHER_API_KEY` | OpenWeatherMap API key |
| `WEATHERAPI_KEY` | WeatherAPI.com key |

## Changelog

### 2026-02-15 (session 12)
- Agent multi-proyecto: migration v11 con junction table `agent_session_projects`, `AgentProjectContext` tipado
- `generatePlan()` genera search steps por proyecto cuando hay múltiples proyectos
- AgentService inyecta PROJECT_STORE para construir contexto de proyectos
- CreateAgentDialog: Select multiple para proyectos
- AgentDetail: muestra Tags con nombre de cada proyecto vinculado
- CommandPalette: filtrado por proyecto (tareas vinculadas), prefijo `>` para solo acciones rápidas
- Task descriptions en CommandPalette incluyen nombres de proyectos vinculados
- 460 tests (7 nuevos: 2 engine multi-proyecto + 5 store multi-proyecto)

### 2026-02-15 (session 11)
- UX/UI improvements: color-coding tareas (status icons, priority colors), search bar + quick filters, sidebar badges con hover expand/pin
- Command Palette (Ctrl+K): búsqueda en tareas/épicas/proyectos/workspaces + acciones rápidas
- TaskDetailPanel: insights inteligentes (priority score, blockers, semantic duplicates, suggested subtasks), AI assist con streaming, overflow menu para delete
- Stale task alerts banner + JSON bulk import
- Shared utilities: taskUtils.ts (visual), taskAnalytics.ts (insight logic), typography.ts (LABEL_STYLE)
- Empty states en KanbanColumn, TaskListView
- Dead code cleanup: removido TaskPanel import y estados no usados

### 2026-02-12 (session 10)
- Multi-workspace orchestrator: connectors (Slack/Jira/Asana), agents (semi-autonomous), context switching
- Connector system: generic IConnector interface, registry, credentials cifradas
- Agent system: plan → approve → execute flow, auto-approve read-only steps
- Workspace settings: default LLM, sensitivity, terminal shell per workspace

### 2026-02-11 (sessions 6-9)
- Projects, Epics, Tasks CRUD completo con subtareas y junction tables
- Kanban board con drag & drop + reorder
- Dashboard: 10 widgets configurables con react-grid-layout
- IDE tab: MonacoEditor + FileTree + Terminal (node-pty + WebSocket)
- Git integration per proyecto
- File system browsing
- Conversation branching, A/B comparison, prompt templates, token counter
- Workspace quick switch (Ctrl+Shift+W)
- SQLite migrations v6→v10

### 2026-02-09 (session 5)
- Weather dashboard: integración multi-fuente con sanitización (12 tests)
- Dashboard controller + service (NestJS)
- Total: 241 tests passing

### 2026-02-08 (sessions 1-4)
- Proyecto inicializado: CLI, sanitizer, adapters, router, Slack, LMStudio
- NestJS backend, Web UI (Vite + React + Ant Design)
- Response validator, conversation history, auditor
- SQLite + encryption, error taxonomy, NestJS DI
- Total progresión: 107 → 140 → 192 tests
