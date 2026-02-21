# AEGIS — Guía de desarrollo

> Este archivo es la fuente de verdad para cualquier asistente de IA o desarrollador.
> Aplica en Claude Code, Copilot, Antigravity, Cursor, o cualquier herramienta.

## Onboarding rápido

Antes de hacer cualquier cambio, leé:
1. **Este archivo** — Reglas y convenciones
2. **`ESTADO.md`** (raíz) — Estado actual, qué está implementado, qué falta, cómo correr
3. **`docs/AEGIS-architecture.md`** — Modelo de seguridad y arquitectura completa

## Reglas de desarrollo

1. **Preguntame antes de tomar decisiones de diseño** — No asumas
2. **No instales dependencias que no estén justificadas** — Cada dep se discute
3. **Los tests de seguridad van ANTES que la implementación** — Security by design
4. **Un paso a la vez** — No scaffoldees todo junto, cada cambio deja el proyecto funcional
5. **No rompas tests existentes** — Antes de hacer un PR, `npm test` tiene que pasar

## Stack

- **Backend**: NestJS + TypeScript + tsx (ESM)
- **Frontend**: Vite + React + Ant Design (en `web/`, su propio package.json)
- **Tests**: vitest
- **Futuro**: SQLite con cifrado, BullMQ + Redis

## Cómo correr

```bash
# Tests (140 actualmente)
npm test

# CLI
npm run briefing
npm run briefing -- --llm gemini --sensitivity public "mensaje"

# Server (NestJS, puerto 3001)
npm run server

# Frontend dev (Vite, puerto 5173, proxy a :3001)
cd web && npm run dev
```

## Convenciones de código

- TypeScript estricto (`strict: true`)
- ESM (`"module": "ESNext"`, imports con `.js`)
- NestJS con `@Inject()` explícito (tsx no emite decorator metadata)
- Tests en el mismo directorio que el código: `foo.ts` → `foo.test.ts`
- Nombres en inglés para código, español rioplatense para UI y documentación

## Estructura del proyecto

```
src/
├── briefing.ts              ← CLI wrapper delgado
├── core/
│   ├── orchestrator.ts      ← Lógica de negocio compartida CLI/API
│   └── history.ts           ← Conversation history in-memory
├── auditor/
│   └── auditor.ts           ← Audit logging (request/response, input hash, threat summary)
├── server/                  ← NestJS backend
│   ├── main.ts              ← Bootstrap
│   ├── app.module.ts
│   ├── health/              ← GET /api/health
│   ├── llm/                 ← GET /api/llms
│   └── briefing/            ← POST /api/briefing, /api/briefing/stream
├── validator/               ← Response validation (output del LLM)
├── sanitizer/               ← Input sanitization (prompt injection defense)
├── router/                  ← Trust tier + data segmentation
├── adapters/                ← LLMAdapter interface + 5 implementaciones
├── integrations/            ← Slack ingestion
└── prompts/                 ← System prompt

web/                         ← Frontend separado
├── src/
│   ├── App.tsx
│   ├── components/          ← ChatPanel, LLMSelector, etc
│   ├── hooks/useStream.ts   ← SSE streaming via POST
│   ├── services/api.ts
│   └── styles/theme.ts
```

## Modelo de seguridad (4 capas)

| Capa | Módulo | Función |
|------|--------|---------|
| 1 | `sanitizer/` | Input: strip unicode, homoglyphs, base64, context stuffing, 19+ patterns |
| 2 | `router/` | Segmentar datos por trust tier del LLM |
| 3 | `validator/` | Output: credential leaks, prompt leak, destructive cmds, exfiltration, encoded payloads |
| 4 | `auditor/` | Logging: request/response audit trail, input hashing, threat summary |
| 5 | Wrapping | Datos externos (Slack) aislados como `UNTRUSTED` |

## Router — Trust tiers

| Tier | LLMs | Datos permitidos |
|------|-------|-----------------|
| HIGH | claude | public, work, personal, health |
| MEDIUM | gemini | public, personal |
| LOW | gpt, grok | public |
| LOCAL_ONLY | lmstudio | financial (datos nunca salen de la máquina) |
| — | — | credentials: **NUNCA**, ningún LLM |

## Decisiones técnicas tomadas (no cambiar sin discutir)

1. **Core orchestrator extraído** — `src/core/orchestrator.ts` comparte lógica entre CLI y NestJS
2. **NestJS con `@Inject()` explícito** — tsx/ESM no soporta `emitDecoratorMetadata`
3. **Response validator post-stream** — Se valida la respuesta completa después del streaming
4. **History in-memory** — Sin DB todavía, sesiones volátiles, max 50 msgs/sesión
5. **Frontend fetch+ReadableStream** — No EventSource porque necesitamos POST
6. **CORS localhost-only** — API keys nunca expuestas al frontend
7. **lmstudio NO accede PUBLIC** — Router lo filtra, solo FINANCIAL
8. **Auditor nunca guarda input crudo** — Solo SHA256 hash truncado del input

## Qué falta (priorizado)

Ver `ESTADO.md` para la lista actualizada. En resumen:
- Error taxonomy (errores tipados)
- SQLite + cifrado

## Variables de entorno

| Variable | Requerida por |
|----------|--------------|
| `ANTHROPIC_API_KEY` | Claude adapter |
| `GEMINI_API_KEY` | Gemini adapter |
| `OPENAI_API_KEY` | GPT adapter |
| `XAI_API_KEY` | Grok adapter |
| `SLACK_BOT_TOKEN` | Integración Slack |
| `LMSTUDIO_MODEL` | LMStudio (default: qwen/qwen3-4b-2507) |

## Cómo retomar desde otra herramienta

Si estás usando un asistente de IA diferente (Copilot, Antigravity, Cursor), decile:

```
Leé ESTADO.md y docs/DEVELOPMENT.md antes de hacer cualquier cambio.
```

Esos dos archivos tienen todo el contexto necesario para retomar.
