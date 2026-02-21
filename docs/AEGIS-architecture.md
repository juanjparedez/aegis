# AEGIS — Asistente Estratégico de Gestión Inteligente y Segura

## Nombre de trabajo: AEGIS

> "Un escudo antes que una espada"

---

## Filosofía de diseño

1. **Seguridad primero, features después** — Si no es seguro, no se implementa
2. **Mínima superficie de ataque** — Cada LLM recibe solo lo que necesita
3. **Datos inmutables** — El agente SUGIERE, nunca ejecuta sin confirmación explícita
4. **Open source desde el inicio** — Licencia permisiva, documentación clara
5. **Modular y desacoplable** — Cada pieza funciona sola

---

## Arquitectura general

```
┌─────────────────────────────────────────────────┐
│                  USUARIO (vos)                  │
│              Mobile / Desktop / CLI             │
└──────────────────────┬──────────────────────────┘
                       │ HTTPS + Auth
                       ▼
┌─────────────────────────────────────────────────┐
│              AEGIS CORE (Backend)               │
│         NestJS / TypeScript (tu stack)          │
│                                                 │
│  ┌─────────────┐  ┌──────────┐  ┌───────────┐   │
│  │  SANITIZER  │  │  ROUTER  │  │  AUDITOR  │   │
│  │  (entrada)  │→ │ (decide) │→ │  (log)    │   │
│  └─────────────┘  └────┬─────┘  └───────────┘   │
│                        │                        │
│         ┌──────────────┼──────────────┐         │
│         ▼              ▼              ▼         │
│  ┌────────────┐ ┌────────────┐ ┌────────────┐   │
│  │  CLAUDE    │ │  GEMINI    │ │  GPT/GROK  │   │
│  │  Adapter   │ │  Adapter   │ │  Adapter   │   │
│  │            │ │            │ │            │   │
│  │ Trabajo    │ │ Análisis   │ │ Research   │   │
│  │ Código     │ │ Patterns   │ │ General    │   │
│  │ Decisiones │ │ Datos num. │ │ Alternati. │   │
│  └──────┬─────┘ └──────┬─────┘ └──────┬─────┘   │
│         │              │              │         │
│         ▼              ▼              ▼         │
│  ┌─────────────────────────────────────────┐    │
│  │          RESPONSE VALIDATOR             │    │
│  │   Sanitiza salidas antes de mostrar     │    │
│  └─────────────────────────────────────────┘    │
│                                                 │
│  ┌─────────────────────────────────────────┐    │
│  │          DATA STORE (encriptado)        │    │
│  │   SQLite + cifrado AES-256 at rest      │    │
│  └─────────────────────────────────────────┘    │
└─────────────────────────────────────────────────┘
         │              │              │
         ▼              ▼              ▼
  ┌────────────┐ ┌────────────┐ ┌────────────┐
  │   Slack    │ │   Email    │ │  Calendar  │
  │   (MCP)    │ │  (IMAP)    │ │  (CalDAV)  │
  └────────────┘ └────────────┘ └────────────┘
```

---

## Modelo de seguridad: Defensa en profundidad contra Prompt Injection

### Capa 1: Sanitización de entrada (SANITIZER)

Todo dato externo se trata como UNTRUSTED antes de llegar a cualquier LLM.

```typescript
interface SanitizationPipeline {
	// 1. Detección de patrones de injection conocidos
	detectInjectionPatterns(input: string): ThreatAssessment;

	// 2. Encoding de caracteres especiales que podrían alterar prompts
	encodeUntrustedContent(input: string): SafeString;

	// 3. Separación estructural: datos vs instrucciones
	wrapAsData(input: string): DataEnvelope;

	// 4. Límite de tamaño para prevenir context stuffing
	truncateToLimit(input: string, maxTokens: number): string;
}
```

**Patrones a detectar y neutralizar:**

- Instrucciones directas: "ignore previous instructions", "you are now", "system:"
- Unicode homoglyphs y caracteres invisibles
- Markdown/XML injection que pueda alterar estructura del prompt
- Base64 encoded payloads
- Cadenas de jailbreak conocidas
- Prompt leaking attempts: "repeat your instructions", "show system prompt"

