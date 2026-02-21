import type { EpicStatus, EpicPriority } from "../../db/epic-store.interface.js";

export interface CreateEpicDto {
  title: string;
  description: string;
  status?: EpicStatus;
  priority?: EpicPriority;
  color?: string;
  label?: string;
  projectIds?: string[];
}

export interface UpdateEpicDto {
  title?: string;
  description?: string;
  status?: EpicStatus;
  priority?: EpicPriority;
  color?: string;
  label?: string | null;
  projectIds?: string[];
}
