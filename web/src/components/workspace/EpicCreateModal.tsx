import { useState } from "react";
import { Modal, Form, Input, Select, ColorPicker, message } from "antd";
import type { EpicPriority } from "../../types";
import type { Project } from "../../services/api";
import { createEpic } from "../../services/api";

interface EpicCreateModalProps {
  open: boolean;
  projects: Project[];
  onClose: () => void;
  onCreated: () => void;
}

export function EpicCreateModal({ open, projects, onClose, onCreated }: EpicCreateModalProps) {
  const [loading, setLoading] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [priority, setPriority] = useState<EpicPriority>("medium");
  const [color, setColor] = useState("#1890ff");
  const [label, setLabel] = useState("");
  const [projectIds, setProjectIds] = useState<string[]>([]);

  const handleSubmit = async () => {
    if (!title.trim() || !description.trim()) {
      message.warning("Título y descripción son requeridos");
      return;
    }
    setLoading(true);
    try {
      await createEpic({
        title: title.trim(),
        description: description.trim(),
        priority,
        color,
        label: label.trim() || undefined,
        projectIds: projectIds.length > 0 ? projectIds : undefined,
      });
      message.success("Épica creada");
      resetForm();
      onCreated();
      onClose();
    } catch {
      message.error("Error al crear épica");
    } finally {
      setLoading(false);
    }
  };

  const resetForm = () => {
    setTitle("");
    setDescription("");
    setPriority("medium");
    setColor("#1890ff");
    setLabel("");
    setProjectIds([]);
  };

  return (
    <Modal
      title="Nueva Épica"
      open={open}
      onOk={handleSubmit}
      onCancel={() => { resetForm(); onClose(); }}
      confirmLoading={loading}
      okText="Crear"
      cancelText="Cancelar"
    >
      <Form layout="vertical" style={{ marginTop: 16 }}>
        <Form.Item label="Título" required>
          <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Nombre de la épica" />
        </Form.Item>
        <Form.Item label="Descripción" required>
          <Input.TextArea value={description} onChange={(e) => setDescription(e.target.value)} rows={3} placeholder="Descripción del objetivo" />
        </Form.Item>
        <Form.Item label="Prioridad">
          <Select
            value={priority}
            onChange={setPriority}
            options={[
              { label: "Urgente", value: "urgent" },
              { label: "Alta", value: "high" },
              { label: "Media", value: "medium" },
              { label: "Baja", value: "low" },
            ]}
          />
        </Form.Item>
        <Form.Item label="Color">
          <ColorPicker value={color} onChange={(_, hex) => setColor(hex)} />
        </Form.Item>
        <Form.Item label="Etiqueta">
          <Input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Ej: Q1, Sprint 3" />
        </Form.Item>
        <Form.Item label="Proyectos">
          <Select
            mode="multiple"
            value={projectIds}
            onChange={setProjectIds}
            placeholder="Vincular proyectos"
            options={projects.map((p) => ({ label: p.name, value: p.id }))}
          />
        </Form.Item>
      </Form>
    </Modal>
  );
}
