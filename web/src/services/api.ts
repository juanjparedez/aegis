export interface LLMInfo {
  name: string;
  tier: string;
}

export interface LMStudioModel {
  modelKey: string;
  displayName: string;
  sizeBytes: number;
}

export interface GeminiModel {
  id: string;
  displayName: string;
}

export interface BriefingRequest {
  llm: string;
  message: string;
  sensitivity: string;
  sessionId?: string;
  projectId?: string;
  projectIds?: string[]; // Multiple projects
  model?: string;
  images?: { mediaType: string; data: string }[];
}

export async function fetchLLMs(): Promise<LLMInfo[]> {
  const res = await fetch("/api/llms");
  if (!res.ok) throw new Error("Failed to fetch LLMs");
  return res.json();
}

export async function fetchLMStudioModels(): Promise<LMStudioModel[]> {
  const res = await fetch("/api/llms/lmstudio/models");
  if (!res.ok) {
    console.warn("Failed to fetch LMStudio models");
    return [];
  }
  const data = await res.json();
  return data.models || [];
}

export async function fetchGeminiModels(): Promise<GeminiModel[]> {
  const res = await fetch("/api/llms/gemini/models");
  if (!res.ok) {
    console.warn("Failed to fetch Gemini models");
    return [];
  }
  const data = await res.json();
  return data.models || [];
}

export async function fetchHealth(): Promise<{ status: string }> {
  const res = await fetch("/api/health");
  if (!res.ok) throw new Error("Server unavailable");
  return res.json();
}

export async function sendBriefing(req: BriefingRequest): Promise<{ content: string; warnings: string[] }> {
  const res = await fetch("/api/briefing", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(req),
  });
  if (!res.ok) {
    const body = await res.json();
    throw new Error(body.error || "Request failed");
  }
  return res.json();
}

// Tasks API

import type { WorkspaceTask, Epic, EpicStatus, EpicPriority, EpicProgress, TaskStatus, TaskPriority, GitStatus, GitBranches, GitLogEntry, GitDiff, Workspace, WorkspaceSettings, Connector, ConnectorType, SyncLogEntry, AgentSession, AgentStep, AgentSessionStatus } from "../types";

export type { TaskStatus, TaskPriority };

export interface Task extends WorkspaceTask {}

export interface CreateTaskInput {
  title: string;
  description: string;
  priority?: TaskPriority;
  category?: string;
  dueDate?: string;
  epicId?: string;
  parentId?: string;
  position?: number;
  gitBranch?: string;
  projectIds?: string[];
}

export interface UpdateTaskInput {
  title?: string;
  description?: string;
  status?: TaskStatus;
  priority?: TaskPriority;
  category?: string | null;
  dueDate?: string | null;
  epicId?: string | null;
  parentId?: string | null;
  position?: number;
  gitBranch?: string | null;
  projectIds?: string[];
}

export async function fetchTasks(status?: TaskStatus): Promise<Task[]> {
  const params = status ? `?status=${status}` : "";
  const res = await fetch(`/api/tasks${params}`);
  if (!res.ok) throw new Error("Failed to fetch tasks");
  return res.json();
}

