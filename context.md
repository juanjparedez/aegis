# AEGIS — Contexto para IA

AEGIS es un workspace orchestrator personal. Backend NestJS + SQLite (better-sqlite3, migraciones v1-v11). Frontend Vite + React + Ant Design (dark mode). ~192 archivos TS/TSX, 460 tests. Todo en español (UI, mensajes).

## Stack

- **Backend:** NestJS, SQLite, AES-256-GCM encryption, SSE streaming, WebSockets (ws)
- **Frontend:** React 18, Ant Design 5, Monaco Editor, react-grid-layout, xterm.js
- **LLMs:** Claude, Gemini, GPT, Grok, LMStudio (local). Router con trust tiers y sensitivity levels

## Features actuales (1 linea c/u)

- **Chat multi-LLM** — streaming SSE, retry con otro modelo, comparacion A/B lado a lado, historial cifrado
- **Workspaces** — entidad formal en DB, selector en sidebar, manager CRUD, quick switch (Ctrl+Shift+W), settings por workspace
- **Proyectos** — CRUD con path local, file explorer, analizador de proyecto, categorizacion AI, scoped por workspace
- **Tareas** — CRUD con status/prioridad/categoria, subtareas, kanban board, vinculacion N:N con proyectos y epics, reorder, color-coding (status icons, priority colors), due dates con alerta de vencimiento, stale task alerts, JSON bulk import
- **Task Detail** — drawer con campos editables, insights inteligentes (priority score, bloqueadores, duplicados semánticos, subtareas sugeridas), AI assist con streaming, overflow menu
- **Epics** — agrupacion de tareas con status/prioridad/color/label, progreso calculado
- **Dashboard** — 10 widgets (reloj, clima, dolar, crypto, noticias, proyectos, conversor, quick actions, system monitor, alertas), layout draggable, config persistente
- **IDE integrado** — file tree, Monaco editor con tabs, terminal PTY via WebSocket (node-pty), multi-sesion
- **Conectores** — framework generico pull-only con Slack, Jira, Asana; credentials encriptadas, sync manual, historial de syncs
- **Agentes** — semi-autonomos: generan plan multi-proyecto (N:N junction), auto-aprueban pasos read-only, pasos destructivos requieren aprobacion humana, pause/resume/cancel
- **Command Palette** — Ctrl+K, busqueda en tareas/epicas/proyectos/workspaces + acciones rapidas, filtrado por proyecto (tareas vinculadas), prefijo `>` para acciones
- **Sidebar** — hover expand/collapse, pin (localStorage), badge counts (tasks pendientes, agents)
- **Search/Filters** — barra de busqueda por texto + quick filters (status, prioridad) en workspace
- **Seguridad** — sanitizer anti-prompt-injection, response validator, sensitivity routing (financial solo local), audit trail

## Estructura clave

```
src/db/          — interfaces + implementaciones SQLite (store pattern con DI tokens)
src/server/      — controllers + services NestJS (REST + WebSocket)
src/connectors/  — implementaciones Slack/Jira/Asana
src/agents/      — engine de planificacion multi-proyecto y ejecucion
web/src/         — React app (components/, contexts/, hooks/, services/, utils/, styles/)
```

## Utilities compartidas

- `web/src/components/workspace/taskUtils.ts` — PRIORITY_COLORS, STATUS_CONFIG, isOverdue, formatDueDate (visual)
- `web/src/utils/taskAnalytics.ts` — priority score, blockers, semantic duplicates (Jaccard), subtask suggestions, stale alerts (logic)
- `web/src/styles/typography.ts` — LABEL_STYLE constant (uppercase, 600 weight, 11px)

## Pendiente de verificacion manual (session actual)

- Crear agente con 2+ proyectos → session muestra ambos → plan steps referencian paths de ambos
- Ctrl+K → escribir nombre de proyecto → aparecen tareas vinculadas a ese proyecto
- Ctrl+K → escribir `>` → muestra solo acciones rapidas
- Backward compat: crear agente con 1 solo proyecto → sigue funcionando igual

## Podria mejorarse / agregarse

- **Agentes:** conectar con LLM real para generar planes (hoy es mock), WebSocket para progreso real-time, ejecucion real de pasos, actualizar/editar projectIds de session existente
- **Conectores:** push bidireccional, polling automatico con intervalo configurable, mas tipos (GitHub, Notion, Trello, email IMAP, calendar CalDAV)
- **Dashboard:** mas widgets, drag-to-resize mejorado, dashboards por workspace
- **Chat:** RAG con archivos del proyecto, memoria conversacional cross-session, prompt library compartida
- **IDE:** LSP basico, git integrado en UI (diff viewer, staging), split editor
- **Busqueda:** full-text search mejorado (fuzzy matching, filtros combinados, indexado)
- **Notificaciones:** sistema de alertas push (connector events, agent approvals needed, due dates)
- **Deploy:** PWA, Docker compose, auth multi-usuario
- **Testing:** E2E con Playwright, coverage threshold enforcement
- **Performance:** code splitting (bundle es 2.6MB), lazy loading de tabs, virtual scrolling en listas largas
