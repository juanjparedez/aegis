import type { LLMAdapter } from "../adapters/types.js";
import { ClaudeAdapter } from "../adapters/claude.js";
import { GeminiAdapter } from "../adapters/gemini.js";
import { GPTAdapter } from "../adapters/gpt.js";
import { GrokAdapter } from "../adapters/grok.js";
import { LMStudioAdapter } from "../adapters/lmstudio.js";
import { sanitize, ThreatLevel } from "../sanitizer/sanitizer.js";
import { Router, TrustTier, DataSensitivity } from "../router/router.js";
import { ORCHESTRATOR_SYSTEM_PROMPT } from "../prompts/orchestrator.js";
import {
  type AegisError,
  UnknownLLMError,
  UnauthorizedSensitivityError,
  MissingApiKeyError,
  InputBlockedError,
} from "./errors.js";

export { DataSensitivity } from "../router/router.js";

export interface BriefingRequest {
  llm: string;
  message: string;
  sensitivity: DataSensitivity;
  slack: boolean;
  slackChannels: string[];
  images?: { mediaType: string; data: string }[];
}

export interface PrepareSuccess {
  adapterName: string;
  createAdapter: () => LLMAdapter;
  sanitizedContent: string;
  systemPrompt: string;
  warnings: string[];
  allowedLLMs: string[];
}

export interface PrepareError {
  error: AegisError;
  allowedLLMs?: string[];
}

export type PrepareResult = PrepareSuccess | PrepareError;

const ADAPTERS: Record<string, () => LLMAdapter> = {
  gemini: () => new GeminiAdapter(),
  claude: () => new ClaudeAdapter(),
  gpt: () => new GPTAdapter(),
  grok: () => new GrokAdapter(),
  lmstudio: () => new LMStudioAdapter(process.env.LMSTUDIO_MODEL),
};

const ENV_KEYS: Record<string, { env: string; hint: string }> = {
  gemini: { env: "GEMINI_API_KEY", hint: "export GEMINI_API_KEY=..." },
  claude: { env: "ANTHROPIC_API_KEY", hint: "export ANTHROPIC_API_KEY=sk-ant-..." },
  gpt: { env: "OPENAI_API_KEY", hint: "export OPENAI_API_KEY=sk-..." },
  grok: { env: "XAI_API_KEY", hint: "export XAI_API_KEY=..." },
};

function createRouter(): Router {
  const router = new Router();
  router.registerLLM("gemini", TrustTier.MEDIUM);
  router.registerLLM("claude", TrustTier.HIGH);
  router.registerLLM("gpt", TrustTier.LOW);
  router.registerLLM("grok", TrustTier.LOW);
  router.registerLLM("lmstudio", TrustTier.LOCAL_ONLY);
  return router;
}

export function getAvailableLLMs(): string[] {
  return Object.keys(ADAPTERS);
}

export function getLLMsWithTiers(): { name: string; tier: string }[] {
  const tierMap: Record<string, string> = {
    gemini: "MEDIUM",
    claude: "HIGH",
    gpt: "LOW",
    grok: "LOW",
    lmstudio: "LOCAL_ONLY",
  };
  return Object.keys(ADAPTERS).map((name) => ({ name, tier: tierMap[name] }));
}

export function validateAndPrepare(req: BriefingRequest): PrepareResult {
  // 1. Validate LLM exists
  if (!ADAPTERS[req.llm]) {
    return {
      error: new UnknownLLMError(req.llm, Object.keys(ADAPTERS)),
    };
  }

  // 2. Router: check permission
  const router = createRouter();
  if (!router.isAllowed(req.llm, req.sensitivity)) {
    const allowed = router.getAllowedLLMs(req.sensitivity);
    return {
      error: new UnauthorizedSensitivityError(req.llm, req.sensitivity, allowed),
      allowedLLMs: allowed,
    };
  }

  // 3. API key validation
  const keyInfo = ENV_KEYS[req.llm];
  if (keyInfo && !process.env[keyInfo.env]) {
    return {
      error: new MissingApiKeyError(keyInfo.env, keyInfo.hint),
    };
  }

  // 4. Sanitize input
  const result = sanitize(req.message);
  const warnings: string[] = [];

  if (result.threatLevel >= ThreatLevel.HIGH) {
    return {
      error: new InputBlockedError(result.threats.map((t) => t.category)),
    };
  }

  if (result.threatLevel > ThreatLevel.NONE) {
    warnings.push(
      `Amenaza detectada (nivel ${result.threatLevel}): ${result.threats.map((t) => t.category).join(", ")}`,
    );
  }

  return {
    adapterName: req.llm,
    createAdapter: ADAPTERS[req.llm],
    sanitizedContent: result.sanitized,
    systemPrompt: ORCHESTRATOR_SYSTEM_PROMPT,
    warnings,
    allowedLLMs: router.getAllowedLLMs(req.sensitivity),
  };
}