export async function createTask(input: CreateTaskInput): Promise<Task> {
  const res = await fetch("/api/tasks", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (!res.ok) {
    const body = await res.json();
    throw new Error(body.error || "Failed to create task");
  }
  return res.json();
}

export async function updateTask(id: string, input: UpdateTaskInput): Promise<Task> {
  const res = await fetch(`/api/tasks/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (!res.ok) {
    const body = await res.json();
    throw new Error(body.error || "Failed to update task");
  }
  return res.json();
}

export async function deleteTask(id: string): Promise<void> {
  const res = await fetch(`/api/tasks/${id}`, { method: "DELETE" });
  if (!res.ok) {
    const body = await res.json();
    throw new Error(body.error || "Failed to delete task");
  }
}

export async function reorderTask(id: string, status: TaskStatus, position: number): Promise<Task> {
  const res = await fetch(`/api/tasks/${id}/reorder`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ status, position }),
  });
  if (!res.ok) throw new Error("Failed to reorder task");
  return res.json();
}

export async function linkTaskProjects(id: string, projectIds: string[]): Promise<Task> {
  const res = await fetch(`/api/tasks/${id}/projects`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ projectIds }),
  });
  if (!res.ok) throw new Error("Failed to link projects");
  return res.json();
}

export async function unlinkTaskProject(id: string, projectId: string): Promise<Task> {
  const res = await fetch(`/api/tasks/${id}/projects/${projectId}`, { method: "DELETE" });
  if (!res.ok) throw new Error("Failed to unlink project");
  return res.json();
}

export async function fetchSubtasks(id: string): Promise<Task[]> {
  const res = await fetch(`/api/tasks/${id}/subtasks`);
  if (!res.ok) throw new Error("Failed to fetch subtasks");
  return res.json();
}

// Epics API

export interface CreateEpicInput {
  title: string;
  description: string;
  priority?: EpicPriority;
  color?: string;
  label?: string;
  projectIds?: string[];
}

export interface UpdateEpicInput {
  title?: string;
  description?: string;
  status?: EpicStatus;
  priority?: EpicPriority;
  color?: string;
  label?: string | null;
  projectIds?: string[];
}

export async function fetchEpics(filters?: { status?: EpicStatus; priority?: EpicPriority; projectId?: string }): Promise<Epic[]> {
  const params = new URLSearchParams();
  if (filters?.status) params.set("status", filters.status);
  if (filters?.priority) params.set("priority", filters.priority);
  if (filters?.projectId) params.set("projectId", filters.projectId);
  const qs = params.toString();
  const res = await fetch(`/api/epics${qs ? `?${qs}` : ""}`);
  if (!res.ok) throw new Error("Failed to fetch epics");
  return res.json();
}

export async function createEpic(input: CreateEpicInput): Promise<Epic> {
  const res = await fetch("/api/epics", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (!res.ok) throw new Error("Failed to create epic");
  return res.json();
}

export async function updateEpic(id: string, input: UpdateEpicInput): Promise<Epic> {
  const res = await fetch(`/api/epics/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (!res.ok) throw new Error("Failed to update epic");
  return res.json();
}

export async function deleteEpic(id: string): Promise<void> {
  const res = await fetch(`/api/epics/${id}`, { method: "DELETE" });
  if (!res.ok) throw new Error("Failed to delete epic");
}

export async function fetchEpicProgress(id: string): Promise<EpicProgress> {
  const res = await fetch(`/api/epics/${id}/progress`);
  if (!res.ok) throw new Error("Failed to fetch epic progress");
  return res.json();
}

export async function fetchEpicTasks(id: string): Promise<Task[]> {
  const res = await fetch(`/api/epics/${id}/tasks`);
  if (!res.ok) throw new Error("Failed to fetch epic tasks");
  return res.json();
}

// Git API

export async function fetchGitStatus(projectId: string): Promise<GitStatus> {
  const res = await fetch(`/api/projects/${projectId}/git/status`);
  if (!res.ok) throw new Error("Failed to fetch git status");
  return res.json();
}

export async function fetchGitBranches(projectId: string): Promise<GitBranches> {
  const res = await fetch(`/api/projects/${projectId}/git/branches`);
  if (!res.ok) throw new Error("Failed to fetch git branches");
  return res.json();
}

export async function fetchGitLog(projectId: string, limit?: number): Promise<GitLogEntry[]> {
  const params = limit ? `?limit=${limit}` : "";
  const res = await fetch(`/api/projects/${projectId}/git/log${params}`);
  if (!res.ok) throw new Error("Failed to fetch git log");
  return res.json();
}

export async function gitCheckout(projectId: string, branch: string): Promise<{ branch: string }> {
  const res = await fetch(`/api/projects/${projectId}/git/checkout`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ branch }),
  });
  if (!res.ok) throw new Error("Failed to checkout branch");
  return res.json();
}

export async function gitCreateBranch(projectId: string, name: string, from?: string): Promise<{ branch: string }> {
  const res = await fetch(`/api/projects/${projectId}/git/branch`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name, from }),
  });
  if (!res.ok) throw new Error("Failed to create branch");
  return res.json();
}

export async function gitCommit(projectId: string, message: string, files: string[]): Promise<{ hash: string; message: string }> {
  const res = await fetch(`/api/projects/${projectId}/git/commit`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message, files }),
  });
  if (!res.ok) throw new Error("Failed to commit");
  return res.json();
}

