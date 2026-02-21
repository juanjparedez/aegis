import type { IConnector, ConnectorSyncResult, ConnectorTaskResult } from "./connector.interface.js";

interface JiraIssue {
    key: string;
    fields: {
        summary: string;
        description: string | null;
        status: { name: string };
        priority: { name: string } | null;
        issuetype: { name: string };
    };
    self: string;
}

interface JiraSearchResponse {
    issues: JiraIssue[];
    total: number;
}

const DEFAULT_STATUS_MAP: Record<string, "pending" | "in_progress" | "done"> = {
    "to do": "pending",
    "open": "pending",
    "backlog": "pending",
    "in progress": "in_progress",
    "in review": "in_progress",
    "done": "done",
    "closed": "done",
    "resolved": "done",
};

const PRIORITY_MAP: Record<string, "low" | "medium" | "high" | "urgent"> = {
    "lowest": "low",
    "low": "low",
    "medium": "medium",
    "high": "high",
    "highest": "urgent",
    "critical": "urgent",
    "blocker": "urgent",
};

export class JiraConnector implements IConnector {
    readonly type = "jira" as const;

    async testConnection(credentials: Record<string, unknown>): Promise<{ ok: boolean; error?: string }> {
        const { domain, email, apiToken } = credentials as { domain?: string; email?: string; apiToken?: string };
        if (!domain || !email || !apiToken) {
            return { ok: false, error: "domain, email, and apiToken are required" };
        }

        try {
            const res = await fetch(`https://${domain}/rest/api/3/myself`, {
                headers: {
                    "Authorization": `Basic ${Buffer.from(`${email}:${apiToken}`).toString("base64")}`,
                    "Accept": "application/json",
                },
            });
            if (!res.ok) return { ok: false, error: `HTTP ${res.status}: ${res.statusText}` };
            return { ok: true };
        } catch (err) {
            return { ok: false, error: err instanceof Error ? err.message : "Connection failed" };
        }
    }

    async sync(credentials: Record<string, unknown>, config: Record<string, unknown>): Promise<ConnectorSyncResult> {
        const { domain, email, apiToken } = credentials as { domain?: string; email?: string; apiToken?: string };
        if (!domain || !email || !apiToken) {
            return { tasks: [], errors: ["domain, email, and apiToken are required"] };
        }

        const projectKey = config.projectKey as string | undefined;
        const jql = config.jql as string | undefined;
        const statusMapping = (config.statusMapping as Record<string, string> | undefined) ?? {};

        const errors: string[] = [];
        const tasks: ConnectorTaskResult[] = [];

        try {
            const query = jql ?? (projectKey ? `project = ${projectKey} ORDER BY updated DESC` : "ORDER BY updated DESC");
            const auth = `Basic ${Buffer.from(`${email}:${apiToken}`).toString("base64")}`;

            const res = await fetch(
                `https://${domain}/rest/api/3/search?jql=${encodeURIComponent(query)}&maxResults=50&fields=summary,description,status,priority,issuetype`,
                {
                    headers: { "Authorization": auth, "Accept": "application/json" },
                },
            );

            if (!res.ok) {
                errors.push(`Jira API error: ${res.status} ${res.statusText}`);
                return { tasks, errors };
            }

            const data = await res.json() as JiraSearchResponse;

            for (const issue of data.issues) {
                tasks.push(this.issueToTask(issue, domain, statusMapping));
            }
        } catch (err) {
            errors.push(err instanceof Error ? err.message : "Sync failed");
        }

        return { tasks, errors };
    }

    private issueToTask(
        issue: JiraIssue,
        domain: string,
        customStatusMap: Record<string, string>,
    ): ConnectorTaskResult {
        const statusName = issue.fields.status.name.toLowerCase();
        const mergedMap = { ...DEFAULT_STATUS_MAP, ...customStatusMap };
        const status = (mergedMap[statusName] ?? "pending") as ConnectorTaskResult["status"];

        const priorityName = issue.fields.priority?.name?.toLowerCase() ?? "medium";
        const priority = PRIORITY_MAP[priorityName] ?? "medium";

        return {
            title: `[${issue.key}] ${issue.fields.summary}`,
            description: issue.fields.description ?? "",
            status,
            priority,
            source: "jira",
            externalId: issue.key,
            externalUrl: `https://${domain}/browse/${issue.key}`,
        };
    }
}
