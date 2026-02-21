import { Controller, Get, Post, Body, Param, Query, HttpException, Inject } from "@nestjs/common";
import { GitService } from "./git.service.js";
import { AegisError } from "../../core/errors.js";
import type { CheckoutDto, CreateBranchDto, CommitDto, StageDto } from "./git.dto.js";

@Controller("api/projects/:projectId/git")
export class GitController {
  constructor(@Inject(GitService) private readonly gitService: GitService) {}

  private handleError(err: unknown): never {
    if (err instanceof AegisError) {
      throw new HttpException({ error: err.message, code: err.code }, err.statusCode);
    }
    throw err;
  }

  @Get("status")
  async getStatus(@Param("projectId") projectId: string) {
    try {
      return await this.gitService.getStatus(projectId);
    } catch (err) {
      this.handleError(err);
    }
  }

  @Get("branches")
  async getBranches(@Param("projectId") projectId: string) {
    try {
      return await this.gitService.getBranches(projectId);
    } catch (err) {
      this.handleError(err);
    }
  }

  @Get("log")
  async getLog(@Param("projectId") projectId: string, @Query("limit") limit?: string) {
    try {
      const parsedLimit = limit ? parseInt(limit, 10) : undefined;
      return await this.gitService.getLog(projectId, parsedLimit);
    } catch (err) {
      this.handleError(err);
    }
  }

  @Get("diff")
  async getDiff(@Param("projectId") projectId: string, @Query("file") file?: string) {
    try {
      return await this.gitService.getDiff(projectId, file);
    } catch (err) {
      this.handleError(err);
    }
  }

  @Post("stage")
  async stage(@Param("projectId") projectId: string, @Body() body: StageDto) {
    if (!body.files || body.files.length === 0) {
      throw new HttpException({ error: "files es requerido" }, 400);
    }
    try {
      await this.gitService.stage(projectId, body.files);
      return { success: true };
    } catch (err) {
      this.handleError(err);
    }
  }

  @Post("unstage")
  async unstage(@Param("projectId") projectId: string, @Body() body: StageDto) {
    if (!body.files || body.files.length === 0) {
      throw new HttpException({ error: "files es requerido" }, 400);
    }
    try {
      await this.gitService.unstage(projectId, body.files);
      return { success: true };
    } catch (err) {
      this.handleError(err);
    }
  }

  @Post("pull")
  async pull(@Param("projectId") projectId: string) {
    try {
      return await this.gitService.pull(projectId);
    } catch (err) {
      this.handleError(err);
    }
  }

  @Post("push")
  async push(@Param("projectId") projectId: string) {
    try {
      return await this.gitService.push(projectId);
    } catch (err) {
      this.handleError(err);
    }
  }

  @Post("checkout")
  async checkout(@Param("projectId") projectId: string, @Body() body: CheckoutDto) {
    if (!body.branch) {
      throw new HttpException({ error: "branch es requerido" }, 400);
    }
    try {
      return await this.gitService.checkout(projectId, body.branch);
    } catch (err) {
      this.handleError(err);
    }
  }

  @Post("branch")
  async createBranch(@Param("projectId") projectId: string, @Body() body: CreateBranchDto) {
    if (!body.name) {
      throw new HttpException({ error: "name es requerido" }, 400);
    }
    try {
      return await this.gitService.createBranch(projectId, body.name, body.from);
    } catch (err) {
      this.handleError(err);
    }
  }

  @Post("commit")
  async commit(@Param("projectId") projectId: string, @Body() body: CommitDto) {
    if (!body.message || !body.files || body.files.length === 0) {
      throw new HttpException({ error: "message y files son requeridos" }, 400);
    }
    try {
      return await this.gitService.commit(projectId, body.message, body.files);
    } catch (err) {
      this.handleError(err);
    }
  }
}