export async function fetchGitDiff(projectId: string, file?: string): Promise<GitDiff> {
  const params = file ? `?file=${encodeURIComponent(file)}` : "";
  const res = await fetch(`/api/projects/${projectId}/git/diff${params}`);
  if (!res.ok) throw new Error("Failed to fetch git diff");
  return res.json();
}

export async function gitStage(projectId: string, files: string[]): Promise<void> {
  const res = await fetch(`/api/projects/${projectId}/git/stage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ files }),
  });
  if (!res.ok) throw new Error("Failed to stage files");
}

export async function gitUnstage(projectId: string, files: string[]): Promise<void> {
  const res = await fetch(`/api/projects/${projectId}/git/unstage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ files }),
  });
  if (!res.ok) throw new Error("Failed to unstage files");
}

export async function gitPull(projectId: string): Promise<{ output: string }> {
  const res = await fetch(`/api/projects/${projectId}/git/pull`, { method: "POST" });
  if (!res.ok) throw new Error("Failed to pull");
  return res.json();
}

export async function gitPush(projectId: string): Promise<{ output: string }> {
  const res = await fetch(`/api/projects/${projectId}/git/push`, { method: "POST" });
  if (!res.ok) throw new Error("Failed to push");
  return res.json();
}

export async function createFileOrDir(projectPath: string, relativePath: string, type: "file" | "directory"): Promise<void> {
  const res = await fetch(`/api/filesystem/create`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ projectPath, path: relativePath, type }),
  });
  if (!res.ok) throw new Error("Failed to create");
}

export async function deleteFileOrDir(projectPath: string, relativePath: string): Promise<void> {
  const res = await fetch(`/api/filesystem/delete`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ projectPath, path: relativePath }),
  });
  if (!res.ok) throw new Error("Failed to delete");
}

export async function renameFileOrDir(projectPath: string, oldPath: string, newPath: string): Promise<void> {
  const res = await fetch(`/api/filesystem/rename`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ projectPath, oldPath, newPath }),
  });
  if (!res.ok) throw new Error("Failed to rename");
}

// Weather API

export interface WeatherSource {
  provider: string;
  temperature: number;
  feelsLike: number;
  description: string;
  humidity: number;
  windSpeed: number;
  threatLevel: string;
}

export interface WeatherResponse {
  location: string;
  sources: WeatherSource[];
  average: {
    temperature: number;
    feelsLike: number;
    humidity: number;
    windSpeed: number;
  };
  maxThreatLevel: string;
  formattedForLLM?: string;
}

export async function fetchWeather(location: string): Promise<WeatherResponse> {
  const res = await fetch(`/api/dashboard/weather?location=${encodeURIComponent(location)}`);
  if (!res.ok) {
    const body = await res.json();
    throw new Error(body.error || "Failed to fetch weather");
  }
  return res.json();
}

// Crypto / Dólar API

export interface DolarQuote {
  nombre: string;
  compra: number;
  venta: number;
  casa: string;
  fechaActualizacion: string;
}

export interface CryptoPriceInfo {
  id: string;
  symbol: string;
  usd: number;
  ars: number;
  usd24hChange: number;
}

export interface CryptoResponse {
  dolares: DolarQuote[];
  cryptos: CryptoPriceInfo[];
  fetchedAt: string;
}

export async function fetchCrypto(ids?: string): Promise<CryptoResponse> {
  const params = ids ? `?ids=${encodeURIComponent(ids)}` : "";
  const res = await fetch(`/api/dashboard/crypto${params}`);
  if (!res.ok) {
    const body = await res.json();
    throw new Error(body.error || "Failed to fetch crypto data");
  }
  return res.json();
}

// News API

export type NewsCategory = "finance" | "tech" | "argentina";

export interface NewsItem {
  title: string;
  link: string;
  pubDate: string;
  source: string;
  category: string;
}

export interface NewsResponse {
  items: NewsItem[];
  fetchedAt: string;
}

export async function fetchNews(category?: NewsCategory): Promise<NewsResponse> {
  const params = category ? `?category=${category}` : "";
  const res = await fetch(`/api/dashboard/news${params}`);
  if (!res.ok) {
    const body = await res.json();
    throw new Error(body.error || "Failed to fetch news");
  }
  return res.json();
}

