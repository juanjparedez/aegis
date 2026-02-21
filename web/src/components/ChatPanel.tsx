import { useRef, useEffect, ChangeEvent, useState } from "react";
import { Input, Button, Space, Row, Col, Typography, Image, Select, Dropdown, Tooltip, Tag } from "antd";
import {
  SendOutlined,
  StopOutlined,
  PaperClipOutlined,
  CloseCircleFilled,
  SettingOutlined,
  ToolOutlined,
  CheckOutlined,
  SwapOutlined,
  BookOutlined,
  HistoryOutlined,
  NodeIndexOutlined,
  SaveOutlined,
  ExperimentOutlined,
  FileTextOutlined,
  RedoOutlined,
  BulbOutlined,
} from "@ant-design/icons";
import { MessageBubble } from "./MessageBubble";
import { SecurityBadge } from "./SecurityBadge";
import { LLMSelector } from "./LLMSelector";
import { ModelSelector } from "./ModelSelector";
import { SensitivityPicker } from "./SensitivityPicker";
import type { LLMInfo, Project } from "../services/api";

const WINNER_NOTICE_HIDDEN_KEY = "aegis.winnerNotice.hidden.v1";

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
  taskType: string;
  winnerLLM?: string;
  results: CompareResultItem[];
}

interface CompareHistoryEntry {
  id: string;
  prompt: string;
  createdAt: number;
  taskType: string;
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

interface ChatPanelProps {
  messages: Message[];
  streamingContent: string;
  streaming: boolean;
  warnings: string[];
  error: string | null;
  inputValue: string;
  onInputChange: (value: string) => void;
  selectedImages: { mediaType: string; data: string }[];
  onSelectImages: (images: { mediaType: string; data: string }[]) => void;
  onSend: () => void;
  onCancel: () => void;
  onRetry: () => void;
  onRetryWithLLM: (llm: string) => void;
  onRerunLastPrompt: () => void;
  onCompareModels: (llmA: string, llmB: string, promptOverride?: string) => void;
  comparing: boolean;
  compareResult: CompareResult | null;
  compareHistory: CompareHistoryEntry[];
  projectDecisions: ProjectDecision[];
  activityLog: ActivityEvent[];
  contextMap: ContextMapItem[];
  contextViews: ContextView[];
  contextSummaryNotice: string | null;
  researchHypotheses: ResearchHypothesis[];
  researchPlaybooks: ResearchPlaybook[];
  researchSynthesis: string | null;
  arbiterDecision: { winner: string; reason: string } | null;
  recommendedCompareLLM?: string;
  recommendedTaskType: string;
  onCompareFeedback: (llm: string, feedback: "helpful" | "unhelpful") => void;
  onCompareWinner: (llm: string) => void;
  onRepeatComparisonFromHistory: (entryId: string) => void;
  onUseWinnerModel: (llm: string) => void;
  onAddProjectDecision: (projectId: string, content: string) => void;
  onDeleteProjectDecision: (decisionId: string) => void;
  onSaveContextView: (name: string) => void;
  onApplyContextView: (viewId: string) => void;
  onDeleteContextView: (viewId: string) => void;
  onAddResearchHypothesis: (statement: string, sourcePrompt?: string, comparedLlms?: string[]) => void;
  onCaptureHypothesisFromCompare: () => void;
  onUpdateResearchHypothesis: (hypothesisId: string, patch: Partial<ResearchHypothesis>) => void;
  onDeleteResearchHypothesis: (hypothesisId: string) => void;
  onSaveResearchPlaybook: (payload: {
    name: string;
    hypothesisTemplate: string;
    evidenceChecklist: string;
    conclusionTemplate: string;
  }) => void;
  onDeleteResearchPlaybook: (playbookId: string) => void;
  onApplyResearchPlaybook: (playbookId: string) => void;
  onApplyArbiterWinner: (llm: string) => void;
  onDismissContextSummary: () => void;
  onClearCompare: () => void;
  onEdit: (content: string) => void;
  llms: LLMInfo[];
  selectedLLM: string;
  onSelectLLM: (llm: string) => void;
  selectedModel?: string;
  onSelectModel?: (model: string) => void;
  sensitivity: string;
  onChangeSensitivity: (sensitivity: string) => void;
  // Project Context
  projects: Project[];
  selectedProjectIds: string[];
  onChangeProjectIds: (ids: string[]) => void;
}

export function ChatPanel({
  messages,
  streamingContent,
  streaming,
  warnings,
  error,
  inputValue,
  onInputChange,
  selectedImages,
  onSelectImages,
  onSend,
  onCancel,
  onRetry,
  onRetryWithLLM,
  onRerunLastPrompt,
  onCompareModels,
  comparing,
  compareResult,
  compareHistory,
  projectDecisions,
  activityLog,
  contextMap,
  contextViews,
  contextSummaryNotice,
  researchHypotheses,
  researchPlaybooks,
  researchSynthesis,
  arbiterDecision,
  recommendedCompareLLM,
  recommendedTaskType,
  onCompareFeedback,
  onCompareWinner,
  onRepeatComparisonFromHistory,
  onUseWinnerModel,
  onAddProjectDecision,
  onDeleteProjectDecision,
  onSaveContextView,
  onApplyContextView,
  onDeleteContextView,
  onAddResearchHypothesis,
  onCaptureHypothesisFromCompare,
  onUpdateResearchHypothesis,
  onDeleteResearchHypothesis,
  onSaveResearchPlaybook,
  onDeleteResearchPlaybook,
  onApplyResearchPlaybook,
  onApplyArbiterWinner,
  onDismissContextSummary,
  onClearCompare,
  onEdit,
  llms,
  selectedLLM,
  onSelectLLM,
  selectedModel,
  onSelectModel,
  sensitivity,
  onChangeSensitivity,
  projects,
  selectedProjectIds,
  onChangeProjectIds,
}: ChatPanelProps) {
  const bottomRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [retryLLM, setRetryLLM] = useState<string>();
  const [compareLLMA, setCompareLLMA] = useState<string>();
  const [compareLLMB, setCompareLLMB] = useState<string>();
  const [showCompareSection, setShowCompareSection] = useState(false);
  const [showDecisionSection, setShowDecisionSection] = useState(false);
  const [showChangesSection, setShowChangesSection] = useState(false);
  const [showContextMapSection, setShowContextMapSection] = useState(false);
  const [showContextViewsSection, setShowContextViewsSection] = useState(false);
  const [showResearchSection, setShowResearchSection] = useState(false);
  const [showPlaybooksSection, setShowPlaybooksSection] = useState(false);
  const [showConfig, setShowConfig] = useState(false);
  const [winnerNotice, setWinnerNotice] = useState<{ llm: string; taskType: string } | null>(null);
  const [hideWinnerNotice, setHideWinnerNotice] = useState(false);
  const [decisionContent, setDecisionContent] = useState("");
  const [decisionProjectId, setDecisionProjectId] = useState<string>();
  const [contextViewName, setContextViewName] = useState("");
  const [hypothesisDraft, setHypothesisDraft] = useState("");
  const [playbookName, setPlaybookName] = useState("");
  const [playbookHypothesis, setPlaybookHypothesis] = useState("");
  const [playbookEvidence, setPlaybookEvidence] = useState("");
  const [playbookConclusion, setPlaybookConclusion] = useState("");
  const [inputFocused, setInputFocused] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    setHideWinnerNotice(window.localStorage.getItem(WINNER_NOTICE_HIDDEN_KEY) === "1");
  }, []);

  useEffect(() => {
    const fallbackLLM = llms.find((l) => l.name !== selectedLLM)?.name;
    setRetryLLM(fallbackLLM);
  }, [llms, selectedLLM]);

  useEffect(() => {
    const defaultA = selectedLLM;
    const defaultB = (recommendedCompareLLM && recommendedCompareLLM !== defaultA)
      ? recommendedCompareLLM
      : llms.find((l) => l.name !== defaultA)?.name;
    setCompareLLMA(defaultA);
    setCompareLLMB(defaultB);
  }, [llms, selectedLLM, recommendedCompareLLM]);

  useEffect(() => {
    const fallbackProject = selectedProjectIds[0];
    setDecisionProjectId(fallbackProject);
  }, [selectedProjectIds]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, streamingContent, selectedImages]);

  useEffect(() => {
    if (!winnerNotice) return;
    const timer = setTimeout(() => {
      setWinnerNotice(null);
    }, 6000);
    return () => clearTimeout(timer);
  }, [winnerNotice]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      onSend();
    }
  };

  const handlePaste = (e: React.ClipboardEvent) => {
    const items = e.clipboardData.items;
    for (let i = 0; i < items.length; i++) {
      if (items[i].type.indexOf("image") !== -1) {
        e.preventDefault();
        const file = items[i].getAsFile();
        if (file) {
          const reader = new FileReader();
          reader.onload = (ev) => {
            const result = ev.target?.result as string;
            const [meta, data] = result.split(",");
            const mediaType = meta.split(":")[1].split(";")[0];
            onSelectImages([...selectedImages, { mediaType, data }]);
          };
          reader.readAsDataURL(file);
        }
      }
    }
  };

  const handleFileSelect = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      const reader = new FileReader();
      reader.onload = (ev) => {
        const result = ev.target?.result as string;
        const [meta, data] = result.split(",");
        const mediaType = meta.split(":")[1].split(";")[0];
        onSelectImages([...selectedImages, { mediaType, data }]);
      };
      reader.readAsDataURL(file);
    }
    e.target.value = "";
  };

  const handleRemoveImage = (index: number) => {
    const newImages = [...selectedImages];
    newImages.splice(index, 1);
    onSelectImages(newImages);
  };

  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  const startTs = startOfToday.getTime();

  const inContext = (event: ActivityEvent) =>
    selectedProjectIds.length === 0 || event.projectIds.some((projectId) => selectedProjectIds.includes(projectId));

  const todayEvents = activityLog
    .filter((event) => event.createdAt >= startTs)
    .filter(inContext)
    .slice(0, 30);

  const todaySummary = {
    prompts: todayEvents.filter((event) => event.type === "prompt_sent").length,
    ok: todayEvents.filter((event) => event.type === "response_ok").length,
    errors: todayEvents.filter((event) => event.type === "response_error").length,
    compares: todayEvents.filter((event) => event.type === "compare_run").length,
    decisions: todayEvents.filter((event) => event.type === "decision_added").length,
  };

  // Active tools count for badge
  const activeToolsCount = [showCompareSection, showDecisionSection, showChangesSection, showContextMapSection, showContextViewsSection, showResearchSection, showPlaybooksSection].filter(Boolean).length;

  const toolsMenuItems = [
    {
      key: "compare",
      icon: showCompareSection ? <CheckOutlined style={{ color: "#1668dc" }} /> : <SwapOutlined />,
      label: "Comparador A/B",
      onClick: () => setShowCompareSection((v) => !v),
    },
    {
      key: "decisions",
      icon: showDecisionSection ? <CheckOutlined style={{ color: "#1668dc" }} /> : <BookOutlined />,
      label: "Memoria decisiones",
      onClick: () => setShowDecisionSection((v) => !v),
    },
    {
      key: "changes",
      icon: showChangesSection ? <CheckOutlined style={{ color: "#1668dc" }} /> : <HistoryOutlined />,
      label: "What changed today",
      onClick: () => setShowChangesSection((v) => !v),
    },
    {
      key: "contextmap",
      icon: showContextMapSection ? <CheckOutlined style={{ color: "#1668dc" }} /> : <NodeIndexOutlined />,
      label: "Mapa contexto",
      onClick: () => setShowContextMapSection((v) => !v),
    },
    {
      key: "contextviews",
      icon: showContextViewsSection ? <CheckOutlined style={{ color: "#1668dc" }} /> : <SaveOutlined />,
      label: "Vistas contexto",
      onClick: () => setShowContextViewsSection((v) => !v),
    },
    {
      key: "research",
      icon: showResearchSection ? <CheckOutlined style={{ color: "#1668dc" }} /> : <ExperimentOutlined />,
      label: "Pipeline investigaci\u00f3n",
      onClick: () => setShowResearchSection((v) => !v),
    },
    {
      key: "playbooks",
      icon: showPlaybooksSection ? <CheckOutlined style={{ color: "#1668dc" }} /> : <FileTextOutlined />,
      label: "Playbooks",
      onClick: () => setShowPlaybooksSection((v) => !v),
    },
    { type: "divider" as const },
    {
      key: "rerun",
      icon: <RedoOutlined />,
      label: "Re-ejecutar \u00faltimo",
      onClick: onRerunLastPrompt,
    },
    ...(hideWinnerNotice ? [{
      key: "winner-notice",
      icon: <BulbOutlined />,
      label: "Activar aviso ganador",
      onClick: () => {
        setHideWinnerNotice(false);
        if (typeof window !== "undefined") {
          window.localStorage.setItem(WINNER_NOTICE_HIDDEN_KEY, "0");
        }
      },
    }] : []),
  ];

  const hasMessages = messages.length > 0 || (streaming && streamingContent);

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%" }}>
      {/* Compact Header */}
      <div style={{ padding: "10px 24px", borderBottom: "1px solid #1f1f1f" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          {/* Left: Title + Tools dropdown */}
          <Space size={12}>
            <Typography.Text style={{ color: "#e5e5e5", fontSize: 15, fontWeight: 500 }}>Chat</Typography.Text>
            <Dropdown menu={{ items: toolsMenuItems }} trigger={["click"]} placement="bottomLeft">
              <Button
                size="small"
                type="text"
                icon={<ToolOutlined />}
                style={{ color: "#8c8c8c", fontSize: 12 }}
              >
                Herramientas{activeToolsCount > 0 ? ` (${activeToolsCount})` : ""}
              </Button>
            </Dropdown>
          </Space>

          {/* Right: LLM badge + config toggle */}
          <Space size={8}>
            <Tag
              color="default"
              style={{ margin: 0, fontSize: 11, color: "#a3a3a3", background: "#1f1f1f", border: "1px solid #303030", cursor: "pointer" }}
              onClick={() => setShowConfig((v) => !v)}
            >
              {selectedLLM} &middot; {sensitivity}
            </Tag>
            <Tooltip title="Configuraci\u00f3n del chat">
              <Button
                size="small"
                type="text"
                icon={<SettingOutlined style={{ color: showConfig ? "#1668dc" : "#8c8c8c" }} />}
                onClick={() => setShowConfig((v) => !v)}
              />
            </Tooltip>
          </Space>
        </div>

        {/* Collapsible config panel */}
        <div
          className={`config-panel ${showConfig ? "expanded" : "collapsed"}`}
          style={{ paddingTop: showConfig ? 10 : 0, paddingBottom: showConfig ? 2 : 0 }}
        >
          <Space wrap size={12}>
            <Space size={6}>
              <Typography.Text style={{ color: "#595959", fontSize: 12 }}>Contexto:</Typography.Text>
              <Select
                mode="multiple"
                allowClear
                placeholder="Proyectos..."
                style={{ minWidth: 180, maxWidth: 350 }}
                size="small"
                value={selectedProjectIds}
                onChange={onChangeProjectIds}
                maxTagCount="responsive"
                options={projects.map(p => ({ label: p.name, value: p.id }))}
                filterOption={(input, option) =>
                  (option?.label ?? "").toLowerCase().includes(input.toLowerCase())
                }
              />
            </Space>
            <Space size={6}>
              <Typography.Text style={{ color: "#595959", fontSize: 12 }}>LLM:</Typography.Text>
              <LLMSelector llms={llms} value={selectedLLM} onChange={onSelectLLM} />
            </Space>
            {(selectedLLM === "lmstudio" || selectedLLM === "gemini") && (
              <Space size={6}>
                <Typography.Text style={{ color: "#595959", fontSize: 12 }}>Modelo:</Typography.Text>
                <ModelSelector
                  value={selectedModel}
                  onChange={onSelectModel || (() => { })}
                  visible={true}
                  llm={selectedLLM}
                />
              </Space>
            )}
            <Space size={6}>
              <Typography.Text style={{ color: "#595959", fontSize: 12 }}>Sensibilidad:</Typography.Text>
              <SensitivityPicker value={sensitivity} onChange={onChangeSensitivity} />
            </Space>
          </Space>
        </div>

        {/* Compare section (conditional) */}
        {showCompareSection && (
          <Row style={{ marginTop: 10 }} gutter={8} align="middle">
            <Col>
              <Typography.Text style={{ color: "#8c8c8c", fontSize: 12 }}>Comparar:</Typography.Text>
            </Col>
            <Col>
              <Select
                size="small"
                style={{ minWidth: 140 }}
                value={compareLLMA}
                onChange={setCompareLLMA}
                options={llms.map((llm) => ({ label: llm.name, value: llm.name }))}
              />
            </Col>
            <Col>
              <Typography.Text style={{ color: "#8c8c8c", fontSize: 12 }}>vs</Typography.Text>
            </Col>
            <Col>
              <Select
                size="small"
                style={{ minWidth: 140 }}
                value={compareLLMB}
                onChange={setCompareLLMB}
                options={llms
                  .filter((llm) => llm.name !== compareLLMA)
                  .map((llm) => ({ label: llm.name, value: llm.name }))}
              />
            </Col>
            <Col>
              <Button
                size="small"
                disabled={!compareLLMA || !compareLLMB || compareLLMA === compareLLMB || comparing}
                loading={comparing}
                onClick={() => compareLLMA && compareLLMB && onCompareModels(compareLLMA, compareLLMB)}
              >
                Comparar A/B
              </Button>
            </Col>
            {compareResult && (
              <Col>
                <Button size="small" type="text" onClick={onClearCompare} style={{ color: "#8c8c8c" }}>
                  Limpiar
                </Button>
              </Col>
            )}
            {recommendedCompareLLM && (
              <Col>
                <Typography.Text style={{ color: "#73d13d", fontSize: 12 }}>
                  Recomendado para {recommendedTaskType}: {recommendedCompareLLM}
                </Typography.Text>
              </Col>
            )}
          </Row>
        )}

        {showDecisionSection && (
          <Row style={{ marginTop: 10 }} gutter={8} align="middle">
            <Col>
              <Typography.Text style={{ color: "#8c8c8c", fontSize: 12 }}>Proyecto:</Typography.Text>
            </Col>
            <Col>
              <Select
                size="small"
                style={{ minWidth: 220 }}
                value={decisionProjectId}
                placeholder="Seleccionar proyecto"
                onChange={setDecisionProjectId}
                options={projects
                  .filter((project) => selectedProjectIds.length === 0 || selectedProjectIds.includes(project.id))
                  .map((project) => ({ label: project.name, value: project.id }))}
              />
            </Col>
            <Col flex="auto">
              <Input
                size="small"
                value={decisionContent}
                onChange={(e) => setDecisionContent(e.target.value)}
                placeholder="Ej: Definimos usar Gemini para research y Claude para redacci\u00f3n final"
              />
            </Col>
            <Col>
              <Button
                size="small"
                type="primary"
                disabled={!decisionProjectId || !decisionContent.trim()}
                onClick={() => {
                  if (!decisionProjectId || !decisionContent.trim()) return;
                  onAddProjectDecision(decisionProjectId, decisionContent);
                  setDecisionContent("");
                }}
              >
                Guardar
              </Button>
            </Col>
          </Row>
        )}

        {showChangesSection && (
          <Row style={{ marginTop: 10 }} gutter={8} align="middle">
            <Col>
              <Typography.Text style={{ color: "#8c8c8c", fontSize: 12 }}>
                Hoy: {todaySummary.prompts} prompts &middot; {todaySummary.ok} ok &middot; {todaySummary.errors} errores &middot; {todaySummary.compares} comparaciones &middot; {todaySummary.decisions} decisiones
              </Typography.Text>
            </Col>
          </Row>
        )}

        {winnerNotice && !hideWinnerNotice && (
          <div
            style={{
              marginTop: 10,
              border: "1px solid #1668dc44",
              background: "#111b26",
              borderRadius: 8,
              padding: "8px 12px",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              gap: 8,
            }}
          >
            <Typography.Text style={{ color: "#9ecbff", fontSize: 12 }}>
              Modelo cambiado a <b>{winnerNotice.llm}</b> ({winnerNotice.taskType})
            </Typography.Text>
            <Space size={4}>
              <Button size="small" type="primary" onClick={onRerunLastPrompt}>Re-ejecutar</Button>
              <Button
                size="small"
                type="text"
                onClick={() => {
                  setHideWinnerNotice(true);
                  setWinnerNotice(null);
                  if (typeof window !== "undefined") {
                    window.localStorage.setItem(WINNER_NOTICE_HIDDEN_KEY, "1");
                  }
                }}
                style={{ color: "#8c8c8c" }}
              >
                No mostrar
              </Button>
              <Button size="small" type="text" onClick={() => setWinnerNotice(null)} style={{ color: "#8c8c8c" }}>
                &times;
              </Button>
            </Space>
          </div>
        )}

        {contextSummaryNotice && (
          <div
            style={{
              marginTop: 10,
              border: "1px solid #3f6600",
              background: "#162312",
              borderRadius: 8,
              padding: "8px 12px",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              gap: 8,
            }}
          >
            <Typography.Text style={{ color: "#b7eb8f", fontSize: 12 }}>
              {contextSummaryNotice}
            </Typography.Text>
            <Button size="small" type="text" onClick={onDismissContextSummary} style={{ color: "#8c8c8c" }}>
              &times;
            </Button>
          </div>
        )}
      </div>

      {/* Messages area */}
      <div
        style={{
          flex: 1,
          overflowY: "auto",
          padding: "0 24px",
        }}
      >
        {/* Empty state */}
        {!hasMessages && !error && (
          <div style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            height: "100%",
            gap: 16,
            opacity: 0.5,
          }}>
            <div style={{
              width: 56,
              height: 56,
              borderRadius: "50%",
              background: "linear-gradient(135deg, #1a2332, #2a3a4a)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}>
              <BulbOutlined style={{ color: "#4a90d9", fontSize: 24 }} />
            </div>
            <Typography.Text style={{ color: "#595959", fontSize: 15 }}>
              &iquest;En qu&eacute; puedo ayudarte?
            </Typography.Text>
          </div>
        )}

        <div style={{ maxWidth: 800, margin: "0 auto" }}>
          {messages.map((msg, i) => (
            <MessageBubble
              key={msg.id ?? i}
              role={msg.role}
              content={msg.content}
              images={msg.images}
              createdAt={msg.createdAt}
              modelUsed={msg.modelUsed}
              durationMs={msg.durationMs}
              attempts={msg.attempts}
              onRetry={i === messages.length - 1 && msg.role === 'assistant' ? onRetry : undefined}
              onEdit={onEdit}
            />
          ))}
          {streaming && streamingContent && (
            <MessageBubble role="assistant" content={streamingContent} streaming />
          )}

          {/* Tool sections rendered inside max-width container */}
          {showCompareSection && compareResult && (
            <div
              style={{
                marginTop: 12,
                border: "1px solid #252525",
                borderRadius: 12,
                padding: 16,
                background: "#111111",
              }}
            >
              <Typography.Text style={{ color: "#e5e5e5", fontWeight: 500 }}>Comparaci&oacute;n A/B</Typography.Text>
              <div style={{ marginTop: 6, marginBottom: 10 }}>
                <Typography.Text style={{ color: "#595959", fontSize: 12 }}>
                  Prompt: {compareResult.prompt}
                </Typography.Text>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                {compareResult.results.map((result) => (
                  <div
                    key={result.llm}
                    style={{
                      background: "#161616",
                      border: "1px solid #252525",
                      borderRadius: 10,
                      padding: 12,
                    }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8 }}>
                      <Typography.Text style={{ color: "#e5e5e5", fontWeight: 500 }}>{result.llm}</Typography.Text>
                      <Typography.Text style={{ color: "#595959", fontSize: 12 }}>{result.durationMs} ms</Typography.Text>
                    </div>
                    {result.error ? (
                      <Typography.Text style={{ color: "#e5737a" }}>{result.error}</Typography.Text>
                    ) : (
                      <Typography.Text style={{ color: "#d9d9d9", whiteSpace: "pre-wrap" }}>
                        {result.content}
                      </Typography.Text>
                    )}
                    <Space style={{ marginTop: 10 }} wrap>
                      <Button
                        size="small"
                        type={result.feedback === "helpful" ? "primary" : "default"}
                        onClick={() => onCompareFeedback(result.llm, "helpful")}
                      >
                        &Uacute;til
                      </Button>
                      <Button
                        size="small"
                        danger={result.feedback === "unhelpful"}
                        type={result.feedback === "unhelpful" ? "primary" : "default"}
                        onClick={() => onCompareFeedback(result.llm, "unhelpful")}
                      >
                        No &uacute;til
                      </Button>
                      <Button
                        size="small"
                        type={compareResult.winnerLLM === result.llm ? "primary" : "default"}
                        onClick={() => onCompareWinner(result.llm)}
                      >
                        {compareResult.winnerLLM === result.llm ? "Ganador" : "Elegir ganador"}
                      </Button>
                    </Space>
                  </div>
                ))}
              </div>
            </div>
          )}
          {showCompareSection && compareHistory.length > 0 && (
            <div
              style={{
                marginTop: 12,
                border: "1px solid #252525",
                borderRadius: 12,
                padding: 16,
                background: "#111111",
              }}
            >
              <Typography.Text style={{ color: "#e5e5e5", fontWeight: 500 }}>Historial de comparaciones</Typography.Text>
              <div style={{ marginTop: 10, display: "flex", flexDirection: "column", gap: 8 }}>
                {compareHistory.slice(0, 5).map((entry) => (
                  <div
                    key={entry.id}
                    style={{
                      border: "1px solid #252525",
                      borderRadius: 8,
                      padding: 10,
                      background: "#161616",
                    }}
                  >
                    <Typography.Text style={{ color: "#595959", fontSize: 12 }}>
                      {new Date(entry.createdAt).toLocaleString()} &middot; tipo: {entry.taskType} &middot; ganador: {entry.winnerLLM || "sin definir"}
                    </Typography.Text>
                    <div style={{ marginTop: 4 }}>
                      <Typography.Text style={{ color: "#d9d9d9", fontSize: 12 }}>
                        {entry.prompt.length > 120 ? `${entry.prompt.slice(0, 120)}...` : entry.prompt}
                      </Typography.Text>
                    </div>
                    <Space style={{ marginTop: 8 }}>
                      <Button size="small" onClick={() => onRepeatComparisonFromHistory(entry.id)}>
                        Repetir A/B
                      </Button>
                      <Button
                        size="small"
                        disabled={!entry.winnerLLM}
                        onClick={() => {
                          if (!entry.winnerLLM) return;
                          onUseWinnerModel(entry.winnerLLM);
                          if (!hideWinnerNotice) {
                            setWinnerNotice({ llm: entry.winnerLLM, taskType: entry.taskType });
                          }
                        }}
                      >
                        Usar ganador
                      </Button>
                    </Space>
                  </div>
                ))}
              </div>
            </div>
          )}
          {showDecisionSection && (
            <div
              style={{
                marginTop: 12,
                border: "1px solid #252525",
                borderRadius: 12,
                padding: 16,
                background: "#111111",
              }}
            >
              <Typography.Text style={{ color: "#e5e5e5", fontWeight: 500 }}>Memoria de decisiones</Typography.Text>
              <div style={{ marginTop: 10, display: "flex", flexDirection: "column", gap: 8 }}>
                {projectDecisions
                  .filter((decision) => selectedProjectIds.length === 0 || selectedProjectIds.includes(decision.projectId))
                  .slice(0, 12)
                  .map((decision) => {
                    const project = projects.find((p) => p.id === decision.projectId);
                    return (
                      <div
                        key={decision.id}
                        style={{
                          border: "1px solid #252525",
                          borderRadius: 8,
                          padding: 10,
                          background: "#161616",
                        }}
                      >
                        <Typography.Text style={{ color: "#595959", fontSize: 12 }}>
                          {new Date(decision.createdAt).toLocaleString()} &middot; {project?.name || "Proyecto"}
                          {decision.llm ? ` \u00b7 ${decision.llm}` : ""}
                        </Typography.Text>
                        <div style={{ marginTop: 4 }}>
                          <Typography.Text style={{ color: "#d9d9d9", fontSize: 12, whiteSpace: "pre-wrap" }}>
                            {decision.content}
                          </Typography.Text>
                        </div>
                        <Space style={{ marginTop: 8 }}>
                          <Button size="small" danger onClick={() => onDeleteProjectDecision(decision.id)}>
                            Eliminar
                          </Button>
                        </Space>
                      </div>
                    );
                  })}
                {projectDecisions.filter((decision) => selectedProjectIds.length === 0 || selectedProjectIds.includes(decision.projectId)).length === 0 && (
                  <Typography.Text style={{ color: "#595959", fontSize: 12 }}>
                    No hay decisiones guardadas para el contexto actual.
                  </Typography.Text>
                )}
              </div>
            </div>
          )}
          {showChangesSection && (
            <div
              style={{
                marginTop: 12,
                border: "1px solid #252525",
                borderRadius: 12,
                padding: 16,
                background: "#111111",
              }}
            >
              <Typography.Text style={{ color: "#e5e5e5", fontWeight: 500 }}>What changed today</Typography.Text>
              <div style={{ marginTop: 10, display: "flex", flexDirection: "column", gap: 8 }}>
                {todayEvents.slice(0, 12).map((event) => (
                  <div
                    key={event.id}
                    style={{
                      border: "1px solid #252525",
                      borderRadius: 8,
                      padding: 10,
                      background: "#161616",
                    }}
                  >
                    <Typography.Text style={{ color: "#595959", fontSize: 12 }}>
                      {new Date(event.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} &middot; {event.type}
                      {event.llm ? ` \u00b7 ${event.llm}` : ""}
                      {event.durationMs ? ` \u00b7 ${event.durationMs} ms` : ""}
                    </Typography.Text>
                    {event.details && (
                      <div style={{ marginTop: 4 }}>
                        <Typography.Text style={{ color: "#d9d9d9", fontSize: 12, whiteSpace: "pre-wrap" }}>
                          {event.details.length > 140 ? `${event.details.slice(0, 140)}...` : event.details}
                        </Typography.Text>
                      </div>
                    )}
                  </div>
                ))}
                {todayEvents.length === 0 && (
                  <Typography.Text style={{ color: "#595959", fontSize: 12 }}>
                    No hay actividad registrada hoy para el contexto actual.
                  </Typography.Text>
                )}
              </div>
            </div>
          )}
          {showContextMapSection && (
            <div
              style={{
                marginTop: 12,
                border: "1px solid #252525",
                borderRadius: 12,
                padding: 16,
                background: "#111111",
              }}
            >
              <Typography.Text style={{ color: "#e5e5e5", fontWeight: 500 }}>Mapa de contexto</Typography.Text>
              <div style={{ marginTop: 10, display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 8 }}>
                {contextMap.map((item) => (
                  <div key={item.projectId} style={{ border: "1px solid #252525", borderRadius: 8, padding: 10, background: "#161616" }}>
                    <Typography.Text style={{ color: "#e5e5e5", fontSize: 13 }}>{item.projectName}</Typography.Text>
                    <div><Typography.Text style={{ color: "#595959", fontSize: 12 }}>Decisiones: {item.decisions}</Typography.Text></div>
                    <div><Typography.Text style={{ color: "#595959", fontSize: 12 }}>Tareas: {item.tasks}</Typography.Text></div>
                    <div><Typography.Text style={{ color: "#595959", fontSize: 12 }}>Archivos: {item.filesRoot}</Typography.Text></div>
                  </div>
                ))}
                {contextMap.length === 0 && (
                  <Typography.Text style={{ color: "#595959", fontSize: 12 }}>
                    Seleccion&aacute; proyectos para ver el mapa de contexto.
                  </Typography.Text>
                )}
              </div>
            </div>
          )}
          {showContextViewsSection && (
            <div
              style={{
                marginTop: 12,
                border: "1px solid #252525",
                borderRadius: 12,
                padding: 16,
                background: "#111111",
              }}
            >
              <Typography.Text style={{ color: "#e5e5e5", fontWeight: 500 }}>Vistas guardadas de contexto</Typography.Text>
              <Space style={{ marginTop: 10 }} wrap>
                <Input
                  size="small"
                  value={contextViewName}
                  onChange={(e) => setContextViewName(e.target.value)}
                  placeholder="Nombre de vista"
                  style={{ minWidth: 200 }}
                />
                <Button
                  size="small"
                  type="primary"
                  disabled={!contextViewName.trim()}
                  onClick={() => {
                    onSaveContextView(contextViewName);
                    setContextViewName("");
                  }}
                >
                  Guardar vista
                </Button>
              </Space>
              <div style={{ marginTop: 10, display: "flex", flexDirection: "column", gap: 8 }}>
                {contextViews.slice(0, 8).map((view) => (
                  <div key={view.id} style={{ border: "1px solid #252525", borderRadius: 8, padding: 10, background: "#161616" }}>
                    <Typography.Text style={{ color: "#e5e5e5", fontSize: 13 }}>{view.name}</Typography.Text>
                    <div>
                      <Typography.Text style={{ color: "#595959", fontSize: 12 }}>
                        {new Date(view.createdAt).toLocaleString()} &middot; {view.llm} &middot; {view.sensitivity} &middot; {view.projectIds.length} proyecto(s)
                      </Typography.Text>
                    </div>
                    <Space style={{ marginTop: 8 }}>
                      <Button size="small" onClick={() => onApplyContextView(view.id)}>
                        Aplicar
                      </Button>
                      <Button size="small" danger onClick={() => onDeleteContextView(view.id)}>
                        Eliminar
                      </Button>
                    </Space>
                  </div>
                ))}
                {contextViews.length === 0 && (
                  <Typography.Text style={{ color: "#595959", fontSize: 12 }}>
                    No hay vistas guardadas todav&iacute;a.
                  </Typography.Text>
                )}
              </div>
            </div>
          )}
          {showResearchSection && (
            <div
              style={{
                marginTop: 12,
                border: "1px solid #252525",
                borderRadius: 12,
                padding: 16,
                background: "#111111",
              }}
            >
              <Typography.Text style={{ color: "#e5e5e5", fontWeight: 500 }}>Pipeline hip&oacute;tesis-evidencia-conclusi&oacute;n</Typography.Text>
              {(researchSynthesis || arbiterDecision) && (
                <div style={{ marginTop: 8, border: "1px solid #252525", borderRadius: 8, padding: 10, background: "#161616" }}>
                  {researchSynthesis && (
                    <Typography.Text style={{ color: "#d9d9d9", fontSize: 12, display: "block", whiteSpace: "pre-wrap" }}>
                      {researchSynthesis}
                    </Typography.Text>
                  )}
                  {arbiterDecision && (
                    <Space style={{ marginTop: 8 }} wrap>
                      <Typography.Text style={{ color: "#595959", fontSize: 12 }}>
                        &Aacute;rbitro sugiere: {arbiterDecision.winner} &middot; {arbiterDecision.reason}
                      </Typography.Text>
                      <Button size="small" onClick={() => onApplyArbiterWinner(arbiterDecision.winner)}>
                        Aplicar &aacute;rbitro
                      </Button>
                    </Space>
                  )}
                </div>
              )}

              <Space style={{ marginTop: 10 }} wrap>
                <Input
                  size="small"
                  value={hypothesisDraft}
                  onChange={(e) => setHypothesisDraft(e.target.value)}
                  placeholder="Nueva hip\u00f3tesis"
                  style={{ minWidth: 260 }}
                />
                <Button
                  size="small"
                  type="primary"
                  disabled={!hypothesisDraft.trim()}
                  onClick={() => {
                    if (!hypothesisDraft.trim()) return;
                    onAddResearchHypothesis(hypothesisDraft);
                    setHypothesisDraft("");
                  }}
                >
                  Registrar
                </Button>
                <Button
                  size="small"
                  disabled={!compareResult}
                  onClick={onCaptureHypothesisFromCompare}
                >
                  Desde A/B
                </Button>
              </Space>

              <div style={{ marginTop: 10, display: "flex", flexDirection: "column", gap: 8 }}>
                {researchHypotheses
                  .filter((hypothesis) => selectedProjectIds.length === 0 || hypothesis.projectIds.some((projectId) => selectedProjectIds.includes(projectId)))
                  .slice(0, 12)
                  .map((hypothesis) => (
                    <div key={hypothesis.id} style={{ border: "1px solid #252525", borderRadius: 8, padding: 10, background: "#161616" }}>
                      <Typography.Text style={{ color: "#e5e5e5", fontSize: 13 }}>{hypothesis.statement}</Typography.Text>
                      <div>
                        <Typography.Text style={{ color: "#595959", fontSize: 12 }}>
                          {new Date(hypothesis.updatedAt).toLocaleString()} &middot; estado: {hypothesis.status}
                          {hypothesis.comparedLlms?.length ? ` \u00b7 ${hypothesis.comparedLlms.join(" vs ")}` : ""}
                        </Typography.Text>
                      </div>
                      <Input.TextArea
                        size="small"
                        defaultValue={hypothesis.evidence}
                        placeholder="Evidencia"
                        autoSize={{ minRows: 1, maxRows: 3 }}
                        style={{ marginTop: 8 }}
                        onBlur={(e) => onUpdateResearchHypothesis(hypothesis.id, { evidence: e.target.value })}
                      />
                      <Input.TextArea
                        size="small"
                        defaultValue={hypothesis.conclusion}
                        placeholder="Conclusi\u00f3n"
                        autoSize={{ minRows: 1, maxRows: 3 }}
                        style={{ marginTop: 6 }}
                        onBlur={(e) => onUpdateResearchHypothesis(hypothesis.id, { conclusion: e.target.value })}
                      />
                      <Space style={{ marginTop: 8 }} wrap>
                        <Button size="small" onClick={() => onUpdateResearchHypothesis(hypothesis.id, { status: "open" })}>Reabrir</Button>
                        <Button size="small" type="primary" onClick={() => onUpdateResearchHypothesis(hypothesis.id, { status: "validated" })}>Validar</Button>
                        <Button size="small" danger onClick={() => onUpdateResearchHypothesis(hypothesis.id, { status: "rejected" })}>Rechazar</Button>
                        <Button size="small" danger type="text" onClick={() => onDeleteResearchHypothesis(hypothesis.id)}>Eliminar</Button>
                      </Space>
                    </div>
                  ))}
                {researchHypotheses.filter((hypothesis) => selectedProjectIds.length === 0 || hypothesis.projectIds.some((projectId) => selectedProjectIds.includes(projectId))).length === 0 && (
                  <Typography.Text style={{ color: "#595959", fontSize: 12 }}>
                    No hay hip&oacute;tesis registradas para el contexto actual.
                  </Typography.Text>
                )}
              </div>
            </div>
          )}
          {showPlaybooksSection && (
            <div
              style={{
                marginTop: 12,
                border: "1px solid #252525",
                borderRadius: 12,
                padding: 16,
                background: "#111111",
              }}
            >
              <Typography.Text style={{ color: "#e5e5e5", fontWeight: 500 }}>Playbooks de investigaci&oacute;n</Typography.Text>
              <div style={{ marginTop: 10, display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 8 }}>
                <Input size="small" value={playbookName} onChange={(e) => setPlaybookName(e.target.value)} placeholder="Nombre" />
                <Input size="small" value={playbookHypothesis} onChange={(e) => setPlaybookHypothesis(e.target.value)} placeholder="Template hip\u00f3tesis" />
                <Input size="small" value={playbookEvidence} onChange={(e) => setPlaybookEvidence(e.target.value)} placeholder="Checklist evidencia" />
                <Input size="small" value={playbookConclusion} onChange={(e) => setPlaybookConclusion(e.target.value)} placeholder="Template conclusi\u00f3n" />
              </div>
              <Space style={{ marginTop: 8 }} wrap>
                <Button
                  size="small"
                  type="primary"
                  disabled={!playbookName.trim()}
                  onClick={() => {
                    onSaveResearchPlaybook({
                      name: playbookName,
                      hypothesisTemplate: playbookHypothesis,
                      evidenceChecklist: playbookEvidence,
                      conclusionTemplate: playbookConclusion,
                    });
                    setPlaybookName("");
                    setPlaybookHypothesis("");
                    setPlaybookEvidence("");
                    setPlaybookConclusion("");
                  }}
                >
                  Guardar playbook
                </Button>
              </Space>
              <div style={{ marginTop: 10, display: "flex", flexDirection: "column", gap: 8 }}>
                {researchPlaybooks.slice(0, 10).map((playbook) => (
                  <div key={playbook.id} style={{ border: "1px solid #252525", borderRadius: 8, padding: 10, background: "#161616" }}>
                    <Typography.Text style={{ color: "#e5e5e5", fontSize: 13 }}>{playbook.name}</Typography.Text>
                    <div>
                      <Typography.Text style={{ color: "#595959", fontSize: 12 }}>
                        {new Date(playbook.createdAt).toLocaleString()}
                      </Typography.Text>
                    </div>
                    <Space style={{ marginTop: 8 }} wrap>
                      <Button size="small" onClick={() => onApplyResearchPlaybook(playbook.id)}>Aplicar al prompt</Button>
                      <Button size="small" danger onClick={() => onDeleteResearchPlaybook(playbook.id)}>Eliminar</Button>
                    </Space>
                  </div>
                ))}
                {researchPlaybooks.length === 0 && (
                  <Typography.Text style={{ color: "#595959", fontSize: 12 }}>
                    No hay playbooks guardados todav&iacute;a.
                  </Typography.Text>
                )}
              </div>
            </div>
          )}

          {error && (
            <div
              style={{
                padding: "10px 16px",
                background: "#1a1215",
                border: "1px solid #3a1820",
                borderRadius: 10,
                marginTop: 12,
              }}
            >
              <Typography.Text style={{ color: "#e5737a" }}>{error}</Typography.Text>
              <Space style={{ marginTop: 8 }} wrap>
                <Button size="small" onClick={onRetry}>Reintentar</Button>
                <Select
                  size="small"
                  style={{ minWidth: 180 }}
                  value={retryLLM}
                  onChange={setRetryLLM}
                  placeholder="Probar otro modelo"
                  options={llms
                    .filter((llm) => llm.name !== selectedLLM)
                    .map((llm) => ({ label: llm.name, value: llm.name }))}
                />
                <Button
                  size="small"
                  type="default"
                  disabled={!retryLLM}
                  onClick={() => retryLLM && onRetryWithLLM(retryLLM)}
                >
                  Probar con otro modelo
                </Button>
              </Space>
            </div>
          )}
          <SecurityBadge warnings={warnings} />
          <div ref={bottomRef} />
        </div>
      </div>

      {/* Modern input area */}
      <div style={{ padding: "16px 24px 12px", background: "#0a0a0a" }}>
        <div style={{ maxWidth: 800, margin: "0 auto" }}>
          {/* Image preview */}
          {selectedImages.length > 0 && (
            <div style={{ display: "flex", gap: 8, marginBottom: 10, overflowX: "auto", paddingLeft: 4 }}>
              {selectedImages.map((img, idx) => (
                <div key={idx} style={{ position: "relative", width: 56, height: 56, flexShrink: 0 }}>
                  <Image
                    src={`data:${img.mediaType};base64,${img.data}`}
                    width={56}
                    height={56}
                    style={{ borderRadius: 10, objectFit: "cover" }}
                    preview={false}
                  />
                  <CloseCircleFilled
                    onClick={() => handleRemoveImage(idx)}
                    style={{
                      position: "absolute",
                      top: -4,
                      right: -4,
                      color: "#ff4d4f",
                      fontSize: 14,
                      cursor: "pointer",
                      background: "#0a0a0a",
                      borderRadius: "50%",
                    }}
                  />
                </div>
              ))}
            </div>
          )}

          {/* Input box */}
          <div
            className="chat-input-box"
            style={{
              display: "flex",
              alignItems: "flex-end",
              gap: 0,
              background: "#1a1a1a",
              border: `1px solid ${inputFocused ? "#1668dc" : "#252525"}`,
              borderRadius: 24,
              padding: "6px 6px 6px 14px",
              boxShadow: inputFocused ? "0 0 0 2px rgba(22, 104, 220, 0.12)" : "none",
              transition: "border-color 0.2s ease, box-shadow 0.2s ease",
            }}
          >
            <Button
              type="text"
              size="small"
              icon={<PaperClipOutlined />}
              onClick={() => fileInputRef.current?.click()}
              style={{ color: "#595959", marginBottom: 2 }}
            />
            <input
              type="file"
              ref={fileInputRef}
              style={{ display: "none" }}
              accept="image/*"
              onChange={handleFileSelect}
            />
            <Input.TextArea
              value={inputValue}
              onChange={(e) => onInputChange(e.target.value)}
              onKeyDown={handleKeyDown}
              onPaste={handlePaste}
              onFocus={() => setInputFocused(true)}
              onBlur={() => setInputFocused(false)}
              placeholder="Escrib\u00ed tu mensaje..."
              autoSize={{ minRows: 1, maxRows: 5 }}
              disabled={streaming}
              bordered={false}
              style={{
                flex: 1,
                background: "transparent",
                color: "#e5e5e5",
                resize: "none",
                padding: "4px 8px",
                fontSize: 14,
              }}
            />
            {streaming ? (
              <Button
                type="text"
                shape="circle"
                danger
                icon={<StopOutlined />}
                onClick={onCancel}
                style={{ marginBottom: 2 }}
              />
            ) : (
              <Button
                type="primary"
                shape="circle"
                icon={<SendOutlined />}
                onClick={onSend}
                disabled={!inputValue.trim() && selectedImages.length === 0}
                style={{ marginBottom: 2 }}
              />
            )}
          </div>

          {/* Hint */}
          <div style={{ textAlign: "center", marginTop: 6 }}>
            <Typography.Text style={{ color: "#3a3a3a", fontSize: 11 }}>
              Enter para enviar &middot; Shift+Enter nueva l&iacute;nea
            </Typography.Text>
          </div>
        </div>
      </div>
    </div>
  );
}
