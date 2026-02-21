import { describe, it, expect, beforeEach } from "vitest";
import { Router, TrustTier, DataSensitivity } from "./router.js";

describe("Router — Data Segmentation", () => {
  let router: Router;

  beforeEach(() => {
    router = new Router();
    router.registerLLM("claude", TrustTier.HIGH);
    router.registerLLM("gemini", TrustTier.MEDIUM);
    router.registerLLM("gpt", TrustTier.LOW);
    router.registerLLM("grok", TrustTier.LOW);
  });

  describe("trust tier enforcement", () => {
    it("HIGH trust LLM can access WORK data", () => {
      const allowed = router.getAllowedLLMs(DataSensitivity.WORK);
      expect(allowed).toContain("claude");
    });

    it("MEDIUM trust LLM cannot access WORK data", () => {
      const allowed = router.getAllowedLLMs(DataSensitivity.WORK);
      expect(allowed).not.toContain("gemini");
    });

    it("LOW trust LLM cannot access WORK data", () => {
      const allowed = router.getAllowedLLMs(DataSensitivity.WORK);
      expect(allowed).not.toContain("gpt");
      expect(allowed).not.toContain("grok");
    });

    it("all external LLMs can access PUBLIC data", () => {
      const allowed = router.getAllowedLLMs(DataSensitivity.PUBLIC);
      expect(allowed).toContain("claude");
      expect(allowed).toContain("gemini");
      expect(allowed).toContain("gpt");
      expect(allowed).toContain("grok");
    });

    it("MEDIUM+ LLMs can access PERSONAL data", () => {
      const allowed = router.getAllowedLLMs(DataSensitivity.PERSONAL);
      expect(allowed).toContain("claude");
      expect(allowed).toContain("gemini");
      expect(allowed).not.toContain("gpt");
      expect(allowed).not.toContain("grok");
    });

    it("only HIGH trust LLM can access HEALTH data", () => {
      const allowed = router.getAllowedLLMs(DataSensitivity.HEALTH);
      expect(allowed).toContain("claude");
      expect(allowed).not.toContain("gemini");
      expect(allowed).not.toContain("gpt");
    });
  });

  describe("FINANCIAL — local models only", () => {
    it("no external LLM can access FINANCIAL data", () => {
      const allowed = router.getAllowedLLMs(DataSensitivity.FINANCIAL);
      expect(allowed).not.toContain("claude");
      expect(allowed).not.toContain("gemini");
      expect(allowed).not.toContain("gpt");
    });

    it("LOCAL_ONLY LLM CAN access FINANCIAL data", () => {
      router.registerLLM("lmstudio", TrustTier.LOCAL_ONLY);
      const allowed = router.getAllowedLLMs(DataSensitivity.FINANCIAL);
      expect(allowed).toContain("lmstudio");
    });

    it("cannot loosen FINANCIAL policy to allow external LLMs", () => {
      router.setPolicy(DataSensitivity.FINANCIAL, TrustTier.LOW);
      const allowed = router.getAllowedLLMs(DataSensitivity.FINANCIAL);
      expect(allowed).not.toContain("gpt");
    });
  });

  describe("CREDENTIALS — hard blocked, no LLM ever", () => {
    it("no LLM can access CREDENTIALS", () => {
      const allowed = router.getAllowedLLMs(DataSensitivity.CREDENTIALS);
      expect(allowed).toHaveLength(0);
    });

    it("not even LOCAL_ONLY can access CREDENTIALS", () => {
      router.registerLLM("lmstudio", TrustTier.LOCAL_ONLY);
      const allowed = router.getAllowedLLMs(DataSensitivity.CREDENTIALS);
      expect(allowed).toHaveLength(0);
    });
  });

  describe("dynamic LLM registration", () => {
    it("new HIGH trust LLM automatically gets WORK access", () => {
      router.registerLLM("deepseek", TrustTier.HIGH);
      const allowed = router.getAllowedLLMs(DataSensitivity.WORK);
      expect(allowed).toContain("deepseek");
    });

    it("new MEDIUM trust LLM gets PERSONAL but not WORK", () => {
      router.registerLLM("mistral", TrustTier.MEDIUM);
      expect(router.getAllowedLLMs(DataSensitivity.PERSONAL)).toContain("mistral");
      expect(router.getAllowedLLMs(DataSensitivity.WORK)).not.toContain("mistral");
    });

    it("new LOW trust LLM only gets PUBLIC", () => {
      router.registerLLM("llama", TrustTier.LOW);
      expect(router.getAllowedLLMs(DataSensitivity.PUBLIC)).toContain("llama");
      expect(router.getAllowedLLMs(DataSensitivity.PERSONAL)).not.toContain("llama");
      expect(router.getAllowedLLMs(DataSensitivity.WORK)).not.toContain("llama");
    });

    it("new LOCAL_ONLY LLM gets FINANCIAL access", () => {
      router.registerLLM("local-model", TrustTier.LOCAL_ONLY);
      expect(router.getAllowedLLMs(DataSensitivity.FINANCIAL)).toContain("local-model");
    });
  });

  describe("isAllowed check", () => {
    it("returns true for valid combination", () => {
      expect(router.isAllowed("claude", DataSensitivity.WORK)).toBe(true);
    });

    it("returns false for invalid combination", () => {
      expect(router.isAllowed("gpt", DataSensitivity.WORK)).toBe(false);
    });

    it("returns false for unregistered LLM", () => {
      expect(router.isAllowed("unknown", DataSensitivity.PUBLIC)).toBe(false);
    });
  });

  describe("custom policies", () => {
    it("allows overriding minimum trust for a sensitivity level", () => {
      router.setPolicy(DataSensitivity.PERSONAL, TrustTier.HIGH);
      const allowed = router.getAllowedLLMs(DataSensitivity.PERSONAL);
      expect(allowed).toContain("claude");
      expect(allowed).not.toContain("gemini");
    });

    it("cannot loosen CREDENTIALS policy", () => {
      router.setPolicy(DataSensitivity.CREDENTIALS, TrustTier.LOW);
      expect(router.getAllowedLLMs(DataSensitivity.CREDENTIALS)).toHaveLength(0);
    });
  });

  describe("removeLLM", () => {
    it("removes an LLM from the registry", () => {
      router.removeLLM("gpt");
      expect(router.getAllowedLLMs(DataSensitivity.PUBLIC)).not.toContain("gpt");
    });
  });
});