// System Status API

export interface SystemStatusResponse {
  cpu: { usage: number; count: number };
  memory: { total: number; used: number; free: number };
  disk: { total: number; used: number; free: number };
  uptime: number;
  platform: string;
}

export async function fetchSystemStatus(): Promise<SystemStatusResponse> {
  const res = await fetch("/api/dashboard/system-status");
  if (!res.ok) throw new Error("Failed to fetch system status");
  return res.json();
}

// Alerts API

export interface AlertItem {
  title: string;
  severity: string;
  zone: string;
  pubDate: string;
  link: string;
}

export interface AlertsResponse {
  items: AlertItem[];
  fetchedAt: string;
}

export async function fetchAlerts(): Promise<AlertsResponse> {
  const res = await fetch("/api/dashboard/alerts");
  if (!res.ok) throw new Error("Failed to fetch alerts");
  return res.json();
}

// Dashboard Config Persistence

export async function fetchDashboardConfig(): Promise<{ config: any; updatedAt?: string }> {
  const res = await fetch("/api/dashboard/config");
  if (!res.ok) throw new Error("Failed to fetch dashboard config");
  return res.json();
}

export async function saveDashboardConfig(config: any): Promise<void> {
  const res = await fetch("/api/dashboard/config", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ config }),
  });
  if (!res.ok) throw new Error("Failed to save dashboard config");
}

// Projects
export interface ProjectAnalysis {
  stack: string[];
  category: string;
  summary: string | null;
  keyFiles: Record<string, string>;
  detectedLanguages: string[];
  dependencies: { runtime: string[]; dev: string[] };
  analyzedAt: string;
}

