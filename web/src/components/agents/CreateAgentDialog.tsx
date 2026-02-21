import { useState } from "react";
import { Modal, Form, Input, Select, message } from "antd";
import { useWorkspace } from "../../contexts/WorkspaceContext";
import { createAgent, fetchProjects } from "../../services/api";
import { useEffect } from "react";

interface CreateAgentDialogProps {
  open: boolean;
  onClose: () => void;
  onCreated: () => void;
}

export function CreateAgentDialog({ open, onClose, onCreated }: CreateAgentDialogProps) {
  const { activeWorkspaceId } = useWorkspace();
  const [form] = Form.useForm();
  const [creating, setCreating] = useState(false);
  const [projects, setProjects] = useState<{ id: string; name: string }[]>([]);

  useEffect(() => {
    if (open) {
      fetchProjects().then((p) => setProjects(p.map((proj) => ({ id: proj.id, name: proj.name })))).catch(() => {});
    }
  }, [open]);

  const handleCreate = async () => {
    try {
      const values = await form.validateFields();
      setCreating(true);
      await createAgent({
        workspaceId: activeWorkspaceId,
        name: values.name,
        goal: values.goal,
        projectIds: values.projectIds,
        llm: values.llm,
      });
      message.success("Agente creado");
      form.resetFields();
      onCreated();
    } catch {
      message.error("Error creando agente");
    } finally {
      setCreating(false);
    }
  };

  return (
    <Modal
      title="Nuevo Agente"
      open={open}
      onCancel={() => { form.resetFields(); onClose(); }}
      onOk={handleCreate}
      confirmLoading={creating}
      okText="Crear"
    >
      <Form form={form} layout="vertical">
        <Form.Item name="name" label="Nombre" rules={[{ required: true, message: "Nombre requerido" }]}>
          <Input placeholder="Ej: Refactor auth, Fix bug #123" />
        </Form.Item>
        <Form.Item name="goal" label="Objetivo" rules={[{ required: true, message: "Objetivo requerido" }]}>
          <Input.TextArea rows={3} placeholder="Describe que quieres que el agente haga..." />
        </Form.Item>
        <Form.Item name="projectIds" label="Proyectos (opcional)">
          <Select
            mode="multiple"
            allowClear
            placeholder="Seleccionar proyectos"
            options={projects.map((p) => ({ value: p.id, label: p.name }))}
          />
        </Form.Item>
        <Form.Item name="llm" label="LLM" initialValue="claude">
          <Select
            options={[
              { value: "claude", label: "Claude" },
              { value: "gemini", label: "Gemini" },
              { value: "openai", label: "OpenAI" },
            ]}
          />
        </Form.Item>
      </Form>
    </Modal>
  );
}
