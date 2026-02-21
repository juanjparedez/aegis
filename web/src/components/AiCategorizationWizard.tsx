import { useState, useEffect } from "react";
import { Modal, Steps, Button, Select, Spin, Tag, Input, Checkbox, Collapse, Result, Space, Typography, Alert } from "antd";
import {
  RocketOutlined,
  ExperimentOutlined,
  CheckCircleOutlined,
  BulbOutlined,
} from "@ant-design/icons";
import {
  fetchLLMs,
  fetchLMStudioModels,
  fetchGeminiModels,
  aiCategorizeProject,
  updateProject,
  createEpic,
  createTask,
  type Project,
  type LLMInfo,
  type LMStudioModel,
  type GeminiModel,
  type AiCategorizeResponse,
  type SuggestedEpic,
} from "../services/api";

const { Text, Paragraph } = Typography;
const { TextArea } = Input;

interface AiCategorizationWizardProps {
  project: Project;
  open: boolean;
  onClose: () => void;
  onProjectUpdated: () => void;
}

const CATEGORY_OPTIONS = [
  "fullstack", "frontend", "api", "cli", "library",
  "devops", "mobile", "data", "ai-ml", "game", "project",
];

export function AiCategorizationWizard({ project, open, onClose, onProjectUpdated }: AiCategorizationWizardProps) {
  const [currentStep, setCurrentStep] = useState(0);

  // Step 1 state
  const [llms, setLlms] = useState<LLMInfo[]>([]);
  const [selectedLlm, setSelectedLlm] = useState("");
  const [lmStudioModels, setLmStudioModels] = useState<LMStudioModel[]>([]);
  const [geminiModels, setGeminiModels] = useState<GeminiModel[]>([]);
  const [selectedModel, setSelectedModel] = useState<string | undefined>();
  const [categorizing, setCategorizing] = useState(false);
  const [categorizeError, setCategorizeError] = useState<string | null>(null);

  // Step 2 state
  const [result, setResult] = useState<AiCategorizeResponse | null>(null);
  const [editName, setEditName] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editCategory, setEditCategory] = useState("");
  const [selectedEpicIndices, setSelectedEpicIndices] = useState<Set<number>>(new Set());

  // Step 3 state
  const [applying, setApplying] = useState(false);
  const [applyError, setApplyError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setCurrentStep(0);
      setResult(null);
      setCategorizeError(null);
      fetchLLMs().then(setLlms).catch(() => {});
    }
  }, [open]);

  useEffect(() => {
    if (selectedLlm === "lmstudio") {
      fetchLMStudioModels().then(setLmStudioModels).catch(() => {});
      setSelectedModel(undefined);
    } else if (selectedLlm === "gemini") {
      fetchGeminiModels().then(setGeminiModels).catch(() => {});
      setSelectedModel(undefined);
    } else {
      setSelectedModel(undefined);
    }
  }, [selectedLlm]);

  const handleCategorize = async () => {
    setCategorizing(true);
    setCategorizeError(null);
    try {
      const res = await aiCategorizeProject(project.id, {
        llm: selectedLlm,
        model: selectedModel,
      });
      setResult(res);
      setEditName(res.suggestedName);
      setEditDescription(res.suggestedDescription);
      setEditCategory(res.suggestedCategory);
      // Select all epics by default
      setSelectedEpicIndices(new Set(res.suggestedEpics.map((_, i) => i)));
      setCurrentStep(2);
    } catch (err: any) {
      setCategorizeError(err.message || "Error al categorizar");
    } finally {
      setCategorizing(false);
    }
  };

  const handleApply = async () => {
    if (!result) return;
    setApplying(true);
    setApplyError(null);
    try {
      // Update project if fields changed
      const updates: Record<string, string> = {};
      if (editName && editName !== project.name) updates.name = editName;
      if (editDescription && editDescription !== (project.description || "")) updates.description = editDescription;

      if (Object.keys(updates).length > 0) {
        await updateProject(project.id, updates);
      }

      // Create selected epics + tasks
      for (const idx of selectedEpicIndices) {
        const epic = result.suggestedEpics[idx];
        if (!epic) continue;

        const createdEpic = await createEpic({
          title: epic.title,
          description: epic.description,
          priority: epic.priority,
          projectIds: [project.id],
        });

        // Create tasks for this epic
        for (const task of epic.tasks) {
          await createTask({
            title: task.title,
            description: task.description,
            priority: task.priority,
            epicId: createdEpic.id,
            projectIds: [project.id],
          });
        }
      }

      onProjectUpdated();
      setCurrentStep(3);
    } catch (err: any) {
      setApplyError(err.message || "Error al aplicar cambios");
    } finally {
      setApplying(false);
    }
  };

  const toggleEpic = (idx: number) => {
    setSelectedEpicIndices((prev) => {
      const next = new Set(prev);
      if (next.has(idx)) next.delete(idx);
      else next.add(idx);
      return next;
    });
  };

  const analysis = project.analysis;

  const steps = [
    { title: "Analisis", icon: <RocketOutlined /> },
    { title: "IA", icon: <ExperimentOutlined /> },
    { title: "Sugerencias", icon: <BulbOutlined /> },
    { title: "Listo", icon: <CheckCircleOutlined /> },
  ];

  return (
    <Modal
      title="Wizard de Categorizacion IA"
      open={open}
      onCancel={onClose}
      width={700}
      footer={null}
      destroyOnClose
    >
      <Steps
        current={currentStep}
        size="small"
        items={steps}
        style={{ marginBottom: 24 }}
      />

      {/* Step 0: Automatic Analysis */}
      {currentStep === 0 && (
        <div>
          <Paragraph>Analisis automatico del proyecto:</Paragraph>
          {analysis ? (
            <div style={{ background: "#1a1a1a", borderRadius: 6, padding: 16 }}>
              <Space direction="vertical" size={8} style={{ width: "100%" }}>
                <div>
                  <Text type="secondary">Categoria: </Text>
                  <Tag color="blue">{analysis.category}</Tag>
                </div>
                {analysis.stack.length > 0 && (
                  <div>
                    <Text type="secondary">Stack: </Text>
                    {analysis.stack.map((s) => <Tag key={s}>{s}</Tag>)}
                  </div>
                )}
                {analysis.detectedLanguages.length > 0 && (
                  <div>
                    <Text type="secondary">Lenguajes: </Text>
                    {analysis.detectedLanguages.map((l) => <Tag key={l} color="green">{l}</Tag>)}
                  </div>
                )}
                {analysis.summary && (
                  <div>
                    <Text type="secondary">Resumen: </Text>
                    <Text>{analysis.summary}</Text>
                  </div>
                )}
                {analysis.dependencies.runtime.length > 0 && (
                  <div>
                    <Text type="secondary">Dependencias principales: </Text>
                    <Text>{analysis.dependencies.runtime.slice(0, 10).join(", ")}</Text>
                  </div>
                )}
              </Space>
            </div>
          ) : (
            <Text type="secondary">Sin datos de analisis. El proyecto sera analizado al crearse.</Text>
          )}
          <div style={{ marginTop: 16, textAlign: "right" }}>
            <Button type="primary" onClick={() => setCurrentStep(1)}>
              Continuar
            </Button>
          </div>
        </div>
      )}

      {/* Step 1: LLM Selection */}
      {currentStep === 1 && (
        <div>
          <Paragraph>Selecciona un LLM para categorizar el proyecto con IA:</Paragraph>
          <Space direction="vertical" size={12} style={{ width: "100%" }}>
            <Select
              style={{ width: "100%" }}
              placeholder="Elegir LLM"
              value={selectedLlm || undefined}
              onChange={setSelectedLlm}
              options={llms.map((l) => ({ label: `${l.name} (${l.tier})`, value: l.name }))}
            />
            {selectedLlm === "lmstudio" && lmStudioModels.length > 0 && (
              <Select
                style={{ width: "100%" }}
                placeholder="Elegir modelo LMStudio"
                value={selectedModel}
                onChange={setSelectedModel}
                options={lmStudioModels.map((m) => ({ label: m.displayName, value: m.modelKey }))}
              />
            )}
            {selectedLlm === "gemini" && geminiModels.length > 0 && (
              <Select
                style={{ width: "100%" }}
                placeholder="Elegir modelo Gemini"
                value={selectedModel}
                onChange={setSelectedModel}
                options={geminiModels.map((m) => ({ label: m.displayName, value: m.id }))}
              />
            )}
          </Space>
          <div style={{ marginTop: 16, textAlign: "right" }}>
            <Space>
              <Button onClick={() => setCurrentStep(0)}>Atras</Button>
              <Button
                type="primary"
                onClick={handleCategorize}
                disabled={!selectedLlm || ((selectedLlm === "lmstudio" || selectedLlm === "gemini") && !selectedModel)}
                loading={categorizing}
              >
                {categorizing ? "Categorizando..." : "Categorizar con IA"}
              </Button>
            </Space>
          </div>
          {categorizeError && (
            <Alert
              message="Error al categorizar"
              description={categorizeError}
              type="error"
              showIcon
              closable
              onClose={() => setCategorizeError(null)}
              style={{ marginTop: 16 }}
            />
          )}
          {categorizing && (
            <div style={{ textAlign: "center", marginTop: 24 }}>
              <Spin tip="Analizando proyecto con IA..." />
            </div>
          )}
        </div>
      )}

      {/* Step 2: Review Suggestions */}
      {currentStep === 2 && result && (
        <div>
          <Space direction="vertical" size={12} style={{ width: "100%" }}>
            <div>
              <Text type="secondary">Nombre sugerido:</Text>
              <Input
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                style={{ marginTop: 4 }}
              />
            </div>
            <div>
              <Text type="secondary">Descripcion sugerida:</Text>
              <TextArea
                value={editDescription}
                onChange={(e) => setEditDescription(e.target.value)}
                rows={3}
                style={{ marginTop: 4 }}
              />
            </div>
            <div>
              <Text type="secondary">Categoria sugerida:</Text>
              <Select
                style={{ width: "100%", marginTop: 4 }}
                value={editCategory}
                onChange={setEditCategory}
                options={CATEGORY_OPTIONS.map((c) => ({ label: c, value: c }))}
              />
            </div>

            {result.suggestedEpics.length > 0 && (
              <div>
                <Text type="secondary" style={{ display: "block", marginBottom: 8 }}>
                  Epicas sugeridas ({selectedEpicIndices.size}/{result.suggestedEpics.length} seleccionadas):
                </Text>
                <Collapse
                  items={result.suggestedEpics.map((epic: SuggestedEpic, idx: number) => ({
                    key: idx,
                    label: (
                      <Space>
                        <Checkbox
                          checked={selectedEpicIndices.has(idx)}
                          onClick={(e) => e.stopPropagation()}
                          onChange={() => toggleEpic(idx)}
                        />
                        <Tag color={
                          epic.priority === "urgent" ? "red" :
                          epic.priority === "high" ? "orange" :
                          epic.priority === "medium" ? "blue" : "default"
                        }>
                          {epic.priority}
                        </Tag>
                        <Text>{epic.title}</Text>
                      </Space>
                    ),
                    children: (
                      <div>
                        <Paragraph type="secondary">{epic.description}</Paragraph>
                        {epic.tasks.length > 0 && (
                          <div style={{ marginLeft: 16 }}>
                            {epic.tasks.map((task, tidx) => (
                              <div key={tidx} style={{ marginBottom: 4 }}>
                                <Tag
                                  color={
                                    task.priority === "urgent" ? "red" :
                                    task.priority === "high" ? "orange" :
                                    task.priority === "medium" ? "blue" : "default"
                                  }
                                  style={{ fontSize: 11 }}
                                >
                                  {task.priority}
                                </Tag>
                                <Text>{task.title}</Text>
                                <br />
                                <Text type="secondary" style={{ fontSize: 12, marginLeft: 8 }}>
                                  {task.description}
                                </Text>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    ),
                  }))}
                />
              </div>
            )}
          </Space>

          {applyError && (
            <Alert
              message="Error al aplicar"
              description={applyError}
              type="error"
              showIcon
              closable
              onClose={() => setApplyError(null)}
              style={{ marginTop: 12 }}
            />
          )}
          <div style={{ marginTop: 16, textAlign: "right" }}>
            <Space>
              <Button onClick={() => setCurrentStep(1)}>Atras</Button>
              <Button
                type="primary"
                onClick={handleApply}
                loading={applying}
              >
                Aplicar seleccionados
              </Button>
            </Space>
          </div>
        </div>
      )}

      {/* Step 3: Done */}
      {currentStep === 3 && (
        <div>
          <Result
            status="success"
            title="Categorizacion aplicada"
            subTitle={`Se actualizo el proyecto${selectedEpicIndices.size > 0 ? ` y se crearon ${selectedEpicIndices.size} epicas con sus tareas` : ""}.`}
            extra={
              <Button type="primary" onClick={onClose}>
                Cerrar
              </Button>
            }
          />
        </div>
      )}
    </Modal>
  );
}