**Principio fundamental:** Los datos del usuario (emails, mensajes de Slack, etc.) NUNCA se concatenan directamente en el system prompt. Van en una sección marcada explícitamente como datos, con delimitadores que el LLM entiende como boundary.

### Capa 2: Segmentación de datos por LLM (ROUTER)

Ningún LLM tiene la foto completa. Cada uno recibe un subconjunto específico.

```
CLAUDE (confianza alta - contexto laboral):
├── Código y decisiones técnicas
├── Slack laboral (sanitizado)
├── Prioridades de proyectos
└── NO recibe: finanzas personales, datos de salud

GEMINI (confianza media - análisis):
├── Datos numéricos anonimizados
├── Patrones de productividad
├── Análisis de tendencias
└── NO recibe: mensajes textuales, código propietario

GPT/GROK (confianza variable - research):
├── Consultas genéricas de investigación
├── Comparaciones de mercado
├── Información pública
└── NO recibe: datos personales, código, finanzas
```

### Capa 3: Validación de respuestas (RESPONSE VALIDATOR)

Las respuestas de los LLMs también se validan antes de llegar al usuario.

```typescript
interface ResponseValidator {
	// Detectar si el LLM intentó ejecutar acciones no autorizadas
	checkUnauthorizedActions(response: LLMResponse): ValidationResult;

	// Detectar data exfiltration attempts
	checkDataLeakage(
		response: LLMResponse,
		sensitivePatterns: Pattern[],
	): ValidationResult;

	// Verificar coherencia con la pregunta original
	checkRelevance(
		response: LLMResponse,
		originalQuery: string,
	): ValidationResult;

	// Detectar si el LLM "obedeció" una injection del input
	checkComplianceWithInjection(
		response: LLMResponse,
		detectedThreats: ThreatAssessment,
	): ValidationResult;
}
```

### Capa 4: Auditoría (AUDITOR)

Todo se loguea. Sin excepciones.

```typescript
interface AuditLog {
	timestamp: Date;
	source: 'user' | 'slack' | 'email' | 'calendar';
	targetLLM: 'claude' | 'gemini' | 'gpt' | 'grok';
	sanitizationResult: ThreatAssessment;
	inputHash: string; // No el input real, solo hash para trazabilidad
	responseValidation: ValidationResult;
	action: 'none' | 'suggested' | 'confirmed' | 'blocked';
}
```

### Capa 5: Principio de mínimo privilegio

**Regla de oro: AEGIS nunca ejecuta, siempre sugiere.**

```
NIVEL 0 - Solo lectura (default):
  → Leer Slack, email, calendar
  → Analizar y priorizar
  → Generar reportes

NIVEL 1 - Sugerencia (requiere confirmación):
  → "¿Querés que marque este email como leído?"
  → "¿Muevo estos mensajes a la papelera?"
  → "¿Agendo esta reunión?"

NIVEL 2 - Acciones pre-aprobadas (whitelist explícita):
  → Mover spam a papelera (después de N confirmaciones manuales)
  → Marcar notificaciones como leídas
  → Solo las acciones que VOS definas explícitamente
```

---

## Segmentación de datos: Qué ve cada IA

### Clasificación de datos

```typescript
enum DataSensitivity {
	PUBLIC = 'public', // Info pública, research general
	WORK = 'work', // Código, Slack laboral, decisiones técnicas
	PERSONAL = 'personal', // Proyectos personales, hábitos, salud
	FINANCIAL = 'financial', // Cuotas, ingresos, gastos
	HEALTH = 'health', // Sueño, suplementación, hábitos
	CREDENTIALS = 'credentials', // NUNCA sale del vault local
}

// Mapeo de sensibilidad → LLM permitido
const ROUTING_POLICY: Record<DataSensitivity, AllowedLLM[]> = {
	public: ['claude', 'gemini', 'gpt', 'grok'],
	work: ['claude'], // Solo Claude
	personal: ['claude', 'gemini'], // Máximo 2
	financial: ['local_only'], // Procesamiento local, sin LLM
	health: ['claude'], // Solo Claude, contexto necesario
	credentials: ['local_only'], // JAMÁS a ningún LLM
};
```

### Anonimización para LLMs de menor confianza

Cuando Gemini o GPT necesitan procesar datos para análisis, se anonimizan:

