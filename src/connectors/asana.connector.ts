import type { IConnector, ConnectorSyncResult, ConnectorTaskResult } from "./connector.interface.js";

interface AsanaTask {
    gid: string;
    name: string;
    notes: string;
    completed: boolean;
    assignee_status?: string;
    permalink_url: string;
}

interface AsanaTasksResponse {
    data: AsanaTask[];
}

export class AsanaConnector implements IConnector {
    readonly type = "asana" as const;

    async testConnection(credentials: Record<string, unknown>): Promise<{ ok: boolean; error?: string }> {
        const pat = credentials.personalAccessToken as string;
        if (!pat) return { ok: false, error: "personalAccessToken is required" };

        try {
            const res = await fetch("https://app.asana.com/api/1.0/users/me", {
                headers: { "Authorization": `Bearer ${pat}`, "Accept": "application/json" },
            });
            if (!res.ok) return { ok: false, error: `HTTP ${res.status}: ${res.statusText}` };
            return { ok: true };
        } catch (err) {
            return { ok: false, error: err instanceof Error ? err.message : "Connection failed" };
        }
    }

    async sync(credentials: Record<string, unknown>, config: Record<string, unknown>): Promise<ConnectorSyncResult> {
        const pat = credentials.personalAccessToken as string;
        if (!pat) return { tasks: [], errors: ["personalAccessToken is required"] };

        const projectGid = config.projectGid as string | undefined;
        if (!projectGid) return { tasks: [], errors: ["projectGid is required in config"] };

        const errors: string[] = [];
        const tasks: ConnectorTaskResult[] = [];

        try {
            const res = await fetch(
                `https://app.asana.com/api/1.0/projects/${projectGid}/tasks?opt_fields=gid,name,notes,completed,assignee_status,permalink_url`,
                {
                    headers: { "Authorization": `Bearer ${pat}`, "Accept": "application/json" },
                },
            );

            if (!res.ok) {
                errors.push(`Asana API error: ${res.status} ${res.statusText}`);
                return { tasks, errors };
            }

            const data = await res.json() as AsanaTasksResponse;

            for (const asanaTask of data.data) {
                tasks.push(this.asanaToTask(asanaTask));
            }
        } catch (err) {
            errors.push(err instanceof Error ? err.message : "Sync failed");
        }

        return { tasks, errors };
    }

    private asanaToTask(task: AsanaTask): ConnectorTaskResult {
        let status: ConnectorTaskResult["status"] = "pending";
        if (task.completed) {
            status = "done";
        } else if (task.assignee_status === "today" || task.assignee_status === "upcoming") {
            status = "in_progress";
        }

        return {
            title: task.name,
            description: task.notes ?? "",
            status,
            priority: "medium",
            source: "asana",
            externalId: task.gid,
            externalUrl: task.permalink_url ?? null,
        };
    }
}
