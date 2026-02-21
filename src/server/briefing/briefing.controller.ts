import { Controller, Post, Body, Res, HttpException, Inject } from "@nestjs/common";
import type { Response } from "express";
import { BriefingService } from "./briefing.service.js";
import type { BriefingDto } from "./briefing.dto.js";
import { DataSensitivity } from "../../router/router.js";

@Controller("api/briefing")
export class BriefingController {
  constructor(@Inject(BriefingService) private readonly briefingService: BriefingService) { }

  @Post()
  async briefing(@Body() body: BriefingDto) {
    const dto = this.parseBody(body);
    const result = this.briefingService.validate(dto);

    if ("error" in result) {
      throw new HttpException(
        {
          error: result.error.message,
          code: result.error.code,
          details: result.error.details,
          allowedLLMs: result.allowedLLMs,
        },
        result.error.statusCode,
      );
    }

    const response = await this.briefingService.complete(dto);
    return response;
  }

  @Post("stream")
  async stream(@Body() body: BriefingDto, @Res() res: Response) {
    const dto = this.parseBody(body);
    const result = this.briefingService.validate(dto);

    if ("error" in result) {
      res.status(result.error.statusCode).json({
        error: result.error.message,
        code: result.error.code,
        details: result.error.details,
        allowedLLMs: result.allowedLLMs,
      });
      return;
    }

    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");
    res.flushHeaders();

    try {
      // Send warnings first
      if (result.warnings && result.warnings.length > 0) {
        res.write(`event: warning\ndata: ${JSON.stringify({ warnings: result.warnings })}\n\n`);
      }

      // Stream tokens
      for await (const chunk of this.briefingService.streamTokens(dto)) {
        if (chunk.sessionId) {
          res.write(`event: session\ndata: ${JSON.stringify({ sessionId: chunk.sessionId })}\n\n`);
        }
        if (chunk.token) {
          res.write(`data: ${JSON.stringify({ token: chunk.token })}\n\n`);
        }
      }

      res.write(`event: done\ndata: {}\n\n`);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unknown error";
      res.write(`event: error\ndata: ${JSON.stringify({ error: message })}\n\n`);
    }

    res.end();
  }

  private parseBody(body: Partial<BriefingDto>): BriefingDto {
    return {
      llm: body.llm ?? "claude",
      message: body.message ?? "buenos días",
      sensitivity: body.sensitivity ?? DataSensitivity.WORK,
      sessionId: body.sessionId,
      model: body.model,
      images: body.images,
      projectId: body.projectId,
      projectIds: body.projectIds,
    };
  }
}
