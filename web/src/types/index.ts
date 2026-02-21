export interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  images?: { mediaType: string; data: string }[];
  createdAt: number;
  modelUsed?: string;
  durationMs?: number;
  attempts?: AttemptInfo[];
}

export interface AttemptInfo {
  llm: string;
  durationMs?: number;
  success: boolean;
  error?: string;
}

export interface CompareResultItem {
  llm: string;
  content?: string;
  error?: string;
  durationMs: number;
  feedback?: "helpful" | "unhelpful";
}

export interface CompareResult {
  id: string;
  prompt: string;
  createdAt: number;
  taskType: TaskType;
  winnerLLM?: string;
  results: CompareResultItem[];
}

export interface CompareHistoryEntry {
  id: string;
  prompt: string;
  createdAt: number;
  taskType: TaskType;
  winnerLLM?: string;
  results: CompareResultItem[];
}

export interface ProjectDecision {
  id: string;
  projectId: string;
  content: string;
  createdAt: number;
  llm?: string;
}

export interface ActivityEvent {
  id: string;
  type: "prompt_sent" | "response_ok" | "response_error" | "compare_run" | "decision_added";
  createdAt: number;
  projectIds: string[];
  llm?: string;
  durationMs?: number;
  details?: string;
}

export interface ContextMapItem {
  projectId: string;
  projectName: string;
  decisions: number;
  tasks: number;
  filesRoot: number;
}

export interface ContextView {
  id: string;
  name: string;
  projectIds: string[];
  llm: string;
  model?: string;
  sensitivity: string;
  createdAt: number;
}

export interface ResearchHypothesis {
  id: string;
  projectIds: string[];
  statement: string;
  evidence?: string;
  conclusion?: string;
  status: "open" | "validated" | "rejected";
  createdAt: number;
  updatedAt: number;
  sourcePrompt?: string;
  comparedLlms?: string[];
}

export interface ResearchPlaybook {
  id: string;
  name: string;
  hypothesisTemplate: string;
  evidenceChecklist: string;
  conclusionTemplate: string;
  createdAt: number;
}

export type TaskType = "coding" | "debug" | "research" | "documentation" | "planning" | "general";

export type CompareStats = Record<TaskType, Record<string, { wins: number; helpful: number; unhelpful: number }>>;

export type ActiveTab = "chat" | "tasks" | "projects" | "dashboard" | "ide" | "connectors" | "agents" | "config";
export type TaskStatusFilter = "all" | "pending" | "in_progress" | "done";

// === Epic types ===

export type EpicStatus = "open" | "in_progress" | "done" | "archived";
export type EpicPriority = "low" | "medium" | "high" | "urgent";

export interface Epic {
  id: string;
  title: string;
  description: string;
  status: EpicStatus;
  priority: EpicPriority;
  color: string;
  label: string | null;
  projectIds: string[];
  createdAt: string;
  updatedAt: string;
}

export interface EpicProgress {
  total: number;
  pending: number;
  inProgress: number;
  done: number;
}

// === Workspace Task (extended) ===

export type TaskStatus = "pending" | "in_progress" | "done";
export type TaskPriority = "low" | "medium" | "high" | "urgent";

export interface WorkspaceTask {
  id: string;
  title: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  category: string | null;
  source: string;
  externalId: string | null;
  externalUrl: string | null;
  dueDate: string | null;
  epicId: string | null;
  parentId: string | null;
  position: number;
  gitBranch: string | null;
  projectIds: string[];
  createdAt: string;
  updatedAt: string;
}

// === Git types ===

export interface GitStatusFile {
  path: string;
  status: string;
}

export interface GitStatus {
  branch: string;
  ahead: number;
  behind: number;
  staged: GitStatusFile[];
  modified: GitStatusFile[];
  untracked: string[];
  conflicts: string[];
  isGitRepo: boolean;
  // backward compat
  files: GitStatusFile[];
}

export interface GitDiff {
  diff: string;
  original: string;
  modified: string;
}

export interface GitBranches {
  current: string;
  branches: string[];
}

export interface GitLogEntry {
  hash: string;
  message: string;
  author: string;
  date: string;
}

// === Workspace types ===

export interface Workspace {
  id: string;
  name: string;
  description: string | null;
  icon: string | null;
  color: string;
  isDefault: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface WorkspaceSettings {
  workspaceId: string;
  defaultLlm: string;
  defaultSensitivity: string;
  terminalShell: string | null;
  updatedAt: string;
}

// === Connector types ===

export type ConnectorType = "slack" | "jira" | "asana";
export type ConnectorStatus = "active" | "paused" | "error";

export interface Connector {
  id: string;
  workspaceId: string;
  type: ConnectorType;
  name: string;
  config: Record<string, unknown>;
  status: ConnectorStatus;
  lastSyncAt: string | null;
  lastError: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SyncLogEntry {
  id: number;
  connectorId: string;
  startedAt: string;
  completedAt: string | null;
  itemsFetched: number;
  itemsCreated: number;
  itemsUpdated: number;
  status: "running" | "success" | "failed";
  error: string | null;
}

// === Agent types ===

export type AgentSessionStatus = "planning" | "awaiting_approval" | "executing" | "paused" | "completed" | "failed" | "cancelled";
export type AgentStepType = "read_file" | "suggest_edit" | "run_command" | "create_task" | "search" | "analyze";
export type AgentStepStatus = "pending" | "approved" | "rejected" | "executing" | "completed" | "failed" | "skipped";

export interface AgentSession {
  id: string;
  workspaceId: string;
  /** @deprecated Use projectIds instead */
  projectId: string | null;
  projectIds: string[];
  taskId: string | null;
  name: string;
  llm: string;
  status: AgentSessionStatus;
  plan: unknown | null;
  context: unknown | null;
  createdAt: string;
  updatedAt: string;
}

export interface AgentStep {
  id: number;
  sessionId: string;
  seq: number;
  type: AgentStepType;
  description: string;
  input: unknown | null;
  output: unknown | null;
  status: AgentStepStatus;
  requiresApproval: boolean;
  approvedAt: string | null;
  executedAt: string | null;
  error: string | null;
}

export type WorkspaceView = "kanban" | "list";

// === Terminal / IDE types ===

export interface TerminalSession {
  id: string;
  cwd: string;
  createdAt: number;
  name?: string;
}

export interface OpenFile {
  path: string;
  projectPath: string;
  name: string;
  content: string;
  dirty: boolean;
  language: string;
}
