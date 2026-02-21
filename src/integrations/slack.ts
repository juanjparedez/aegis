import { sanitize, ThreatLevel, type SanitizeResult } from "../sanitizer/sanitizer.js";

// -- Public interfaces --

export interface SlackAPI {
  call<T = unknown>(method: string, params?: Record<string, string>): Promise<T>;
}

export interface SlackMessage {
  channel: string;
  channelName: string;
  user: string;
  userName: string;
  text: string;
  ts: string;
}

export interface SlackDigest {
  mentions: SlackMessage[];
  directMessages: SlackMessage[];
}

export interface SanitizedDigest {
  digest: SlackDigest;
  formatted: string;
  wrapped: string | undefined;
  threats: SanitizeResult["threats"];
  maxThreatLevel: ThreatLevel;
}

interface SlackIngestionOptions {
  maxMessageLength?: number;
  maxMessagesPerChannel?: number;
}

// -- Slack API response types --

interface SlackChannel {
  id: string;
  name: string;
  is_im: boolean;
  user?: string;
}

interface SlackRawMessage {
  user: string;
  text: string;
  ts: string;
}

interface SlackUser {
  id: string;
  real_name: string;
  name: string;
}

// -- Real Slack API client using fetch --

export function createSlackAPI(token: string): SlackAPI {
  return {
    async call<T = unknown>(method: string, params?: Record<string, string>): Promise<T> {
      const url = new URL(`https://slack.com/api/${method}`);
      if (params) {
        for (const [k, v] of Object.entries(params)) {
          url.searchParams.set(k, v);
        }
      }
      const res = await fetch(url.toString(), {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error(`Slack API error: ${res.status} ${res.statusText}`);
      return res.json() as Promise<T>;
    },
  };
}

// -- Main class --

export class SlackIngestion {
  private api: SlackAPI;
  private watchChannels: string[];
  private maxMessageLength: number;
  private maxMessagesPerChannel: number;

  constructor(api: SlackAPI, watchChannels: string[], options: SlackIngestionOptions = {}) {
    this.api = api;
    this.watchChannels = watchChannels;
    this.maxMessageLength = options.maxMessageLength ?? 2000;
    this.maxMessagesPerChannel = options.maxMessagesPerChannel ?? 20;
  }

  async fetchDigest(): Promise<SlackDigest> {
    const [botUserId, allChannels, usersMap] = await Promise.all([
      this.getBotUserId(),
      this.listChannels(),
      this.getUsersMap(),
    ]);

    const regularChannels = allChannels.filter((c) => !c.is_im);
    const dmChannels = allChannels.filter((c) => c.is_im);

    // Only watch whitelisted channels
    const watchSet = new Set(this.watchChannels);
    const matchedChannels = regularChannels.filter((c) => watchSet.has(c.name));

    // Fetch mentions from whitelisted channels
    const mentions: SlackMessage[] = [];
    for (const channel of matchedChannels) {
      const messages = await this.getChannelMessages(channel.id);
      for (const msg of messages) {
        if (msg.text.includes(`<@${botUserId}>`)) {
          mentions.push({
            channel: channel.id,
            channelName: channel.name,
            user: msg.user,
            userName: usersMap.get(msg.user) ?? msg.user,
            text: this.truncate(msg.text),
            ts: msg.ts,
          });
        }
      }
    }

    // Fetch DMs
    const directMessages: SlackMessage[] = [];
    for (const dm of dmChannels) {
      const messages = await this.getChannelMessages(dm.id);
      for (const msg of messages) {
        directMessages.push({
          channel: dm.id,
          channelName: "DM",
          user: msg.user,
          userName: usersMap.get(msg.user) ?? msg.user,
          text: this.truncate(msg.text),
          ts: msg.ts,
        });
      }
    }

    return { mentions, directMessages };
  }

  async fetchSanitizedDigest(): Promise<SanitizedDigest> {
    const digest = await this.fetchDigest();
    const formatted = this.formatDigest(digest);

    if (!formatted) {
      return { digest, formatted: "", wrapped: undefined, threats: [], maxThreatLevel: ThreatLevel.NONE };
    }

    const result = sanitize(formatted, {
      source: "slack",
      wrapAsData: true,
      maxLength: 10000,
    });

    return {
      digest,
      formatted: result.sanitized,
      wrapped: result.wrapped,
      threats: result.threats,
      maxThreatLevel: result.threatLevel,
    };
  }

  // -- Private helpers --

  private async getBotUserId(): Promise<string> {
    const res = await this.api.call<{ ok: boolean; user_id: string }>("auth.test");
    return res.user_id;
  }

  private async listChannels(): Promise<SlackChannel[]> {
    const res = await this.api.call<{ ok: boolean; channels: SlackChannel[] }>(
      "conversations.list",
      { types: "public_channel,private_channel,im", limit: "200" },
    );
    return res.channels;
  }

  private async getChannelMessages(channelId: string): Promise<SlackRawMessage[]> {
    const res = await this.api.call<{ ok: boolean; messages: SlackRawMessage[] }>(
      "conversations.history",
      { channel: channelId, limit: String(this.maxMessagesPerChannel) },
    );
    return res.messages ?? [];
  }

  private async getUsersMap(): Promise<Map<string, string>> {
    const res = await this.api.call<{ ok: boolean; members: SlackUser[] }>("users.list");
    const map = new Map<string, string>();
    for (const user of res.members ?? []) {
      map.set(user.id, user.real_name || user.name);
    }
    return map;
  }

  private truncate(text: string): string {
    if (text.length > this.maxMessageLength) {
      return text.slice(0, this.maxMessageLength);
    }
    return text;
  }

  private formatDigest(digest: SlackDigest): string {
    const lines: string[] = [];

    if (digest.mentions.length > 0) {
      // Group by channel
      const byChannel = new Map<string, SlackMessage[]>();
      for (const m of digest.mentions) {
        const list = byChannel.get(m.channelName) ?? [];
        list.push(m);
        byChannel.set(m.channelName, list);
      }

      lines.push("MENCIONES:");
      for (const [channel, msgs] of byChannel) {
        lines.push(`  #${channel}:`);
        for (const msg of msgs) {
          lines.push(`    - ${msg.userName}: ${msg.text}`);
        }
      }
    }

    if (digest.directMessages.length > 0) {
      if (lines.length > 0) lines.push("");
      lines.push("MENSAJES DIRECTOS:");
      for (const msg of digest.directMessages) {
        lines.push(`  - ${msg.userName}: ${msg.text}`);
      }
    }

    return lines.join("\n");
  }
}
