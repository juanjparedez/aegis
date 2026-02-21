export type TaskStatus = "pending" | "in_progress" | "done";
export type TaskPriority = "low" | "medium" | "high" | "urgent";

export interface Task {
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

export interface CreateTaskInput {
  title: string;
  description: string;
  status?: TaskStatus;
  priority?: TaskPriority;
  category?: string;
  source?: string;
  externalId?: string;
  externalUrl?: string;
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
  source?: string;
  externalId?: string | null;
  externalUrl?: string | null;
  dueDate?: string | null;
  epicId?: string | null;
  parentId?: string | null;
  position?: number;
  gitBranch?: string | null;
  projectIds?: string[];
}

export interface TaskFilter {
  status?: TaskStatus;
  priority?: TaskPriority;
  category?: string;
  source?: string;
  epicId?: string;
  parentId?: string | null;
  projectId?: string;
}

export interface ITaskStore {
  create(input: CreateTaskInput): Task;
  getById(id: string): Task | null;
  list(filter?: TaskFilter): Task[];
  update(id: string, input: UpdateTaskInput): Task | null;
  delete(id: string): boolean;
  listByEpic(epicId: string): Task[];
  listSubtasks(parentId: string): Task[];
  reorder(id: string, status: TaskStatus, position: number): Task | null;
  linkProjects(id: string, projectIds: string[]): void;
  unlinkProject(id: string, projectId: string): void;
  findByExternalId(externalId: string): Task | null;
}
