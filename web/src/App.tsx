import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { BrowserRouter, useLocation, useNavigate, useParams } from "react-router-dom";
import { ConfigProvider, Layout, theme as antTheme } from "antd";
import { Header } from "./components/Header";
import { ChatPanel } from "./components/ChatPanel";
import { WorkspacePanel } from "./components/workspace/WorkspacePanel";
import { ProjectList } from "./components/ProjectList";
import { FileExplorer } from "./components/FileExplorer";
import { Dashboard } from "./components/Dashboard";
import { IdePanel } from "./components/ide/IdePanel";
import { ConfigPanel } from "./components/ConfigPanel";
import { WorkspaceManager } from "./components/WorkspaceManager";
import { WorkspaceQuickSwitch } from "./components/WorkspaceQuickSwitch";
import { ConnectorList } from "./components/connectors/ConnectorList";
import { AgentPanel } from "./components/agents/AgentPanel";
import { CommandPalette } from "./components/CommandPalette";
import { Sidebar, pathToTab } from "./components/Sidebar";
import { WorkspaceProvider, useWorkspace } from "./contexts/WorkspaceContext";
import { useStream } from "./hooks/useStream";
import { fetchLLMs, fetchHealth, fetchProjects, fetchTasks, fetchEpics as fetchEpicsApi, fetchAgentPendingCount, listProjectFiles, sendBriefing, type LLMInfo, type Project } from "./services/api";
import { theme } from "./styles/theme";

interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  images?: { mediaType: string; data: string }[];
  createdAt: number;
  modelUsed?: string;
  durationMs?: number;
  attempts?: Array<{ llm: string; durationMs?: number; success: boolean; error?: string }>;
}

interface CompareResultItem {
  llm: string;
  content?: string;
  error?: string;
  durationMs: number;
  feedback?: "helpful" | "unhelpful";
}

interface CompareResult {
  id: string;
  prompt: string;
  createdAt: number;
  taskType: TaskType;
  winnerLLM?: string;
  results: CompareResultItem[];
}

interface CompareHistoryEntry {
  id: string;
  prompt: string;
  createdAt: number;
  taskType: TaskType;
  winnerLLM?: string;
  results: CompareResultItem[];
}

interface ProjectDecision {
  id: string;
  projectId: string;
  content: string;
  createdAt: number;
  llm?: string;
}

interface ActivityEvent {
  id: string;
  type: "prompt_sent" | "response_ok" | "response_error" | "compare_run" | "decision_added";
  createdAt: number;
  projectIds: string[];
  llm?: string;
  durationMs?: number;
  details?: string;
}

interface ContextMapItem {
  projectId: string;
  projectName: string;
  decisions: number;
  tasks: number;
  filesRoot: number;
}

interface ContextView {
  id: string;
  name: string;
  projectIds: string[];
  llm: string;
  model?: string;
  sensitivity: string;
  createdAt: number;
}

interface ResearchHypothesis {
  id: string;
  projectIds: string[];
  statement: string;
  evidence?: string;
  conclusion?: string;
  status: "open" | "validated" | "rejected";
  createdAt: number;
  updatedAt: number;
  sourcePrompt?: string;
  comparedLlms?: string[];
}

interface ResearchPlaybook {
  id: string;
  name: string;
  hypothesisTemplate: string;
  evidenceChecklist: string;
  conclusionTemplate: string;
  createdAt: number;
}

type TaskType = "coding" | "debug" | "research" | "documentation" | "planning" | "general";

type CompareStats = Record<TaskType, Record<string, { wins: number; helpful: number; unhelpful: number }>>;

import type { ActiveTab } from "./types";

const COMPARE_STATS_KEY = "aegis.compareStats.v1";
const COMPARE_HISTORY_KEY = "aegis.compareHistory.v1";
const PROJECT_DECISIONS_KEY = "aegis.projectDecisions.v1";
const ACTIVITY_LOG_KEY = "aegis.activityLog.v1";
const CONTEXT_VIEWS_KEY = "aegis.contextViews.v1";
const RESEARCH_HYPOTHESES_KEY = "aegis.researchHypotheses.v1";
const RESEARCH_PLAYBOOKS_KEY = "aegis.researchPlaybooks.v1";

