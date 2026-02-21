import { useState, useEffect, useCallback } from "react";
import { Card, Button, Tag, Space, Typography, Steps, message, Popconfirm } from "antd";
import { ArrowLeftOutlined, CheckOutlined, CloseOutlined, CaretRightOutlined, PauseOutlined, StopOutlined } from "@ant-design/icons";
import { fetchAgent, approveAgentStep, rejectAgentStep, approveAllAgentSteps, executeAgentStep, pauseAgent, resumeAgent, cancelAgent, fetchProjects } from "../../services/api";
import type { AgentSession, AgentStep } from "../../types";
import type { Project } from "../../services/api";

interface AgentDetailProps {
  sessionId: string;
  onBack: () => void;
}

const STEP_STATUS_MAP: Record<string, "wait" | "process" | "finish" | "error"> = {
  pending: "wait",
  approved: "process",
  executing: "process",
  completed: "finish",
  failed: "error",
  rejected: "error",
  skipped: "wait",
};

const STATUS_COLORS: Record<string, string> = {
  pending: "default",
  approved: "blue",
  rejected: "red",
  executing: "processing",
  completed: "green",
  failed: "red",
  skipped: "default",
};

export function AgentDetail({ sessionId, onBack }: AgentDetailProps) {
  const [session, setSession] = useState<AgentSession | null>(null);
  const [steps, setSteps] = useState<AgentStep[]>([]);
  const [loading, setLoading] = useState(true);
  const [projects, setProjects] = useState<Project[]>([]);

  const refresh = useCallback(async () => {
    try {
      const data = await fetchAgent(sessionId);
      setSession(data.session);
      setSteps(data.steps);
    } catch {
      message.error("Error cargando agente");
    } finally {
      setLoading(false);
    }
  }, [sessionId]);

  useEffect(() => {
    refresh();
    fetchProjects().then(setProjects).catch(() => {});
  }, [refresh]);

  const handleApprove = async (stepId: number) => {
    try {
      await approveAgentStep(sessionId, stepId);
      refresh();
    } catch { message.error("Error aprobando paso"); }
  };

  const handleReject = async (stepId: number) => {
    try {
      await rejectAgentStep(sessionId, stepId);
      refresh();
    } catch { message.error("Error rechazando paso"); }
  };

  const handleApproveAll = async () => {
    try {
      await approveAllAgentSteps(sessionId);
      refresh();
    } catch { message.error("Error aprobando pasos"); }
  };

  const handleExecute = async (stepId: number) => {
    try {
      await executeAgentStep(sessionId, stepId);
      refresh();
    } catch { message.error("Error ejecutando paso"); }
  };

  const handlePause = async () => {
    try {
      await pauseAgent(sessionId);
      refresh();
    } catch { message.error("Error pausando agente"); }
  };

  const handleResume = async () => {
    try {
      await resumeAgent(sessionId);
      refresh();
    } catch { message.error("Error reanudando agente"); }
  };

  const handleCancel = async () => {
    try {
      await cancelAgent(sessionId);
      refresh();
    } catch { message.error("Error cancelando agente"); }
  };

  if (loading || !session) return null;

  const pendingApproval = steps.filter((s) => s.status === "pending" && s.requiresApproval);

  return (
    <div style={{ padding: 24 }}>
      <Space style={{ marginBottom: 16 }}>
        <Button icon={<ArrowLeftOutlined />} onClick={onBack}>Volver</Button>
        <Typography.Title level={4} style={{ margin: 0, color: "#e5e5e5" }}>
          {session.name}
        </Typography.Title>
        <Tag color="blue">{session.llm}</Tag>
        <Tag>{session.status}</Tag>
        {session.projectIds?.map((pid) => {
          const proj = projects.find((p) => p.id === pid);
          return proj ? <Tag key={pid} color="cyan">{proj.name}</Tag> : null;
        })}
      </Space>

      <Space style={{ marginBottom: 16, display: "flex", justifyContent: "flex-end" }}>
        {pendingApproval.length > 0 && (
          <Button type="primary" icon={<CheckOutlined />} onClick={handleApproveAll}>
            Aprobar todos ({pendingApproval.length})
          </Button>
        )}
        {(session.status === "executing" || session.status === "awaiting_approval") && (
          <Button icon={<PauseOutlined />} onClick={handlePause}>Pausar</Button>
        )}
        {session.status === "paused" && (
          <Button icon={<CaretRightOutlined />} onClick={handleResume}>Reanudar</Button>
        )}
        {!["completed", "failed", "cancelled"].includes(session.status) && (
          <Popconfirm title="Cancelar agente?" onConfirm={handleCancel}>
            <Button danger icon={<StopOutlined />}>Cancelar</Button>
          </Popconfirm>
        )}
      </Space>

      <Card style={{ background: "#1a1a1a", borderColor: "#303030" }}>
        <Steps
          direction="vertical"
          size="small"
          items={steps.map((step) => ({
            title: (
              <Space>
                <span>{step.description}</span>
                <Tag color={STATUS_COLORS[step.status]}>{step.status}</Tag>
                {step.requiresApproval && step.status === "pending" && (
                  <Tag color="orange">Requiere aprobacion</Tag>
                )}
              </Space>
            ),
            description: (
              <Space size={4} style={{ marginTop: 4 }}>
                <Tag>{step.type}</Tag>
                {step.requiresApproval && step.status === "pending" && (
                  <>
                    <Button size="small" type="primary" icon={<CheckOutlined />} onClick={() => handleApprove(step.id)}>
                      Aprobar
                    </Button>
                    <Button size="small" danger icon={<CloseOutlined />} onClick={() => handleReject(step.id)}>
                      Rechazar
                    </Button>
                  </>
                )}
                {step.status === "approved" && (
                  <Button size="small" icon={<CaretRightOutlined />} onClick={() => handleExecute(step.id)}>
                    Ejecutar
                  </Button>
                )}
                {step.output != null && (
                  <Typography.Text type="secondary" style={{ fontSize: 11 }}>
                    {JSON.stringify(step.output)}
                  </Typography.Text>
                )}
                {step.error && (
                  <Typography.Text type="danger" style={{ fontSize: 11 }}>
                    Error: {step.error}
                  </Typography.Text>
                )}
              </Space>
            ),
            status: STEP_STATUS_MAP[step.status] ?? "wait",
          }))}
        />
      </Card>
    </div>
  );
}
