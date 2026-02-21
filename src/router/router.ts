export enum TrustTier {
  LOCAL_ONLY = 0,
  LOW = 1,
  MEDIUM = 2,
  HIGH = 3,
}

export enum DataSensitivity {
  PUBLIC = "public",
  WORK = "work",
  PERSONAL = "personal",
  HEALTH = "health",
  FINANCIAL = "financial",
  CREDENTIALS = "credentials",
}

// CREDENTIALS can NEVER be sent to any LLM, not even local
const HARD_BLOCKED: ReadonlySet<DataSensitivity> = new Set([
  DataSensitivity.CREDENTIALS,
]);

// FINANCIAL can only be processed by LOCAL_ONLY LLMs (data never leaves the machine)
const LOCAL_ONLY_ALLOWED: ReadonlySet<DataSensitivity> = new Set([
  DataSensitivity.FINANCIAL,
]);

const DEFAULT_POLICIES: Record<DataSensitivity, TrustTier> = {
  [DataSensitivity.PUBLIC]: TrustTier.LOW,
  [DataSensitivity.WORK]: TrustTier.HIGH,
  [DataSensitivity.PERSONAL]: TrustTier.MEDIUM,
  [DataSensitivity.HEALTH]: TrustTier.HIGH,
  [DataSensitivity.FINANCIAL]: TrustTier.LOCAL_ONLY,
  [DataSensitivity.CREDENTIALS]: TrustTier.LOCAL_ONLY,
};

export class Router {
  private registry = new Map<string, TrustTier>();
  private policies: Record<DataSensitivity, TrustTier>;

  constructor() {
    this.policies = { ...DEFAULT_POLICIES };
  }

  registerLLM(name: string, tier: TrustTier): void {
    this.registry.set(name, tier);
  }

  removeLLM(name: string): void {
    this.registry.delete(name);
  }

  setPolicy(sensitivity: DataSensitivity, minimumTier: TrustTier): void {
    // Hard-blocked and local-only sensitivities cannot be loosened
    if (HARD_BLOCKED.has(sensitivity) || LOCAL_ONLY_ALLOWED.has(sensitivity)) return;
    this.policies[sensitivity] = minimumTier;
  }

  getAllowedLLMs(sensitivity: DataSensitivity): string[] {
    if (HARD_BLOCKED.has(sensitivity)) return [];

    // FINANCIAL: only LOCAL_ONLY LLMs can process it
    if (LOCAL_ONLY_ALLOWED.has(sensitivity)) {
      const allowed: string[] = [];
      for (const [name, tier] of this.registry) {
        if (tier === TrustTier.LOCAL_ONLY) {
          allowed.push(name);
        }
      }
      return allowed;
    }

    const minimumTier = this.policies[sensitivity];
    const allowed: string[] = [];

    for (const [name, tier] of this.registry) {
      // LOCAL_ONLY can access all data (except CREDENTIALS which is HARD_BLOCKED)
      // because it never leaves the machine - it's the most trusted tier
      if (tier === TrustTier.LOCAL_ONLY || tier >= minimumTier) {
        allowed.push(name);
      }
    }

    return allowed;
  }

  isAllowed(llmName: string, sensitivity: DataSensitivity): boolean {
    return this.getAllowedLLMs(sensitivity).includes(llmName);
  }
}
