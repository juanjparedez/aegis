import { Injectable, Inject } from "@nestjs/common";
import { EPIC_TOKEN, TASK_TOKEN } from "../../db/db.module.js";
import type { IEpicStore, Epic, EpicFilter } from "../../db/epic-store.interface.js";
import type { ITaskStore } from "../../db/task-store.interface.js";
import { EpicNotFoundError } from "../../core/errors.js";
import type { CreateEpicDto, UpdateEpicDto } from "./epic.dto.js";

@Injectable()
export class EpicService {
  constructor(
    @Inject(EPIC_TOKEN) private epicStore: IEpicStore,
    @Inject(TASK_TOKEN) private taskStore: ITaskStore,
  ) {}

  create(dto: CreateEpicDto): Epic {
    return this.epicStore.create({
      title: dto.title,
      description: dto.description,
      status: dto.status,
      priority: dto.priority,
      color: dto.color,
      label: dto.label,
      projectIds: dto.projectIds,
    });
  }

  getById(id: string): Epic {
    const epic = this.epicStore.getById(id);
    if (!epic) throw new EpicNotFoundError(id);
    return epic;
  }

  list(filter?: EpicFilter): Epic[] {
    return this.epicStore.list(filter);
  }

  update(id: string, dto: UpdateEpicDto): Epic {
    const updated = this.epicStore.update(id, {
      title: dto.title,
      description: dto.description,
      status: dto.status,
      priority: dto.priority,
      color: dto.color,
      label: dto.label,
      projectIds: dto.projectIds,
    });
    if (!updated) throw new EpicNotFoundError(id);
    return updated;
  }

  delete(id: string): void {
    const deleted = this.epicStore.delete(id);
    if (!deleted) throw new EpicNotFoundError(id);
  }

  getProgress(id: string): { total: number; pending: number; inProgress: number; done: number } {
    const epic = this.epicStore.getById(id);
    if (!epic) throw new EpicNotFoundError(id);

    const tasks = this.taskStore.listByEpic(id);
    return {
      total: tasks.length,
      pending: tasks.filter((t) => t.status === "pending").length,
      inProgress: tasks.filter((t) => t.status === "in_progress").length,
      done: tasks.filter((t) => t.status === "done").length,
    };
  }

  getTasks(id: string) {
    const epic = this.epicStore.getById(id);
    if (!epic) throw new EpicNotFoundError(id);
    return this.taskStore.listByEpic(id);
  }
}
