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

export interface CreateEpicInput {
  title: string;
  description: string;
  status?: EpicStatus;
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

export interface EpicFilter {
  status?: EpicStatus;
  priority?: EpicPriority;
  projectId?: string;
}

export interface IEpicStore {
  create(input: CreateEpicInput): Epic;
  getById(id: string): Epic | null;
  list(filter?: EpicFilter): Epic[];
  update(id: string, input: UpdateEpicInput): Epic | null;
  delete(id: string): boolean;
}
