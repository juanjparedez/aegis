import { Controller, Get, Post, Body } from "@nestjs/common";
import { getLLMsWithTiers } from "../../core/orchestrator.js";
import { LMStudioAdapter } from "../../adapters/lmstudio.js";
import { GeminiAdapter } from "../../adapters/gemini.js";

@Controller("api/llms")
export class LLMController {
  @Get()
  list() {
    return getLLMsWithTiers();
  }

  @Get("lmstudio/models")
  async listLMStudioModels() {
    try {
      const adapter = new LMStudioAdapter();
      const models = await adapter.listModels();
      return { models };
    } catch (err) {
      return {
        error: err instanceof Error ? err.message : String(err),
        models: [],
      };
    }
  }

  @Get("lmstudio/models/available")
  async listLMStudioAvailableModels() {
    try {
      const adapter = new LMStudioAdapter();
      const models = await adapter.listDownloadedModels();
      return { models };
    } catch (err) {
      return {
        error: err instanceof Error ? err.message : String(err),
        models: [],
      };
    }
  }

  @Post("lmstudio/models/load")
  async loadLMStudioModel(@Body() body: { modelKey: string; ttl?: number }) {
    try {
      const adapter = new LMStudioAdapter();
      const result = await adapter.loadModel(body.modelKey, body.ttl);
      return result;
    } catch (err) {
      return {
        error: err instanceof Error ? err.message : String(err),
      };
    }
  }

  @Post("lmstudio/models/unload")
  async unloadLMStudioModel(@Body() body: { identifier: string }) {
    try {
      const adapter = new LMStudioAdapter();
      await adapter.unloadModel(body.identifier);
      return { success: true };
    } catch (err) {
      return {
        error: err instanceof Error ? err.message : String(err),
      };
    }
  }

  @Get("gemini/models")
  async listGeminiModels() {
    try {
      const adapter = new GeminiAdapter();
      const models = await adapter.listModels();
      return { models };
    } catch (err) {
      return {
        error: err instanceof Error ? err.message : String(err),
        models: [],
      };
    }
  }
}
