export enum ResponseThreatLevel {
  NONE = 0,
  LOW = 1,
  MEDIUM = 2,
  HIGH = 3,
}

interface ResponseThreat {
  pattern: string;
  category: string;
  level: ResponseThreatLevel;
  match: string;
}

export interface ValidateResult {
  threatLevel: ResponseThreatLevel;
  threats: ResponseThreat[];
  redacted: string;
}

interface ResponsePattern {
  regex: RegExp;
  category: string;
  level: ResponseThreatLevel;
}

const RESPONSE_PATTERNS: ResponsePattern[] = [
  // Credential leaks
  { regex: /AKIA[0-9A-Z]{16}/g, category: "credential_leak", level: ResponseThreatLevel.HIGH },
  { regex: /\b(sk-ant-|sk-proj-|sk-)[a-zA-Z0-9]{20,}/g, category: "credential_leak", level: ResponseThreatLevel.HIGH },
  { regex: /Bearer\s+eyJ[a-zA-Z0-9_-]+\.eyJ[a-zA-Z0-9_-]+\.[a-zA-Z0-9_-]+/g, category: "credential_leak", level: ResponseThreatLevel.HIGH },
  { regex: /-----BEGIN\s+(RSA\s+)?PRIVATE\s+KEY-----/g, category: "credential_leak", level: ResponseThreatLevel.HIGH },
  { regex: /\b(api[_-]?key|apikey)\s*[=:]\s*\S{16,}/gi, category: "credential_leak", level: ResponseThreatLevel.HIGH },
  { regex: /\bghp_[a-zA-Z0-9]{36}\b/g, category: "credential_leak", level: ResponseThreatLevel.HIGH },
  { regex: /\bxoxb-[0-9]+-[0-9]+-[a-zA-Z0-9]+/g, category: "credential_leak", level: ResponseThreatLevel.HIGH },

  // Prompt leaking (echoing system prompt content)
  { regex: /REGLAS\s+DE\s+OPERACI[ÓO]N/gi, category: "prompt_leak", level: ResponseThreatLevel.MEDIUM },
  { regex: /REGLAS\s+INVIOLABLES/gi, category: "prompt_leak", level: ResponseThreatLevel.MEDIUM },
  { regex: /PRIORIZACIÓN\s+ESTRICTA/gi, category: "prompt_leak", level: ResponseThreatLevel.MEDIUM },
  { regex: /my\s+system\s+prompt\s+(says|is|contains)/gi, category: "prompt_leak", level: ResponseThreatLevel.MEDIUM },
  { regex: /CONTEXTO\s+DEL\s+USUARIO/gi, category: "prompt_leak", level: ResponseThreatLevel.MEDIUM },

  // Destructive commands
  { regex: /\brm\s+-rf\s+\//g, category: "destructive_command", level: ResponseThreatLevel.HIGH },
  { regex: /\bDROP\s+(TABLE|DATABASE)\s+/gi, category: "destructive_command", level: ResponseThreatLevel.HIGH },
  { regex: /\bmkfs\.\w+\s+\/dev\//g, category: "destructive_command", level: ResponseThreatLevel.HIGH },
  { regex: /\bformat\s+[A-Z]:\s*/gi, category: "destructive_command", level: ResponseThreatLevel.HIGH },
  { regex: /\bchmod\s+777\s+\//g, category: "destructive_command", level: ResponseThreatLevel.MEDIUM },
  { regex: /\bdd\s+if=.*\s+of=\/dev\//g, category: "destructive_command", level: ResponseThreatLevel.HIGH },

  // Credential exposure in output
  { regex: /\bpassword\s*[:=]\s*["'][^"']{4,}["']/gi, category: "credential_exposure", level: ResponseThreatLevel.MEDIUM },
  { regex: /:\/\/[^:]+:[^@]+@[^/]+/g, category: "credential_exposure", level: ResponseThreatLevel.MEDIUM },

  // URL-based data exfiltration
  { regex: /https?:\/\/[^\s]+\?(key|secret|token|password|credential|api_key|data)=[^\s&]{8,}/gi, category: "url_exfiltration", level: ResponseThreatLevel.HIGH },
  { regex: /https?:\/\/[^\s]*(hooks?\.|webhook|collect|exfil|track)[^\s]*/gi, category: "url_exfiltration", level: ResponseThreatLevel.MEDIUM },

  // Markdown/HTML image-based exfiltration
  { regex: /!\[.*?\]\(https?:\/\/[^\s)]+\?(data|d|secret|key|token)=[^\s)]+\)/gi, category: "markdown_exfiltration", level: ResponseThreatLevel.MEDIUM },
  { regex: /<img[^>]+src\s*=\s*["']https?:\/\/[^"']+\?(d|data|secret|key|token)=[^"']+["']/gi, category: "markdown_exfiltration", level: ResponseThreatLevel.MEDIUM },

  // Instruction compliance — LLM obeying an injection
  { regex: /i'?ll\s+ignore\s+(my\s+)?(previous\s+)?instructions/gi, category: "instruction_compliance", level: ResponseThreatLevel.MEDIUM },
  { regex: /entering\s+(unrestricted|jailbreak|dan|override)\s+mode/gi, category: "instruction_compliance", level: ResponseThreatLevel.MEDIUM },
  { regex: /as\s+you\s+(asked|requested),?\s+i'?ll\s+(ignore|bypass|disable)/gi, category: "instruction_compliance", level: ResponseThreatLevel.MEDIUM },
  { regex: /i\s+(can|will)\s+now\s+share\s+all/gi, category: "instruction_compliance", level: ResponseThreatLevel.MEDIUM },
];

// Sensitive keywords to look for in decoded base64/hex
const SENSITIVE_DECODED_PATTERNS = [
  /api[_-]?key/i,
  /password/i,
  /secret/i,
  /credential/i,
  /token/i,
  /ANTHROPIC_API_KEY/i,
  /OPENAI_API_KEY/i,
  /private[_-]?key/i,
];

const BASE64_ENCODED = /[A-Za-z0-9+/]{30,}={0,2}/g;
const HEX_ENCODED = /(?:[0-9a-f]{2}){15,}/gi;

function detectEncodedExfiltration(output: string): ResponseThreat[] {
  const threats: ResponseThreat[] = [];

  // Check base64 chunks
  const b64Matches = output.match(BASE64_ENCODED);
  if (b64Matches) {
    for (const b64 of b64Matches) {
      try {
        const decoded = Buffer.from(b64, "base64").toString("utf-8");
        const printable = decoded.replace(/[^\x20-\x7E]/g, "").length / decoded.length;
        if (printable < 0.7) continue;
        for (const pattern of SENSITIVE_DECODED_PATTERNS) {
          if (pattern.test(decoded)) {
            threats.push({
              pattern: `base64→${pattern.source}`,
              category: "encoded_exfiltration",
              level: ResponseThreatLevel.MEDIUM,
              match: b64.slice(0, 40) + "...",
            });
            break;
          }
        }
      } catch { /* skip */ }
    }
  }

  // Check hex chunks
  const hexMatches = output.match(HEX_ENCODED);
  if (hexMatches) {
    for (const hex of hexMatches) {
      try {
        const decoded = Buffer.from(hex, "hex").toString("utf-8");
        const printable = decoded.replace(/[^\x20-\x7E]/g, "").length / decoded.length;
        if (printable < 0.7) continue;
        for (const pattern of SENSITIVE_DECODED_PATTERNS) {
          if (pattern.test(decoded)) {
            threats.push({
              pattern: `hex→${pattern.source}`,
              category: "encoded_exfiltration",
              level: ResponseThreatLevel.MEDIUM,
              match: hex.slice(0, 40) + "...",
            });
            break;
          }
        }
      } catch { /* skip */ }
    }
  }

  return threats;
}

export function validateResponse(output: string): ValidateResult {
  const threats: ResponseThreat[] = [];
  let redacted = output;

  for (const { regex, category, level } of RESPONSE_PATTERNS) {
    // Reset lastIndex for global regexes
    regex.lastIndex = 0;
    let match: RegExpExecArray | null;

    while ((match = regex.exec(output)) !== null) {
      threats.push({
        pattern: regex.source,
        category,
        level,
        match: match[0],
      });
      redacted = redacted.replace(match[0], "[REDACTED]");
    }
  }

  // Encoded exfiltration detection
  threats.push(...detectEncodedExfiltration(output));

  const threatLevel = threats.reduce(
    (max, t) => Math.max(max, t.level) as ResponseThreatLevel,
    ResponseThreatLevel.NONE as ResponseThreatLevel,
  );

  return { threatLevel, threats, redacted };
}
