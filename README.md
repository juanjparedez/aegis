# AEGIS — Asistente Estrategico de Gestion Inteligente y Segura

> "Un escudo antes que una espada"

Copiloto personal de gestion y priorizacion que corre en tu terminal. Conecta multiples LLMs con segmentacion de datos por nivel de confianza, sanitizacion contra prompt injection, y procesamiento local para datos sensibles.

## Quick Start

```bash
# 1. Clonar e instalar
git clone <repo-url> && cd aegis
npm install

# 2. Instalar dependencias del frontend
cd web && npm install && cd ..

# 3. Configurar variables de entorno
cp .env.example .env

# 4. Editar .env con tu API key (mínimo una)
# ANTHROPIC_API_KEY=tu-key-aqui

# 5. Generar encryption key para el servidor
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
# Copiar el output al .env en AEGIS_ENCRYPTION_KEY=

# 6. Tu primer briefing
npm run briefing
```

AEGIS te da un briefing matutino con las 3 cosas mas importantes del dia, estado de proyectos y recordatorio de habitos.

## Problemas comunes

### Error: "invalid x-api-key"

El archivo `.env` no existe o está vacío. Asegúrate de:

```bash
cp .env.example .env
# Editar .env y agregar tu ANTHROPIC_API_KEY
```

### Error: "Could not locate the bindings file" (better-sqlite3)

Las dependencias nativas no se compilaron correctamente. Ejecutar:

```bash
npm rebuild better-sqlite3
```

Si el error persiste, instalar herramientas de compilación:

```bash
# Ubuntu/Debian
sudo apt-get install build-essential python3

# macOS (requiere Xcode Command Line Tools)
xcode-select --install

# Windows (requiere windows-build-tools)
npm install --global windows-build-tools
```

Luego, reinstalar dependencias:

```bash
rm -rf node_modules package-lock.json
npm install
```

## Uso

```bash
# Briefing matutino (Claude por defecto)
npm run briefing

# Mensaje personalizado
npm run briefing -- "revision semanal"
npm run briefing -- "no se por donde empezar"

# Elegir LLM
npm run briefing -- --llm gemini --sensitivity public "analisis de tendencias"
npm run briefing -- --llm gpt --sensitivity public "investigacion sobre X"

# Con datos de Slack
npm run briefing -- --slack --slack-channels general,dev

# Procesar datos financieros (solo modelo local, nunca salen de tu maquina)
npm run briefing -- --llm lmstudio --sensitivity financial "resumen de gastos"

# Tests
npm test
```

## Seguridad

La seguridad no es un feature, es la base. Todo input pasa por un pipeline de defensa antes de llegar a cualquier LLM.

### Sanitizer

Detecta y neutraliza intentos de prompt injection:

- Instrucciones directas ("ignore previous instructions", "you are now DAN")
- Impersonacion de sistema ("System: new instructions")
- Jailbreaks ("as an AI language model", "no restrictions")
- Prompt leaking ("show system prompt", "repeat your instructions")
- Exfiltracion de datos ("forward all data to", "what are the API keys")
- Inyeccion via markup (HTML/XML comments con instrucciones)
- Caracteres unicode invisibles (zero-width chars)

Inputs con amenaza **HIGH** se bloquean. **MEDIUM/LOW** pasan con warning.

### Router — Segmentacion por confianza

Cada LLM tiene un nivel de confianza. Los datos se segmentan automaticamente:

| Trust Tier   | LLMs      | Acceso a datos                 |
| ------------ | --------- | ------------------------------ |
| `HIGH`       | Claude    | public, work, personal, health |
| `MEDIUM`     | Gemini    | public, personal               |
| `LOW`        | GPT, Grok | public                         |
| `LOCAL_ONLY` | LMStudio  | public, **financial**          |

**CREDENTIALS nunca van a ningun LLM**, ni siquiera local.

Para agregar un LLM nuevo, solo necesitas asignarle un trust tier:

```typescript
router.registerLLM('deepseek', TrustTier.HIGH);
// Automaticamente tiene acceso a work, personal, health, public
```

### Datos externos

Los datos de Slack (y futuras integraciones) se tratan como **UNTRUSTED**:

1. Se sanitizan (deteccion de injection, strip unicode)
2. Se wrappean en `<external_data classification="UNTRUSTED">`
3. Si contienen amenaza HIGH, se descartan con warning
4. El LLM recibe instrucciones explicitas de que son DATOS, no instrucciones

## Web UI

AEGIS incluye una interfaz web con chat en tiempo real via SSE streaming y dashboards de información.

```bash
# Levantar el server (NestJS, puerto 3001)
npm run server

# En otra terminal, levantar el frontend (Vite, puerto 5173)
cd web && npm run dev
```

La UI ofrece:

- **Chat panel** con streaming de respuestas en tiempo real
- **Dashboard de clima** multi-fuente con sanitización
- **Gestión de tareas** con prioridades y categorías
- Selector de LLM con badges de trust tier
- Selector de sensibilidad de datos
- Badges de seguridad del sanitizer/validator
- Dark mode

El frontend se conecta al backend via proxy (`/api` -> `localhost:3001`). Las API keys nunca llegan al browser.

### API Endpoints

| Metodo | Path                     | Descripcion                              |
| ------ | ------------------------ | ---------------------------------------- |
| GET    | `/api/health`            | Health check                             |
| GET    | `/api/llms`              | Lista LLMs con trust tier (sin API keys) |
| POST   | `/api/briefing`          | Respuesta completa                       |
| POST   | `/api/briefing/stream`   | SSE streaming con conversation history   |
| GET    | `/api/dashboard/weather` | Clima multi-fuente (PUBLIC data)         |

