import { useState, useCallback, useRef } from "react";
import type { BriefingRequest } from "../services/api";

interface StreamState {
  streaming: boolean;
  content: string;
  warnings: string[];
  error: string | null;
  sessionId: string | null;
}

export function useStream() {
  const [state, setState] = useState<StreamState>({
    streaming: false,
    content: "",
    warnings: [],
    error: null,
    sessionId: null,
  });
  const abortRef = useRef<AbortController | null>(null);

  const stream = useCallback(async (req: BriefingRequest) => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setState((s) => ({ ...s, streaming: true, content: "", warnings: [], error: null }));

    try {
      const res = await fetch("/api/briefing/stream", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(req),
        signal: controller.signal,
      });

      if (!res.ok) {
        const body = await res.json();
        setState((s) => ({ ...s, streaming: false, error: body.error || "Request failed" }));
        return;
      }

      const reader = res.body?.getReader();
      if (!reader) {
        setState((s) => ({ ...s, streaming: false, error: "No stream available" }));
        return;
      }

      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";

        for (const line of lines) {
          if (line.startsWith("event: warning") || line.startsWith("event: done") || line.startsWith("event: error") || line.startsWith("event: session")) {
            if (line.startsWith("event: done")) {
              setState((s) => ({ ...s, streaming: false }));
            }
            continue;
          }
          if (line.startsWith("data: ")) {
            try {
              const payload = JSON.parse(line.slice(6));
              if (payload.token) {
                setState((s) => ({ ...s, content: s.content + payload.token }));
              }
              if (payload.sessionId) {
                setState((s) => ({ ...s, sessionId: payload.sessionId }));
              }
              if (payload.warnings) {
                setState((s) => ({ ...s, warnings: payload.warnings }));
              }
              if (payload.error) {
                setState((s) => ({ ...s, streaming: false, error: payload.error }));
              }
            } catch {
              // ignore parse errors
            }
          }
        }
      }

      setState((s) => ({ ...s, streaming: false }));
    } catch (err) {
      if ((err as Error).name !== "AbortError") {
        setState((s) => ({
          ...s,
          streaming: false,
          error: (err as Error).message,
        }));
      }
    }
  }, []);

  const cancel = useCallback(() => {
    abortRef.current?.abort();
    setState((s) => ({ ...s, streaming: false }));
  }, []);

  const resetSession = useCallback(() => {
    abortRef.current?.abort();
    setState({ streaming: false, content: "", warnings: [], error: null, sessionId: null });
  }, []);

  return { ...state, stream, cancel, resetSession };
}
