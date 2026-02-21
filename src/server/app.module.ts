import { Module } from "@nestjs/common";
import { HealthController } from "./health/health.controller.js";
import { LLMController } from "./llm/llm.controller.js";
import { BriefingController } from "./briefing/briefing.controller.js";
import { BriefingService } from "./briefing/briefing.service.js";
import { TaskController } from "./tasks/task.controller.js";
import { TaskService } from "./tasks/task.service.js";
import { ProjectController } from "./projects/project.controller.js";
import { ProjectService } from "./projects/project.service.js";
import { ProjectAnalyzerService } from "./projects/project-analyzer.service.js";
import { EpicController } from "./epics/epic.controller.js";
import { EpicService } from "./epics/epic.service.js";
import { GitController } from "./git/git.controller.js";
import { GitService } from "./git/git.service.js";
import { FileSystemController } from "./filesystem/filesystem.controller.js";
import { FileSystemService } from "./filesystem/filesystem.service.js";
import { BrowseService } from "./filesystem/browse.service.js";
import { AiCategorizeService } from "./projects/ai-categorize.service.js";
import { WorkspaceController } from "./workspaces/workspace.controller.js";
import { WorkspaceService } from "./workspaces/workspace.service.js";
import { DbModule } from "../db/db.module.js";
import { DashboardModule } from "./dashboard/dashboard.module.js";
import { TerminalModule } from "./terminal/terminal.module.js";
import { ConnectorModule } from "./connectors/connector.module.js";
import { AgentModule } from "./agents/agent.module.js";

@Module({
  imports: [DbModule, DashboardModule, TerminalModule, ConnectorModule, AgentModule],
  controllers: [HealthController, LLMController, BriefingController, TaskController, ProjectController, EpicController, GitController, FileSystemController, WorkspaceController],
  providers: [BriefingService, TaskService, ProjectService, ProjectAnalyzerService, AiCategorizeService, EpicService, GitService, FileSystemService, BrowseService, WorkspaceService],
})
export class AppModule { }