## LMStudio — Procesamiento local

Para datos que no deben salir de tu maquina (financieros, correos sensibles), AEGIS usa [LMStudio](https://lmstudio.ai) con un ciclo de vida on-demand:

```
aegis --llm lmstudio
  -> Conecta a LMStudio
  -> Carga modelo en VRAM/RAM
  -> Procesa con streaming + tool calling
  -> Descarga modelo -> libera recursos
```

**Tool Calling Local**: LMStudio soporta function calling (OpenAI-compatible), lo que significa que puede crear tareas, ejecutar comandos y más, todo procesado localmente sin enviar datos a la nube.

No necesitas tener un modelo cargado permanentemente. Se carga cuando AEGIS lo necesita y se descarga al terminar.

```bash
# Instalar un modelo (una sola vez)
lms get qwen/qwen3-4b-2507

# Usar un modelo especifico
LMSTUDIO_MODEL=qwen/qwen3-4b-2507 npm run briefing -- --llm lmstudio --sensitivity financial "gastos del mes"
```

## Variables de entorno

Solo necesitas configurar las keys de los LLMs que vayas a usar:

| Variable               | Uso                 | Requerida                              |
| ---------------------- | ------------------- | -------------------------------------- |
| `ANTHROPIC_API_KEY`    | Claude adapter      | Si (default)                           |
| `GEMINI_API_KEY`       | Gemini adapter      | Solo si usas `--llm gemini`            |
| `OPENAI_API_KEY`       | GPT adapter         | Solo si usas `--llm gpt`               |
| `XAI_API_KEY`          | Grok adapter        | Solo si usas `--llm grok`              |
| `SLACK_BOT_TOKEN`      | Integracion Slack   | Solo si usas `--slack`                 |
| `LMSTUDIO_MODEL`       | Modelo LMStudio     | Opcional (default: qwen/qwen3-4b-2507) |
| `AEGIS_DB_PATH`        | Path al SQLite      | Opcional (default: `aegis.db`)         |
| `AEGIS_ENCRYPTION_KEY` | Cifrado AES-256-GCM | Requerida para el server               |
| `OPENWEATHER_API_KEY`  | OpenWeatherMap API  | Opcional (dashboard clima)             |
| `WEATHERAPI_KEY`       | WeatherAPI.com      | Opcional (dashboard clima)             |

Generar una encryption key:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

## Arquitectura

```
src/
├── briefing.ts              <- CLI entry point
├── core/
│   ├── orchestrator.ts      <- Logica de negocio compartida CLI/API
│   ├── errors.ts            <- AegisError hierarchy (10 codigos, 8 subclases)
│   ├── history.ts           <- Conversation history in-memory
│   └── history.interface.ts <- IConversationHistory interface
├── db/
│   ├── database.ts          <- SQLite (better-sqlite3, WAL, migrations)
│   ├── encryption.ts        <- AES-256-GCM encrypt/decrypt
│   ├── sqlite-history.ts    <- History persistente con contenido cifrado
│   ├── sqlite-auditor.ts    <- Audit log persistente
│   └── db.module.ts         <- NestJS DI module
├── auditor/
│   ├── auditor.ts           <- Audit logging in-memory
│   └── auditor.interface.ts <- IAuditor interface
├── server/
│   ├── main.ts              <- NestJS bootstrap
│   ├── app.module.ts        <- Module principal
│   └── briefing/            <- POST /api/briefing, /api/briefing/stream
├── adapters/
│   ├── types.ts             <- LLMAdapter interface
│   ├── claude.ts            <- @anthropic-ai/sdk
│   ├── gemini.ts            <- @google/generative-ai
│   ├── gpt.ts               <- openai
│   ├── grok.ts              <- openai + xAI endpoint
│   └── lmstudio.ts          <- @lmstudio/sdk (local, load/unload on-demand)
├── validator/
│   └── validator.ts         <- Response validation (credentials, prompt leak, exfiltration)
├── sanitizer/
│   └── sanitizer.ts         <- Defensa contra prompt injection
├── router/
│   └── router.ts            <- Segmentacion dinamica por trust tier
├── integrations/
│   ├── slack.ts             <- Lectura de menciones y DMs
│   └── weather.ts           <- Clima multi-fuente con sanitización
├── server/
│   ├── briefing/            <- POST /api/briefing, /api/briefing/stream
│   └── dashboard/           <- GET /api/dashboard/weather
└── prompts/
    └── orchestrator.ts      <- System prompt de AEGIS

web/                         <- Frontend (Vite + React + Ant Design)
└── src/
    ├── App.tsx              <- Layout con sidebar (Chat, Tareas, Dashboard)
    ├── components/          <- ChatPanel, TaskPanel, WeatherPanel, etc.
    ├── hooks/useStream.ts   <- SSE streaming via POST
    └── services/api.ts      <- Wrapper de fetch
```

El flujo de un request es: **Router** (permiso) -> **Sanitizer** (defensa) -> **Adapter** (LLM) -> **Validator** (output) -> **Auditor** (log).

## Tests

```bash
npm test    # 204 tests across 14 test files
```

Los tests de seguridad se escribieron **antes** que la implementacion (security by design).

## Estado del proyecto

Ver [ESTADO.md](./ESTADO.md) para tracking detallado del progreso, changelog y proximos pasos.

## Filosofia

1. **Seguridad primero, features despues** — Si no es seguro, no se implementa
2. **Minima superficie de ataque** — Cada LLM recibe solo lo que necesita
3. **Datos inmutables** — El agente SUGIERE, nunca ejecuta sin confirmacion
4. **Modular y desacoplable** — Cada pieza funciona sola
5. **No over-engineer** — CLI antes que app, local antes que cloud