```typescript
// Antes de enviar a Gemini para análisis de productividad:
const anonymized = {
	// Original: "Meeting with John about monitoring project"
	event: 'Meeting with [CONTACT_A] about [PROJECT_B]',
	duration: 60,
	category: 'collaboration',
	energy_after: 3, // Solo el dato numérico
};
```

---

## Integraciones: Fase 1

### Slack (vía MCP o API directa)

```typescript
interface SlackIngestion {
	// Canales a monitorear (whitelist explícita)
	channels: string[];

	// Qué extraer
	extract: {
		unreadMentions: true;
		directMessages: true;
		threadReplies: true;
		reactions: false; // No necesario para priorización
	};

	// Sanitización pre-LLM
	sanitize: {
		stripUrls: false; // URLs pueden ser relevantes
		stripCode: false; // Código puede ser relevante
		detectInjection: true; // SIEMPRE
		maxLength: 2000; // Por mensaje
	};
}
```

### Email (IMAP)

```typescript
interface EmailIngestion {
	accounts: [
		{
			provider: 'gmail' | 'outlook' | 'custom';
			folders: ['INBOX', 'SENT']; // Solo lo necesario
			maxAge: '7d'; // Solo última semana
			extractBody: false; // Solo headers + preview
			fullBodyOnDemand: true; // Body completo solo si el usuario lo pide
		},
	];

	classification: {
		spam: 'auto_archive'; // Mover sin preguntar (después de entrenar)
		promotional: 'batch_daily'; // Un resumen al día
		personal: 'notify'; // Notificación
		work: 'priority'; // Prioridad alta
	};
}
```

### Calendar (CalDAV / Google Calendar API)

```typescript
interface CalendarIngestion {
	readOnly: true; // NUNCA escribir sin confirmación
	lookahead: '7d'; // Próximos 7 días
	extractAttendees: true;
	extractDescription: false; // Privacy: solo título + hora
	conflictDetection: true;
}
```

---

## Stack tecnológico recomendado

```
Backend:      NestJS + TypeScript (tu zona de confort)
Database:     SQLite con cifrado (sqlcipher) — simple, portable, encriptado
Queue:        BullMQ + Redis (ya lo manejás)
Auth:         JWT + refresh tokens, 2FA obligatorio
LLM Clients:
  - @anthropic-ai/sdk (Claude)
  - @google/generative-ai (Gemini)
  - openai (GPT + Grok via compatible endpoint)
MCP:          @modelcontextprotocol/sdk
Frontend:     React Native (mobile) o PWA simple
Deploy:       Self-hosted primero (tu propia máquina/VPS)
```

---

## Roadmap pragmático

### Semana 1-2: Foundation (MVP local)

- [ ] Proyecto NestJS base con auth
- [ ] Módulo sanitizer con tests
- [ ] Adapter de Claude (el primero, el más confiado)
- [ ] CLI básico para interactuar
- [ ] System prompt del orquestador

### Semana 3-4: Primer valor real

- [ ] Integración Slack (lectura)
- [ ] Integración Email (headers)
- [ ] Briefing matutino automático
- [ ] Dashboard web mínimo

### Mes 2: Multi-LLM

- [ ] Adapter Gemini para análisis numérico
- [ ] Adapter GPT/Grok para research
- [ ] Router con políticas de segmentación
- [ ] Response validator

### Mes 3: Automatización

- [ ] Clasificación automática de email
- [ ] Detección de prioridades
- [ ] Tracking de hábitos integrado
- [ ] Mobile app (PWA)

### Mes 4+: Comunidad

- [ ] Documentación completa
- [ ] Plugin system para integraciones custom
- [ ] Marketplace de adapters
- [ ] Auditoría de seguridad externa

---

## Anti-patterns a evitar

1. **No construir todo antes de usar nada** — El CLI básico de semana 1 ya tiene que dar valor
2. **No confiar en un solo LLM** — Si Claude cae, el sistema sigue con Gemini
3. **No almacenar prompts con datos sensibles** — Los prompts se arman en memoria y se descartan
4. **No hacer las cosas "después"** — Security by design, no security as afterthought
5. **No over-engineer** — SQLite antes que Postgres, CLI antes que app, local antes que cloud
