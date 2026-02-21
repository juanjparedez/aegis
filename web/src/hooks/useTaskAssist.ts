import { useState, useCallback, useRef } from "react";

interface TaskAssistRequest {
  llm: string;
  sensitivity?: string;
  prompt?: string;
}

interface TaskAssistState {
  streaming: boolean;
  content: string;
  error: string | null;
}

export function useTaskAssist() {
  const [state, setState] = useState<TaskAssistState>({
    streaming: false,
    content: "",
    error: null,
  });
  const abortRef = useRef<AbortController | null>(null);

  const startAssist = useCallback(async (taskId: string, req: TaskAssistRequest) => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setState({ streaming: true, content: "", error: null });

    try {
      const res = await fetch(`/api/tasks/${taskId}/assist`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(req),
        signal: controller.signal,
      });

      if (!res.ok) {
        const body = await res.json();
        setState({ streaming: false, content: "", error: body.error || "Request failed" });
        return;
      }

      const reader = res.body?.getReader();
      if (!reader) {
        setState({ streaming: false, content: "", error: "No stream available" });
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
          if (line.startsWith("event: done")) {
            setState((s) => ({ ...s, streaming: false }));
            continue;
          }
          if (line.startsWith("event:")) continue;
          if (line.startsWith("data: ")) {
            try {
              const payload = JSON.parse(line.slice(6));
              if (payload.token) {
                setState((s) => ({ ...s, content: s.content + payload.token }));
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

  return { ...state, startAssist, cancel };
}