export interface Project {
  id: string;
  name: string;
  path: string;
  description: string | null;
  workspaceId: string | null;
  analysis: ProjectAnalysis | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateProjectInput {
  name: string;
  path: string;
  description?: string;
  workspaceId?: string;
}

export interface UpdateProjectInput {
  name?: string;
  path?: string;
  description?: string;
}

export async function fetchProjects(workspaceId?: string): Promise<Project[]> {
  const params = workspaceId ? `?workspaceId=${encodeURIComponent(workspaceId)}` : "";
  const res = await fetch(`/api/projects${params}`);
  if (!res.ok) throw new Error("Failed to fetch projects");
  return res.json();
}

export async function createProject(input: CreateProjectInput): Promise<Project> {
  const res = await fetch(`/api/projects`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (!res.ok) throw new Error("Failed to create project");
  return res.json();
}

export async function updateProject(id: string, input: UpdateProjectInput): Promise<Project> {
  const res = await fetch(`/api/projects/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (!res.ok) throw new Error("Failed to update project");
  return res.json();
}

export async function deleteProject(id: string): Promise<void> {
  const res = await fetch(`/api/projects/${id}`, {
    method: "DELETE",
  });
  if (!res.ok) throw new Error("Failed to delete project");
}

export async function analyzeProject(id: string): Promise<Project> {
  const res = await fetch(`/api/projects/${id}/analyze`, {
    method: "POST",
  });
  if (!res.ok) throw new Error("Failed to analyze project");
  return res.json();
}

// Workspaces

export async function fetchWorkspaces(): Promise<Workspace[]> {
  const res = await fetch("/api/workspaces");
  if (!res.ok) throw new Error("Failed to fetch workspaces");
  return res.json();
}

export async function createWorkspace(input: { name: string; description?: string; icon?: string; color?: string }): Promise<Workspace> {
  const res = await fetch("/api/workspaces", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (!res.ok) throw new Error("Failed to create workspace");
  return res.json();
}

export async function updateWorkspace(id: string, input: { name?: string; description?: string; icon?: string; color?: string }): Promise<Workspace> {
  const res = await fetch(`/api/workspaces/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (!res.ok) throw new Error("Failed to update workspace");
  return res.json();
}

export async function deleteWorkspace(id: string): Promise<void> {
  const res = await fetch(`/api/workspaces/${id}`, { method: "DELETE" });
  if (!res.ok) throw new Error("Failed to delete workspace");
}

export async function fetchWorkspaceSettings(id: string): Promise<WorkspaceSettings> {
  const res = await fetch(`/api/workspaces/${id}/settings`);
  if (!res.ok) throw new Error("Failed to fetch workspace settings");
  return res.json();
}

export async function updateWorkspaceSettings(id: string, input: { defaultLlm?: string; defaultSensitivity?: string; terminalShell?: string | null }): Promise<WorkspaceSettings> {
  const res = await fetch(`/api/workspaces/${id}/settings`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (!res.ok) throw new Error("Failed to update workspace settings");
  return res.json();
}

// Connectors

export async function fetchConnectors(workspaceId?: string): Promise<Connector[]> {
  const params = workspaceId ? `?workspaceId=${encodeURIComponent(workspaceId)}` : "";
  const res = await fetch(`/api/connectors${params}`);
  if (!res.ok) throw new Error("Failed to fetch connectors");
  return res.json();
}

export async function createConnector(input: { workspaceId: string; type: ConnectorType; name: string; credentials: Record<string, unknown>; config?: Record<string, unknown> }): Promise<Connector> {
  const res = await fetch("/api/connectors", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (!res.ok) throw new Error("Failed to create connector");
  return res.json();
}

export async function testConnector(input: { type: ConnectorType; credentials: Record<string, unknown> }): Promise<{ ok: boolean; error?: string }> {
  const res = await fetch("/api/connectors/test", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (!res.ok) throw new Error("Failed to test connector");
  return res.json();
}

export async function updateConnector(id: string, input: { name?: string; credentials?: Record<string, unknown>; config?: Record<string, unknown>; status?: string }): Promise<Connector> {
  const res = await fetch(`/api/connectors/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (!res.ok) throw new Error("Failed to update connector");
  return res.json();
}

export async function deleteConnector(id: string): Promise<void> {
  const res = await fetch(`/api/connectors/${id}`, { method: "DELETE" });
  if (!res.ok) throw new Error("Failed to delete connector");
}

export async function syncConnector(id: string): Promise<SyncLogEntry> {
  const res = await fetch(`/api/connectors/${id}/sync`, { method: "POST" });
  if (!res.ok) throw new Error("Failed to sync connector");
  return res.json();
}

export async function fetchConnectorHistory(id: string): Promise<SyncLogEntry[]> {
  const res = await fetch(`/api/connectors/${id}/history`);
  if (!res.ok) throw new Error("Failed to fetch sync history");
  return res.json();
}

// Agents

export async function fetchAgents(workspaceId?: string, status?: AgentSessionStatus): Promise<AgentSession[]> {
  const params = new URLSearchParams();
  if (workspaceId) params.set("workspaceId", workspaceId);
  if (status) params.set("status", status);
  const qs = params.toString();
  const res = await fetch(`/api/agents${qs ? `?${qs}` : ""}`);
  if (!res.ok) throw new Error("Failed to fetch agents");
  return res.json();
}

export async function createAgent(input: { workspaceId: string; name: string; goal: string; projectIds?: string[]; taskId?: string; llm?: string }): Promise<{ session: AgentSession; steps: AgentStep[] }> {
  const res = await fetch("/api/agents", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (!res.ok) throw new Error("Failed to create agent");
  return res.json();
}

export async function fetchAgent(id: string): Promise<{ session: AgentSession; steps: AgentStep[] }> {
  const res = await fetch(`/api/agents/${id}`);
  if (!res.ok) throw new Error("Failed to fetch agent");
  return res.json();
}

export async function approveAgentStep(sessionId: string, stepId: number): Promise<AgentStep> {
  const res = await fetch(`/api/agents/${sessionId}/approve/${stepId}`, { method: "POST" });
  if (!res.ok) throw new Error("Failed to approve step");
  return res.json();
}

export async function rejectAgentStep(sessionId: string, stepId: number): Promise<AgentStep> {
  const res = await fetch(`/api/agents/${sessionId}/reject/${stepId}`, { method: "POST" });
  if (!res.ok) throw new Error("Failed to reject step");
  return res.json();
}

export async function approveAllAgentSteps(sessionId: string): Promise<AgentStep[]> {
  const res = await fetch(`/api/agents/${sessionId}/approve-all`, { method: "POST" });
  if (!res.ok) throw new Error("Failed to approve all steps");
  return res.json();
}

export async function executeAgentStep(sessionId: string, stepId: number): Promise<AgentStep> {
  const res = await fetch(`/api/agents/${sessionId}/execute/${stepId}`, { method: "POST" });
  if (!res.ok) throw new Error("Failed to execute step");
  return res.json();
}

export async function pauseAgent(sessionId: string): Promise<AgentSession> {
  const res = await fetch(`/api/agents/${sessionId}/pause`, { method: "POST" });
  if (!res.ok) throw new Error("Failed to pause agent");
  return res.json();
}

export async function resumeAgent(sessionId: string): Promise<AgentSession> {
  const res = await fetch(`/api/agents/${sessionId}/resume`, { method: "POST" });
  if (!res.ok) throw new Error("Failed to resume agent");
  return res.json();
}

export async function cancelAgent(sessionId: string): Promise<AgentSession> {
  const res = await fetch(`/api/agents/${sessionId}/cancel`, { method: "POST" });
  if (!res.ok) throw new Error("Failed to cancel agent");
  return res.json();
}

export async function fetchAgentPendingCount(workspaceId: string): Promise<{ count: number }> {
  const res = await fetch(`/api/agents/pending-count?workspaceId=${encodeURIComponent(workspaceId)}`);
  if (!res.ok) throw new Error("Failed to fetch pending count");
  return res.json();
}

// Folder Browser
export interface FolderRoot {
  label: string;
  path: string;
  type: "wsl" | "windows";
}

export interface FolderEntry {
  name: string;
  path: string;
  hasChildren: boolean;
}

export async function fetchFilesystemRoots(): Promise<FolderRoot[]> {
  const res = await fetch("/api/filesystem/roots");
  if (!res.ok) throw new Error("Failed to fetch filesystem roots");
  return res.json();
}

export async function browseFilesystem(path: string): Promise<FolderEntry[]> {
  const res = await fetch(`/api/filesystem/browse?path=${encodeURIComponent(path)}`);
  if (!res.ok) throw new Error("Failed to browse filesystem");
  return res.json();
}

// AI Categorization
export interface AiCategorizeRequest {
  llm: string;
  sensitivity?: string;
  model?: string;
}

export interface SuggestedTask {
  title: string;
  description: string;
  priority: "low" | "medium" | "high" | "urgent";
}

export interface SuggestedEpic {
  title: string;
  description: string;
  priority: "low" | "medium" | "high" | "urgent";
  tasks: SuggestedTask[];
}

export interface AiCategorizeResponse {
  suggestedName: string;
  suggestedDescription: string;
  suggestedCategory: string;
  suggestedEpics: SuggestedEpic[];
  rawResponse: string;
}

export async function aiCategorizeProject(projectId: string, req: AiCategorizeRequest): Promise<AiCategorizeResponse> {
  const res = await fetch(`/api/projects/${projectId}/ai-categorize`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(req),
  });
  if (!res.ok) {
    const body = await res.json();
    throw new Error(body.error || "Failed to categorize project");
  }
  return res.json();
}

// File System
export interface FileEntry {
  name: string;
  type: "file" | "directory";
  size?: number;
  updatedAt: string;
}

export async function listProjectFiles(projectPath: string, relativePath: string = ""): Promise<FileEntry[]> {
  const res = await fetch(`/api/filesystem/list?projectPath=${encodeURIComponent(projectPath)}&path=${encodeURIComponent(relativePath)}`);
  if (!res.ok) throw new Error("Failed to list files");
  return res.json();
}

export async function readFileContent(projectPath: string, relativePath: string): Promise<string> {
  const res = await fetch(`/api/filesystem/content?projectPath=${encodeURIComponent(projectPath)}&path=${encodeURIComponent(relativePath)}`);
  if (!res.ok) throw new Error("Failed to read file");
  const data = await res.json();
  return data.content;
}

export async function writeFileContent(projectPath: string, relativePath: string, content: string): Promise<void> {
  const res = await fetch(`/api/filesystem/content`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ projectPath, path: relativePath, content }),
  });
  if (!res.ok) throw new Error("Failed to write file");
}