function createMessageId() {
  return `msg-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function inferTaskType(prompt: string): TaskType {
  const text = prompt.toLowerCase();
  if (/(error|bug|stack trace|exception|crash|falla|rompe)/.test(text)) return "debug";
  if (/(investig|research|analiz|benchmark|evidencia|compar)/.test(text)) return "research";
  if (/(readme|document|docs|arquitectura|architecture|adr)/.test(text)) return "documentation";
  if (/(plan|roadmap|priori|objetivo|sprint|estrateg)/.test(text)) return "planning";
  if (/(refactor|typescript|nestjs|react|api|endpoint|implement|código|code)/.test(text)) return "coding";
  return "general";
}

function loadCompareStats(): CompareStats {
  const empty: CompareStats = {
    coding: {},
    debug: {},
    research: {},
    documentation: {},
    planning: {},
    general: {},
  };

  if (typeof window === "undefined") return empty;

  try {
    const raw = window.localStorage.getItem(COMPARE_STATS_KEY);
    if (!raw) return empty;
    const parsed = JSON.parse(raw) as Partial<CompareStats>;
    return {
      coding: parsed.coding || {},
      debug: parsed.debug || {},
      research: parsed.research || {},
      documentation: parsed.documentation || {},
      planning: parsed.planning || {},
      general: parsed.general || {},
    };
  } catch {
    return empty;
  }
}

function loadCompareHistory(): CompareHistoryEntry[] {
  if (typeof window === "undefined") return [];

  try {
    const raw = window.localStorage.getItem(COMPARE_HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as CompareHistoryEntry[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function loadProjectDecisions(): ProjectDecision[] {
  if (typeof window === "undefined") return [];

  try {
    const raw = window.localStorage.getItem(PROJECT_DECISIONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as ProjectDecision[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function loadActivityLog(): ActivityEvent[] {
  if (typeof window === "undefined") return [];

  try {
    const raw = window.localStorage.getItem(ACTIVITY_LOG_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as ActivityEvent[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function loadContextViews(): ContextView[] {
  if (typeof window === "undefined") return [];

  try {
    const raw = window.localStorage.getItem(CONTEXT_VIEWS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as ContextView[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function loadResearchHypotheses(): ResearchHypothesis[] {
  if (typeof window === "undefined") return [];

  try {
    const raw = window.localStorage.getItem(RESEARCH_HYPOTHESES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as ResearchHypothesis[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function loadResearchPlaybooks(): ResearchPlaybook[] {
  if (typeof window === "undefined") return [];

  try {
    const raw = window.localStorage.getItem(RESEARCH_PLAYBOOKS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as ResearchPlaybook[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function tokenizeText(value: string): Set<string> {
  const parts = value
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .map((part) => part.trim())
    .filter((part) => part.length >= 4);
  return new Set(parts);
}

function computeOverlapRatio(a: string, b: string): number {
  const tokensA = tokenizeText(a);
  const tokensB = tokenizeText(b);
  if (tokensA.size === 0 || tokensB.size === 0) return 0;

  let intersection = 0;
  for (const token of tokensA) {
    if (tokensB.has(token)) intersection += 1;
  }
  const union = new Set([...tokensA, ...tokensB]).size;
  return union === 0 ? 0 : intersection / union;
}

function buildResearchSynthesis(compare: CompareResult | null): string | null {
  if (!compare || compare.results.length < 2) return null;

  const successful = compare.results.filter((result) => !!result.content && !result.error);
  const failed = compare.results.filter((result) => !!result.error);

  if (successful.length === 0) {
    return "No hay evidencia suficiente: ambos modelos fallaron en esta corrida.";
  }

  if (successful.length === 1) {
    return `Síntesis rápida: ${successful[0].llm} generó respuesta y ${failed.map((f) => f.llm).join(", ")} falló.`;
  }

  const overlap = computeOverlapRatio(successful[0].content || "", successful[1].content || "");
  if (overlap >= 0.28) {
    return "Síntesis rápida: ambos modelos convergen en ideas principales; podés consolidar una única conclusión.";
  }

  return "Síntesis rápida: hay divergencia entre modelos; conviene contrastar evidencia y decidir con árbitro.";
}

function computeArbiterDecision(compare: CompareResult | null, compareStats: CompareStats): { winner: string; reason: string } | null {
  if (!compare || compare.results.length === 0) return null;

  let best = compare.results[0];
  let bestScore = Number.NEGATIVE_INFINITY;

  for (const result of compare.results) {
    const history = compareStats[compare.taskType][result.llm] || { wins: 0, helpful: 0, unhelpful: 0 };
    const historicalScore = history.wins * 2 + history.helpful - history.unhelpful;
    const speedBonus = Math.max(0, 2000 - result.durationMs) / 500;
    const responseScore = result.error ? -4 : 3;
    const total = historicalScore + speedBonus + responseScore;

    if (total > bestScore) {
      best = result;
      bestScore = total;
    }
  }

  const reason = best.error
    ? "Se selecciona por historial relativo aunque hubo error; revisar manualmente."
    : `Mejor score combinado (historial + latencia + éxito de respuesta: ${Math.round(bestScore * 10) / 10}).`;

  return { winner: best.llm, reason };
}

function AppContent() {
  const [llms, setLLMs] = useState<LLMInfo[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [showWorkspaceManager, setShowWorkspaceManager] = useState(false);
  const [showQuickSwitch, setShowQuickSwitch] = useState(false);
  const [showCommandPalette, setShowCommandPalette] = useState(false);
  const workspaceCtx = useWorkspace();
  const { activeWorkspaceId } = workspaceCtx;

  const location = useLocation();
  const navigate = useNavigate();
  const activeTab = pathToTab(location.pathname);

  // Extract deep link params from URL
  const taskIdFromUrl = location.pathname.startsWith("/tasks/") ? location.pathname.split("/")[2] : null;
  const projectIdFromUrl = location.pathname.startsWith("/projects/") ? location.pathname.split("/")[2] : null;

  const [taskPendingCount, setTaskPendingCount] = useState(0);
  const [agentPendingCount, setAgentPendingCount] = useState(0);
  const [allTasksForPalette, setAllTasksForPalette] = useState<import("./types").WorkspaceTask[]>([]);
  const [allEpicsForPalette, setAllEpicsForPalette] = useState<import("./types").Epic[]>([]);
  const [selectedLLM, setSelectedLLM] = useState("gemini");
  const [selectedModel, setSelectedModel] = useState<string>();
  const [sensitivity, setSensitivity] = useState("work");
  const [connected, setConnected] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [inputValue, setInputValue] = useState("");
  const [selectedImages, setSelectedImages] = useState<{ mediaType: string; data: string }[]>([]);
  const [comparing, setComparing] = useState(false);
  const [compareResult, setCompareResult] = useState<CompareResult | null>(null);
  const [compareStats, setCompareStats] = useState<CompareStats>(() => loadCompareStats());
  const [compareHistory, setCompareHistory] = useState<CompareHistoryEntry[]>(() => loadCompareHistory());
  const [projectDecisions, setProjectDecisions] = useState<ProjectDecision[]>(() => loadProjectDecisions());
  const [activityLog, setActivityLog] = useState<ActivityEvent[]>(() => loadActivityLog());
  const [contextMap, setContextMap] = useState<ContextMapItem[]>([]);
  const [contextViews, setContextViews] = useState<ContextView[]>(() => loadContextViews());
  const [contextSummaryNotice, setContextSummaryNotice] = useState<string | null>(null);
  const [researchHypotheses, setResearchHypotheses] = useState<ResearchHypothesis[]>(() => loadResearchHypotheses());
  const [researchPlaybooks, setResearchPlaybooks] = useState<ResearchPlaybook[]>(() => loadResearchPlaybooks());

  // Selected project for File Explorer (single)
  const [selectedProject, setSelectedProject] = useState<Project | null>(null);

  // Selected projects ID for Chat Context (multiple)
  const [chatProjectIds, setChatProjectIds] = useState<string[]>([]);

  const activeStreamRef = useRef<{
    userMessageId: string;
    llm: string;
    startedAt: number;
    finished: boolean;
    projectIds: string[];
  } | null>(null);
  const previousProjectIdsRef = useRef<string[]>([]);

  const { streaming, content, warnings, error, sessionId, stream, cancel } = useStream();

  const updateCompareStats = useCallback((updater: (prev: CompareStats) => CompareStats) => {
    setCompareStats((prev) => {
      const next = updater(prev);
      if (typeof window !== "undefined") {
        window.localStorage.setItem(COMPARE_STATS_KEY, JSON.stringify(next));
      }
      return next;
    });
  }, []);

  const adjustStat = useCallback((
    taskType: TaskType,
    llm: string,
    field: "wins" | "helpful" | "unhelpful",
    delta: number,
  ) => {
    updateCompareStats((prev) => {
      const next = { ...prev, [taskType]: { ...prev[taskType] } };
      const llmStats = next[taskType][llm] || { wins: 0, helpful: 0, unhelpful: 0 };
      llmStats[field] = Math.max(0, llmStats[field] + delta);
      next[taskType][llm] = llmStats;
      return next;
    });
  }, [updateCompareStats]);

  const updateCompareHistory = useCallback((updater: (prev: CompareHistoryEntry[]) => CompareHistoryEntry[]) => {
    setCompareHistory((prev) => {
      const next = updater(prev).slice(0, 20);
      if (typeof window !== "undefined") {
        window.localStorage.setItem(COMPARE_HISTORY_KEY, JSON.stringify(next));
      }
      return next;
    });
  }, []);

  const updateProjectDecisions = useCallback((updater: (prev: ProjectDecision[]) => ProjectDecision[]) => {
    setProjectDecisions((prev) => {
      const next = updater(prev).slice(0, 200);
      if (typeof window !== "undefined") {
        window.localStorage.setItem(PROJECT_DECISIONS_KEY, JSON.stringify(next));
      }
      return next;
    });
  }, []);

  const updateActivityLog = useCallback((updater: (prev: ActivityEvent[]) => ActivityEvent[]) => {
    setActivityLog((prev) => {
      const next = updater(prev).slice(0, 500);
      if (typeof window !== "undefined") {
        window.localStorage.setItem(ACTIVITY_LOG_KEY, JSON.stringify(next));
      }
      return next;
    });
  }, []);

  const updateContextViews = useCallback((updater: (prev: ContextView[]) => ContextView[]) => {
    setContextViews((prev) => {
      const next = updater(prev).slice(0, 30);
      if (typeof window !== "undefined") {
        window.localStorage.setItem(CONTEXT_VIEWS_KEY, JSON.stringify(next));
      }
      return next;
    });
  }, []);

  const updateResearchHypotheses = useCallback((updater: (prev: ResearchHypothesis[]) => ResearchHypothesis[]) => {
    setResearchHypotheses((prev) => {
      const next = updater(prev).slice(0, 200);
      if (typeof window !== "undefined") {
        window.localStorage.setItem(RESEARCH_HYPOTHESES_KEY, JSON.stringify(next));
      }
      return next;
    });
  }, []);

  const updateResearchPlaybooks = useCallback((updater: (prev: ResearchPlaybook[]) => ResearchPlaybook[]) => {
    setResearchPlaybooks((prev) => {
      const next = updater(prev).slice(0, 40);
      if (typeof window !== "undefined") {
        window.localStorage.setItem(RESEARCH_PLAYBOOKS_KEY, JSON.stringify(next));
      }
      return next;
    });
  }, []);

  const addActivityEvent = useCallback((event: Omit<ActivityEvent, "id" | "createdAt">) => {
    const nextEvent: ActivityEvent = {
      id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      createdAt: Date.now(),
      ...event,
    };
    updateActivityLog((prev) => [nextEvent, ...prev]);
  }, [updateActivityLog]);

  const addProjectDecision = useCallback((projectId: string, content: string) => {
    const trimmed = content.trim();
    if (!projectId || !trimmed) return;

    const decision: ProjectDecision = {
      id: `dec-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      projectId,
      content: trimmed,
      createdAt: Date.now(),
      llm: selectedLLM,
    };

    updateProjectDecisions((prev) => [decision, ...prev]);
    addActivityEvent({
      type: "decision_added",
      projectIds: [projectId],
      llm: selectedLLM,
      details: trimmed,
    });
  }, [selectedLLM, updateProjectDecisions, addActivityEvent]);

  const deleteProjectDecision = useCallback((decisionId: string) => {
    updateProjectDecisions((prev) => prev.filter((d) => d.id !== decisionId));
  }, [updateProjectDecisions]);

  // Ctrl+Shift+W: Quick workspace switch, Ctrl+K: Command palette
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.shiftKey && e.key === "W") {
        e.preventDefault();
        setShowQuickSwitch((prev) => !prev);
      }
      if (e.ctrlKey && e.key === "k") {
        e.preventDefault();
        setShowCommandPalette((prev) => !prev);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  // Check server health and load LLMs
  useEffect(() => {
    const init = async () => {
      try {
        await fetchHealth();
        setConnected(true);
        const [llmsData, projectsData] = await Promise.all([
          fetchLLMs(),
          fetchProjects(activeWorkspaceId)
        ]);
        setLLMs(llmsData);
        setProjects(projectsData);
      } catch {
        setConnected(false);
      }
    };
    init();
  }, [activeWorkspaceId]);

  // Fetch badge counts for sidebar + tasks/epics for command palette
  useEffect(() => {
    const loadCounts = async () => {
      try {
        const allTasks = await fetchTasks();
        setAllTasksForPalette(allTasks);
        setTaskPendingCount(allTasks.filter((t) => t.status === "pending").length);
      } catch { /* ignore */ }
      try {
        if (activeWorkspaceId) {
          const { count } = await fetchAgentPendingCount(activeWorkspaceId);
          setAgentPendingCount(count);
        }
      } catch { /* ignore */ }
      try {
        const epics = await fetchEpicsApi();
        setAllEpicsForPalette(epics);
      } catch { /* ignore */ }
    };
    loadCounts();
    const interval = setInterval(loadCounts, 30000);
    return () => clearInterval(interval);
  }, [activeWorkspaceId]);

  // When selectedProject changes, update chat context too if empty
  useEffect(() => {
    if (selectedProject && !chatProjectIds.includes(selectedProject.id)) {
      setChatProjectIds(prev => [...prev, selectedProject.id]);
    }
  }, [selectedProject]);

  // Build context map (project <-> tasks/files/decisions)
  useEffect(() => {
    let cancelled = false;

    const buildContextMap = async () => {
      const activeProjects = projects.filter((project) => chatProjectIds.includes(project.id));
      if (activeProjects.length === 0) {
        setContextMap([]);
        return;
      }

      const tasks = await fetchTasks().catch(() => []);

      const rows = await Promise.all(activeProjects.map(async (project) => {
        const decisions = projectDecisions.filter((decision) => decision.projectId === project.id).length;
        const relatedTasks = tasks.filter((task) =>
          typeof task.category === "string" && task.category.toLowerCase().includes(project.name.toLowerCase())
        ).length;
        const filesRoot = await listProjectFiles(project.path, "").then((files) => files.length).catch(() => 0);

        return {
          projectId: project.id,
          projectName: project.name,
          decisions,
          tasks: relatedTasks,
          filesRoot,
        } satisfies ContextMapItem;
      }));

      if (!cancelled) {
        setContextMap(rows);
      }
    };

    buildContextMap();
    return () => {
      cancelled = true;
    };
  }, [projects, chatProjectIds, projectDecisions]);

  // Auto-summary when context project selection changes
  useEffect(() => {
    const previous = previousProjectIdsRef.current;
    const changed =
      previous.length !== chatProjectIds.length ||
      previous.some((projectId) => !chatProjectIds.includes(projectId));

    if (!changed) return;

    previousProjectIdsRef.current = [...chatProjectIds];

    if (chatProjectIds.length === 0) {
      setContextSummaryNotice("Contexto vacío: no hay proyectos activos.");
      return;
    }

    const activeProjects = projects.filter((project) => chatProjectIds.includes(project.id));
    const projectNames = activeProjects.map((project) => project.name).join(", ");
    const decisions = contextMap.reduce((acc, row) => acc + row.decisions, 0);
    const tasks = contextMap.reduce((acc, row) => acc + row.tasks, 0);
    const files = contextMap.reduce((acc, row) => acc + row.filesRoot, 0);

    setContextSummaryNotice(
      `Contexto actualizado: ${projectNames}. Decisiones: ${decisions}, tareas relacionadas: ${tasks}, archivos raíz: ${files}.`
    );
  }, [chatProjectIds, projects, contextMap]);


  // When streaming finishes, add the complete response to messages + attempts metadata
  useEffect(() => {
    if (!streaming && content && activeStreamRef.current && !activeStreamRef.current.finished) {
      const current = activeStreamRef.current;
      const durationMs = Math.round(performance.now() - current.startedAt);

      setMessages((prev) => {
        const next = prev.map((message) => {
          if (message.id !== current.userMessageId || message.role !== "user") return message;
          return {
            ...message,
            attempts: [
              ...(message.attempts || []),
              { llm: current.llm, durationMs, success: true },
            ],
          };
        });

        return [
          ...next,
          {
            id: createMessageId(),
            role: "assistant",
            content,
            createdAt: Date.now(),
            modelUsed: current.llm,
            durationMs,
          },
        ];
      });

      addActivityEvent({
        type: "response_ok",
        projectIds: current.projectIds,
        llm: current.llm,
        durationMs,
      });

      activeStreamRef.current = { ...current, finished: true };
    }
  }, [streaming, content, addActivityEvent]);

  // If stream fails, record failed attempt on the originating user message
  useEffect(() => {
    if (!error || !activeStreamRef.current || activeStreamRef.current.finished) return;

    const current = activeStreamRef.current;
    const durationMs = Math.round(performance.now() - current.startedAt);
    setMessages((prev) =>
      prev.map((message) => {
        if (message.id !== current.userMessageId || message.role !== "user") return message;
        return {
          ...message,
          attempts: [
            ...(message.attempts || []),
            { llm: current.llm, durationMs, success: false, error },
          ],
        };
      })
    );
    addActivityEvent({
      type: "response_error",
      projectIds: current.projectIds,
      llm: current.llm,
      durationMs,
      details: error,
    });
    activeStreamRef.current = { ...current, finished: true };
  }, [error, addActivityEvent]);

  const runStreamForUserMessage = useCallback((params: {
    userMessageId: string;
    llm: string;
    model?: string;
    message: string;
    images?: { mediaType: string; data: string }[];
  }) => {
    activeStreamRef.current = {
      userMessageId: params.userMessageId,
      llm: params.llm,
      startedAt: performance.now(),
      finished: false,
      projectIds: [...chatProjectIds],
    };

    stream({
      llm: params.llm,
      message: params.message,
      sensitivity,
      sessionId: sessionId ?? undefined,
      model: params.model,
      images: params.images,
      projectIds: chatProjectIds,
      projectId: selectedProject?.id,
    });
  }, [stream, sensitivity, sessionId, chatProjectIds, selectedProject]);

  const handleSend = useCallback(() => {
    const msg = inputValue.trim();
    if ((!msg && selectedImages.length === 0) || streaming) return;

    const userMessageId = createMessageId();
    setMessages((prev) => [...prev, {
      id: userMessageId,
      role: "user",
      content: msg,
      images: selectedImages,
      createdAt: Date.now(),
      attempts: [],
    }]);
    setInputValue("");
    const imagesToSend = [...selectedImages];
    setSelectedImages([]);

    addActivityEvent({
      type: "prompt_sent",
      projectIds: [...chatProjectIds],
      llm: selectedLLM,
      details: msg,
    });

    runStreamForUserMessage({
      userMessageId,
      llm: selectedLLM,
      model: selectedModel,
      message: msg,
      images: imagesToSend,
    });
  }, [inputValue, selectedImages, streaming, selectedLLM, selectedModel, runStreamForUserMessage, chatProjectIds, addActivityEvent]);

  const retryFromLastUser = useCallback((llmOverride?: string) => {
    if (streaming || messages.length === 0) return;

    let lastUserMsgIndex = messages.length - 1;
    while (lastUserMsgIndex >= 0 && messages[lastUserMsgIndex].role !== "user") {
      lastUserMsgIndex--;
    }

    if (lastUserMsgIndex === -1) return;

    const lastUserMsg = messages[lastUserMsgIndex];
    const targetLLM = llmOverride ?? selectedLLM;
    const targetModel = llmOverride && llmOverride !== selectedLLM ? undefined : selectedModel;

    if (llmOverride && llmOverride !== selectedLLM) {
      setSelectedLLM(llmOverride);
      setSelectedModel(undefined);
    }

    setMessages((prev) => prev.slice(0, lastUserMsgIndex + 1));

    runStreamForUserMessage({
      userMessageId: lastUserMsg.id,
      llm: targetLLM,
      model: targetModel,
      message: lastUserMsg.content,
      images: lastUserMsg.images,
    });
  }, [messages, streaming, selectedLLM, selectedModel, runStreamForUserMessage]);

  const handleRetry = useCallback(() => {
    retryFromLastUser();
  }, [retryFromLastUser]);

  const handleRetryWithLLM = useCallback((llm: string) => {
    retryFromLastUser(llm);
  }, [retryFromLastUser]);

  const handleRerunLastPrompt = useCallback(() => {
    if (streaming || messages.length === 0) return;

    let lastUserMsgIndex = messages.length - 1;
    while (lastUserMsgIndex >= 0 && messages[lastUserMsgIndex].role !== "user") {
      lastUserMsgIndex--;
    }

    if (lastUserMsgIndex === -1) return;

    const lastUserMsg = messages[lastUserMsgIndex];
    const userMessageId = createMessageId();

    setMessages((prev) => [
      ...prev,
      {
        id: userMessageId,
        role: "user",
        content: lastUserMsg.content,
        images: lastUserMsg.images,
        createdAt: Date.now(),
        attempts: [],
      },
    ]);

    runStreamForUserMessage({
      userMessageId,
      llm: selectedLLM,
      model: selectedModel,
      message: lastUserMsg.content,
      images: lastUserMsg.images,
    });
  }, [messages, streaming, selectedLLM, selectedModel, runStreamForUserMessage]);

  const handleEdit = useCallback((content: string) => {
    setInputValue(content);
  }, []);

  const handleOpenProject = (project: Project) => {
    setSelectedProject(project);
    navigate(`/projects/${project.id}`);
  };

  const handleCompareModels = useCallback(async (llmA: string, llmB: string, promptOverride?: string) => {
    if (comparing || streaming) return;

    let prompt = promptOverride?.trim() || inputValue.trim();
    let imagesForCompare = selectedImages;

    if (!prompt && selectedImages.length === 0) {
      let lastUserMsgIndex = messages.length - 1;
      while (lastUserMsgIndex >= 0 && messages[lastUserMsgIndex].role !== "user") {
        lastUserMsgIndex--;
      }
      if (lastUserMsgIndex >= 0) {
        prompt = messages[lastUserMsgIndex].content;
        imagesForCompare = messages[lastUserMsgIndex].images || [];
      }
    }

    if (!prompt && imagesForCompare.length === 0) return;

    if (promptOverride) {
      imagesForCompare = [];
    }

    setComparing(true);
    setCompareResult(null);

    const baseReq = {
      message: prompt,
      sensitivity,
      projectIds: chatProjectIds,
      projectId: selectedProject?.id,
      images: imagesForCompare.length > 0 ? imagesForCompare : undefined,
    };

    const runOne = async (llm: string): Promise<CompareResultItem> => {
      const startedAt = performance.now();
      try {
        const response = await sendBriefing({ ...baseReq, llm });
        return {
          llm,
          content: response.content,
          durationMs: Math.round(performance.now() - startedAt),
        };
      } catch (err) {
        return {
          llm,
          error: err instanceof Error ? err.message : String(err),
          durationMs: Math.round(performance.now() - startedAt),
        };
      }
    };

    const results = await Promise.all([runOne(llmA), runOne(llmB)]);
    const taskType = inferTaskType(prompt);

    const compareId = `cmp-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const newResult: CompareResult = {
      id: compareId,
      prompt,
      createdAt: Date.now(),
      taskType,
      results,
    };

    setCompareResult(newResult);
    updateCompareHistory((prev) => [newResult, ...prev]);
    addActivityEvent({
      type: "compare_run",
      projectIds: [...chatProjectIds],
      details: `${llmA} vs ${llmB}`,
    });
    setComparing(false);
  }, [comparing, streaming, inputValue, selectedImages, messages, sensitivity, chatProjectIds, selectedProject, updateCompareHistory, addActivityEvent]);

  const handleRepeatComparisonFromHistory = useCallback((entryId: string) => {
    const entry = compareHistory.find((item) => item.id === entryId);
    if (!entry || entry.results.length < 2) return;

    const llmA = entry.results[0].llm;
    const llmB = entry.results[1].llm;
    handleCompareModels(llmA, llmB, entry.prompt);
  }, [compareHistory, handleCompareModels]);

  const handleUseWinnerModel = useCallback((llm: string) => {
    setSelectedLLM(llm);
    setSelectedModel(undefined);
  }, []);

  const saveContextView = useCallback((name: string) => {
    const trimmed = name.trim();
    if (!trimmed) return;

    const view: ContextView = {
      id: `view-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      name: trimmed,
      projectIds: [...chatProjectIds],
      llm: selectedLLM,
      model: selectedModel,
      sensitivity,
      createdAt: Date.now(),
    };

    updateContextViews((prev) => [view, ...prev]);
  }, [chatProjectIds, selectedLLM, selectedModel, sensitivity, updateContextViews]);

  const applyContextView = useCallback((viewId: string) => {
    const view = contextViews.find((item) => item.id === viewId);
    if (!view) return;

    setChatProjectIds(view.projectIds);
    setSelectedLLM(view.llm);
    setSelectedModel(view.model);
    setSensitivity(view.sensitivity);
    setContextSummaryNotice(`Vista aplicada: ${view.name}`);
  }, [contextViews]);

  const deleteContextView = useCallback((viewId: string) => {
    updateContextViews((prev) => prev.filter((view) => view.id !== viewId));
  }, [updateContextViews]);

  const addResearchHypothesis = useCallback((statement: string, sourcePrompt?: string, comparedLlms?: string[]) => {
    const normalized = statement.trim();
    if (!normalized) return;

    const projectIds = chatProjectIds.length > 0
      ? [...chatProjectIds]
      : selectedProject?.id
        ? [selectedProject.id]
        : [];

    const hypothesis: ResearchHypothesis = {
      id: `hyp-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      projectIds,
      statement: normalized,
      status: "open",
      createdAt: Date.now(),
      updatedAt: Date.now(),
      sourcePrompt,
      comparedLlms,
    };

    updateResearchHypotheses((prev) => [hypothesis, ...prev]);
  }, [chatProjectIds, selectedProject, updateResearchHypotheses]);

  const captureHypothesisFromCompare = useCallback(() => {
    if (!compareResult) return;
    addResearchHypothesis(compareResult.prompt, compareResult.prompt, compareResult.results.map((result) => result.llm));
  }, [compareResult, addResearchHypothesis]);

  const updateResearchHypothesis = useCallback((hypothesisId: string, patch: Partial<ResearchHypothesis>) => {
    updateResearchHypotheses((prev) => prev.map((item) => {
      if (item.id !== hypothesisId) return item;
      return {
        ...item,
        ...patch,
        id: item.id,
        createdAt: item.createdAt,
        updatedAt: Date.now(),
      };
    }));
  }, [updateResearchHypotheses]);

  const deleteResearchHypothesis = useCallback((hypothesisId: string) => {
    updateResearchHypotheses((prev) => prev.filter((item) => item.id !== hypothesisId));
  }, [updateResearchHypotheses]);

  const saveResearchPlaybook = useCallback((payload: {
    name: string;
    hypothesisTemplate: string;
    evidenceChecklist: string;
    conclusionTemplate: string;
  }) => {
    const name = payload.name.trim();
    if (!name) return;

    const playbook: ResearchPlaybook = {
      id: `pb-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      name,
      hypothesisTemplate: payload.hypothesisTemplate.trim(),
      evidenceChecklist: payload.evidenceChecklist.trim(),
      conclusionTemplate: payload.conclusionTemplate.trim(),
      createdAt: Date.now(),
    };

    updateResearchPlaybooks((prev) => [playbook, ...prev]);
  }, [updateResearchPlaybooks]);

  const deleteResearchPlaybook = useCallback((playbookId: string) => {
    updateResearchPlaybooks((prev) => prev.filter((item) => item.id !== playbookId));
  }, [updateResearchPlaybooks]);

  const applyResearchPlaybook = useCallback((playbookId: string) => {
    const playbook = researchPlaybooks.find((item) => item.id === playbookId);
    if (!playbook) return;

    const template = [
      `Hipótesis: ${playbook.hypothesisTemplate || ""}`,
      `Evidencia a recolectar: ${playbook.evidenceChecklist || ""}`,
      `Conclusión esperada: ${playbook.conclusionTemplate || ""}`,
    ].join("\n");

    setInputValue((prev) => (prev.trim() ? `${prev.trim()}\n\n${template}` : template));
  }, [researchPlaybooks]);

  const handleCompareFeedback = useCallback((llm: string, feedback: "helpful" | "unhelpful") => {
    if (!compareResult) return;

    const existing = compareResult.results.find((r) => r.llm === llm)?.feedback;
    if (existing === feedback) return;

    if (existing === "helpful") adjustStat(compareResult.taskType, llm, "helpful", -1);
    if (existing === "unhelpful") adjustStat(compareResult.taskType, llm, "unhelpful", -1);
    adjustStat(compareResult.taskType, llm, feedback, 1);

    const nextResult: CompareResult = {
      ...compareResult,
      results: compareResult.results.map((result) =>
        result.llm === llm ? { ...result, feedback } : result
      ),
    };

    setCompareResult(nextResult);
    updateCompareHistory((prev) =>
      prev.map((entry) => (entry.id === nextResult.id ? nextResult : entry))
    );
  }, [compareResult, adjustStat, updateCompareHistory]);

  const handleCompareWinner = useCallback((llm: string) => {
    if (!compareResult) return;
    if (compareResult.winnerLLM === llm) return;

    if (compareResult.winnerLLM) {
      adjustStat(compareResult.taskType, compareResult.winnerLLM, "wins", -1);
    }
    adjustStat(compareResult.taskType, llm, "wins", 1);

    const nextResult: CompareResult = { ...compareResult, winnerLLM: llm };
    setCompareResult(nextResult);
    updateCompareHistory((prev) =>
      prev.map((entry) => (entry.id === nextResult.id ? nextResult : entry))
    );
  }, [compareResult, adjustStat, updateCompareHistory]);

  const recommendationContext = useMemo(() => {
    const currentPrompt = inputValue.trim() || [...messages].reverse().find((m) => m.role === "user")?.content || "";
    const taskType = inferTaskType(currentPrompt);

    const candidates = llms.map((l) => l.name).filter((name) => name !== selectedLLM);
    let bestLLM: string | undefined;
    let bestScore = 0;

    for (const llmName of candidates) {
      const stats = compareStats[taskType][llmName];
      if (!stats) continue;
      const score = stats.wins * 3 + stats.helpful - stats.unhelpful;
      if (score > bestScore) {
        bestScore = score;
        bestLLM = llmName;
      }
    }

    return {
      taskType,
      recommendedLLM: bestScore > 0 ? bestLLM : undefined,
    };
  }, [inputValue, messages, llms, selectedLLM, compareStats]);

  const researchSynthesis = useMemo(() => buildResearchSynthesis(compareResult), [compareResult]);
  const arbiterDecision = useMemo(() => computeArbiterDecision(compareResult, compareStats), [compareResult, compareStats]);

  const clearCompareResult = useCallback(() => {
    setCompareResult(null);
  }, []);

  return (
    <ConfigProvider theme={{ ...theme, algorithm: antTheme.darkAlgorithm }}>
      <Layout style={{ height: "100vh", background: "#0a0a0a" }}>
        <Header connected={connected} />
        <div style={{ display: "flex", flex: 1, overflow: "hidden", background: "#0a0a0a" }}>
          {/* Sidebar Rail + Flyout */}
          <Sidebar
            taskPendingCount={taskPendingCount}
            agentPendingCount={agentPendingCount}
            projects={projects}
            tasks={allTasksForPalette}
            epics={allEpicsForPalette}
          />

          {/* Content Area — routed by location */}
          <div style={{ flex: 1, overflow: "auto", background: "#0a0a0a" }}>
            {activeTab === "chat" ? (
              <ChatPanel
                messages={messages}
                streamingContent={content}
                streaming={streaming}
                warnings={warnings}
                error={error}
                inputValue={inputValue}
                onInputChange={setInputValue}
                selectedImages={selectedImages}
                onSelectImages={setSelectedImages}
                onSend={handleSend}
                onCancel={cancel}
                onRetry={handleRetry}
                onRetryWithLLM={handleRetryWithLLM}
                onRerunLastPrompt={handleRerunLastPrompt}
                onCompareModels={handleCompareModels}
                comparing={comparing}
                compareResult={compareResult}
                compareHistory={compareHistory}
                projectDecisions={projectDecisions}
                activityLog={activityLog}
                contextMap={contextMap}
                contextViews={contextViews}
                contextSummaryNotice={contextSummaryNotice}
                researchHypotheses={researchHypotheses}
                researchPlaybooks={researchPlaybooks}
                researchSynthesis={researchSynthesis}
                arbiterDecision={arbiterDecision}
                recommendedCompareLLM={recommendationContext.recommendedLLM}
                recommendedTaskType={recommendationContext.taskType}
                onCompareFeedback={handleCompareFeedback}
                onCompareWinner={handleCompareWinner}
                onRepeatComparisonFromHistory={handleRepeatComparisonFromHistory}
                onUseWinnerModel={handleUseWinnerModel}
                onAddProjectDecision={addProjectDecision}
                onDeleteProjectDecision={deleteProjectDecision}
                onSaveContextView={saveContextView}
                onApplyContextView={applyContextView}
                onDeleteContextView={deleteContextView}
                onAddResearchHypothesis={addResearchHypothesis}
                onCaptureHypothesisFromCompare={captureHypothesisFromCompare}
                onUpdateResearchHypothesis={updateResearchHypothesis}
                onDeleteResearchHypothesis={deleteResearchHypothesis}
                onSaveResearchPlaybook={saveResearchPlaybook}
                onDeleteResearchPlaybook={deleteResearchPlaybook}
                onApplyResearchPlaybook={applyResearchPlaybook}
                onApplyArbiterWinner={(llm) => {
                  setSelectedLLM(llm);
                  setSelectedModel(undefined);
                }}
                onDismissContextSummary={() => setContextSummaryNotice(null)}
                onClearCompare={clearCompareResult}
                onEdit={handleEdit}
                llms={llms}
                selectedLLM={selectedLLM}
                onSelectLLM={(llm: string) => { setSelectedLLM(llm); setSelectedModel(undefined); }}
                selectedModel={selectedModel}
                onSelectModel={setSelectedModel}
                sensitivity={sensitivity}
                onChangeSensitivity={setSensitivity}
                projects={projects}
                selectedProjectIds={chatProjectIds}
                onChangeProjectIds={setChatProjectIds}
              />
            ) : activeTab === "tasks" ? (
              <WorkspacePanel
                projects={projects}
                llms={llms}
                selectedLLM={selectedLLM}
                sensitivity={sensitivity}
                openTaskId={taskIdFromUrl}
                onClearOpenTaskId={() => navigate("/tasks")}
              />
            ) : activeTab === "projects" ? (
              selectedProject || projectIdFromUrl ? (
                <FileExplorer
                  project={selectedProject || projects.find(p => p.id === projectIdFromUrl) || projects[0]}
                  onClose={() => { setSelectedProject(null); navigate("/projects"); }}
                />
              ) : (
                <ProjectList onOpenProject={(p) => { setSelectedProject(p); navigate(`/projects/${p.id}`); }} />
              )
            ) : activeTab === "ide" ? (
              <IdePanel projects={projects} />
            ) : activeTab === "dashboard" ? (
              <Dashboard onOpenProject={handleOpenProject} />
            ) : activeTab === "connectors" ? (
              <ConnectorList />
            ) : activeTab === "agents" ? (
              <AgentPanel />
            ) : (
              <ConfigPanel
                llms={llms}
                selectedLLM={selectedLLM}
                onSelectLLM={setSelectedLLM}
                sensitivity={sensitivity}
                onChangeSensitivity={setSensitivity}
              />
            )}
          </div>
        </div>
        <WorkspaceManager open={showWorkspaceManager} onClose={() => setShowWorkspaceManager(false)} />
        <WorkspaceQuickSwitch open={showQuickSwitch} onClose={() => setShowQuickSwitch(false)} />
        <CommandPalette
          open={showCommandPalette}
          onClose={() => setShowCommandPalette(false)}
          tasks={allTasksForPalette}
          epics={allEpicsForPalette}
          projects={projects}
          workspaces={workspaceCtx.workspaces}
          onSelectTask={(task) => navigate(`/tasks/${task.id}`)}
          onSelectEpic={() => navigate("/tasks")}
          onNavigate={(tab) => navigate(`/${tab}`)}
          onCreateTask={() => navigate("/tasks")}
          onCreateEpic={() => navigate("/tasks")}
          onSwitchWorkspace={workspaceCtx.switchWorkspace}
        />
      </Layout>
    </ConfigProvider>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <WorkspaceProvider>
        <AppContent />
      </WorkspaceProvider>
    </BrowserRouter>
  );
}
