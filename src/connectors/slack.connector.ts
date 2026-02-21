import type { IConnector, ConnectorSyncResult, ConnectorTaskResult } from "./connector.interface.js";
import { createSlackAPI, SlackIngestion, type SlackMessage } from "../integrations/slack.js";

export class SlackConnector implements IConnector {
    readonly type = "slack" as const;

    async testConnection(credentials: Record<string, unknown>): Promise<{ ok: boolean; error?: string }> {
        const token = credentials.botToken as string;
        if (!token) return { ok: false, error: "botToken is required" };

        try {
            const api = createSlackAPI(token);
            const res = await api.call<{ ok: boolean; error?: string }>("auth.test");
            if (!res.ok) return { ok: false, error: res.error ?? "Auth test failed" };
            return { ok: true };
        } catch (err) {
            return { ok: false, error: err instanceof Error ? err.message : "Connection failed" };
        }
    }

    async sync(credentials: Record<string, unknown>, config: Record<string, unknown>): Promise<ConnectorSyncResult> {
        const token = credentials.botToken as string;
        if (!token) return { tasks: [], errors: ["botToken is required"] };

        const channels = (config.channels as string[]) ?? [];
        const errors: string[] = [];
        const tasks: ConnectorTaskResult[] = [];

        try {
            const api = createSlackAPI(token);
            const ingestion = new SlackIngestion(api, channels);
            const digest = await ingestion.fetchDigest();

            for (const msg of [...digest.mentions, ...digest.directMessages]) {
                tasks.push(this.messageToTask(msg));
            }
        } catch (err) {
            errors.push(err instanceof Error ? err.message : "Sync failed");
        }

        return { tasks, errors };
    }

    private messageToTask(msg: SlackMessage): ConnectorTaskResult {
        const title = msg.text.length > 80 ? msg.text.slice(0, 77) + "..." : msg.text;
        return {
            title: `[Slack] ${msg.userName}: ${title}`,
            description: `From ${msg.userName} in ${msg.channelName}:\n${msg.text}`,
            status: "pending",
            priority: "medium",
            source: "slack",
            externalId: msg.ts,
            externalUrl: null,
        };
    }
}
