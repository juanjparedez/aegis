import type { TaskStatus, TaskPriority } from "../../db/task-store.interface.js";

export interface CreateTaskDto {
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

export interface UpdateTaskDto {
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

export interface TaskAssistDto {
  llm: string;
  sensitivity?: string;
  prompt?: string;
}

export interface ReorderTaskDto {
  status: TaskStatus;
  position: number;
}

export interface LinkProjectsDto {
  projectIds: string[];
}
