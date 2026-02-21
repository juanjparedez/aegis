import { useState } from "react";
import { Modal, Form, Input, Select, Button, Space, Alert, message } from "antd";
import { useWorkspace } from "../../contexts/WorkspaceContext";
import { createConnector, testConnector } from "../../services/api";
import type { ConnectorType } from "../../types";

interface ConnectorFormProps {
  open: boolean;
  onClose: () => void;
  onCreated: () => void;
}

const TYPE_OPTIONS = [
  { value: "slack", label: "Slack" },
  { value: "jira", label: "Jira" },
  { value: "asana", label: "Asana" },
];

export function ConnectorForm({ open, onClose, onCreated }: ConnectorFormProps) {
  const { activeWorkspaceId } = useWorkspace();
  const [form] = Form.useForm();
  const [connectorType, setConnectorType] = useState<ConnectorType>("slack");
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; error?: string } | null>(null);
  const [creating, setCreating] = useState(false);

  const handleTest = async () => {
    try {
      const values = await form.validateFields();
      setTesting(true);
      setTestResult(null);
      const credentials = buildCredentials(connectorType, values);
      const result = await testConnector({ type: connectorType, credentials });
      setTestResult(result);
    } catch {
      // validation failed
    } finally {
      setTesting(false);
    }
  };

  const handleCreate = async () => {
    try {
      const values = await form.validateFields();
      setCreating(true);
      const credentials = buildCredentials(connectorType, values);
      const config = buildConfig(connectorType, values);
      await createConnector({
        workspaceId: activeWorkspaceId,
        type: connectorType,
        name: values.name,
        credentials,
        config,
      });
      message.success("Conector creado");
      form.resetFields();
      setTestResult(null);
      onCreated();
    } catch {
      message.error("Error creando conector");
    } finally {
      setCreating(false);
    }
  };

  const handleClose = () => {
    form.resetFields();
    setTestResult(null);
    onClose();
  };

  return (
    <Modal title="Nuevo Conector" open={open} onCancel={handleClose} footer={null} width={480}>
      <Form form={form} layout="vertical">
        <Form.Item name="type" label="Tipo" initialValue="slack">
          <Select
            options={TYPE_OPTIONS}
            onChange={(v) => { setConnectorType(v); setTestResult(null); }}
          />
        </Form.Item>

        <Form.Item name="name" label="Nombre" rules={[{ required: true, message: "Nombre requerido" }]}>
          <Input placeholder="Ej: Work Slack, Jira Proyecto X" />
        </Form.Item>

        {connectorType === "slack" && (
          <>
            <Form.Item name="botToken" label="Bot Token" rules={[{ required: true }]}>
              <Input.Password placeholder="xoxb-..." />
            </Form.Item>
            <Form.Item name="channels" label="Canales (separados por coma)">
              <Input placeholder="#general, #dev" />
            </Form.Item>
          </>
        )}

        {connectorType === "jira" && (
          <>
            <Form.Item name="domain" label="Dominio" rules={[{ required: true }]}>
              <Input placeholder="tu-empresa.atlassian.net" />
            </Form.Item>
            <Form.Item name="email" label="Email" rules={[{ required: true }]}>
              <Input placeholder="tu@email.com" />
            </Form.Item>
            <Form.Item name="apiToken" label="API Token" rules={[{ required: true }]}>
              <Input.Password />
            </Form.Item>
            <Form.Item name="projectKey" label="Project Key">
              <Input placeholder="PROJ" />
            </Form.Item>
          </>
        )}

        {connectorType === "asana" && (
          <>
            <Form.Item name="personalAccessToken" label="Personal Access Token" rules={[{ required: true }]}>
              <Input.Password />
            </Form.Item>
            <Form.Item name="projectGid" label="Project GID" rules={[{ required: true }]}>
              <Input placeholder="1234567890" />
            </Form.Item>
          </>
        )}

        {testResult && (
          <Alert
            type={testResult.ok ? "success" : "error"}
            message={testResult.ok ? "Conexion exitosa" : `Error: ${testResult.error}`}
            style={{ marginBottom: 16 }}
          />
        )}

        <Space>
          <Button onClick={handleTest} loading={testing}>
            Probar Conexion
          </Button>
          <Button type="primary" onClick={handleCreate} loading={creating}>
            Crear
          </Button>
        </Space>
      </Form>
    </Modal>
  );
}

function buildCredentials(type: ConnectorType, values: Record<string, unknown>): Record<string, unknown> {
  switch (type) {
    case "slack":
      return { botToken: values.botToken };
    case "jira":
      return { domain: values.domain, email: values.email, apiToken: values.apiToken };
    case "asana":
      return { personalAccessToken: values.personalAccessToken };
  }
}

function buildConfig(type: ConnectorType, values: Record<string, unknown>): Record<string, unknown> {
  switch (type) {
    case "slack": {
      const channels = (values.channels as string || "").split(",").map((c: string) => c.trim()).filter(Boolean);
      return { channels };
    }
    case "jira":
      return { projectKey: values.projectKey };
    case "asana":
      return { projectGid: values.projectGid };
  }
}
