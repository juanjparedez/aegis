# AEGIS — Quick Start: Usable en 10 minutos

## Paso 1: Crear el Proyecto en Claude (ahora mismo)

1. Andá a claude.ai → Projects → Create Project
2. Nombre: **AEGIS - Control de Gestión**
3. En "Project Instructions", pegá el system prompt del archivo `AEGIS-system-prompt.md`
   (todo lo que está entre los ``` del bloque principal)
4. Listo. Ya tenés un agente funcional.

## Paso 2: Primer uso

Abrí el proyecto y escribí:

```
Buenos días
```

AEGIS te va a dar tu briefing matutino con las 3 cosas más importantes del día.

## Paso 3: Comandos que ya funcionan

| Escribís                       | AEGIS hace                                            |
| ------------------------------ | ----------------------------------------------------- |
| `buenos días` / `briefing`     | Briefing matutino: prioridades + pendientes + hábitos |
| `revisión` / `weekly`          | Revisión semanal completa                             |
| `no sé por dónde empezar`      | Modo crisis: te ayuda a encontrar la UNA cosa         |
| `quiero agregar [proyecto]`    | Te pregunta qué sacás de la lista primero             |
| `actualización: [lo que pasó]` | Registra progreso y ajusta prioridades                |
| `project update: [novedad]`    | Updates secondary project status                      |
| `hábitos`                      | Checklist de hábitos del día                          |

## Paso 4: Evolución (semana 2+)

### Opción A: Claude Code + MCP (sin backend propio)

```bash
# Instalar Claude Desktop (si no lo tenés)
# Configurar MCP server de Slack:
# ~/.config/claude/claude_desktop_config.json

{
  "mcpServers": {
    "slack": {
      "command": "npx",
      "args": ["-y", "@anthropic-ai/mcp-server-slack"],
      "env": {
        "SLACK_BOT_TOKEN": "xoxb-tu-token"
      }
    }
  }
}
```

Con esto, cuando le preguntes a AEGIS "qué tengo pendiente en Slack",
va a poder leer tus mensajes reales.

### Opción B: Backend propio (mes 1+)

```bash
# Scaffold del proyecto
mkdir aegis && cd aegis
npx @nestjs/cli new aegis-core
cd aegis-core

# Dependencias base
npm install @anthropic-ai/sdk @google/generative-ai openai
npm install better-sqlite3 @types/better-sqlite3
npm install bullmq ioredis
npm install helmet express-rate-limit
npm install --save-dev jest @types/jest

# Estructura sugerida
mkdir -p src/{adapters,sanitizer,router,auditor,integrations,prompts}
```

## Paso 5: Lo que NO hacer

- ❌ No construir el backend antes de usar el Proyecto de Claude por 2 semanas
- ❌ No agregar integraciones antes de que el flujo manual funcione
- ❌ No conectar email antes que Slack (Slack tiene menos superficie de ataque)
- ❌ No deployar a cloud antes de que funcione local
- ❌ No hacer la app mobile antes de que el CLI funcione

## Recordatorio

El objetivo no es tener un sistema perfecto.
El objetivo es que mañana a la mañana, cuando abras Claude,
tengas claridad sobre qué hacer primero.

Todo lo demás es iteración.
