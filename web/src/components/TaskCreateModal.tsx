import { Modal, Form, Input, Select, DatePicker } from "antd";
import type { CreateTaskInput, TaskPriority } from "../services/api";

interface TaskCreateModalProps {
  open: boolean;
  onClose: () => void;
  onCreate: (input: CreateTaskInput) => void;
}

export function TaskCreateModal({ open, onClose, onCreate }: TaskCreateModalProps) {
  const [form] = Form.useForm();

  const handleOk = async () => {
    try {
      const values = await form.validateFields();
      const input: CreateTaskInput = {
        title: values.title,
        description: values.description,
        priority: values.priority,
        category: values.category || undefined,
        dueDate: values.dueDate?.format("YYYY-MM-DD"),
      };
      onCreate(input);
      form.resetFields();
    } catch {
      // validation failed
    }
  };

  return (
    <Modal
      title="Nueva tarea"
      open={open}
      onOk={handleOk}
      onCancel={() => { form.resetFields(); onClose(); }}
      okText="Crear"
      cancelText="Cancelar"
    >
      <Form form={form} layout="vertical" initialValues={{ priority: "medium" }}>
        <Form.Item
          name="title"
          label="Título"
          rules={[{ required: true, message: "El título es requerido" }]}
        >
          <Input placeholder="Título de la tarea" />
        </Form.Item>

        <Form.Item
          name="description"
          label="Descripción"
          rules={[{ required: true, message: "La descripción es requerida" }]}
        >
          <Input.TextArea rows={3} placeholder="Descripción de la tarea" />
        </Form.Item>

        <Form.Item name="priority" label="Prioridad">
          <Select<TaskPriority>
            options={[
              { label: "Baja", value: "low" },
              { label: "Media", value: "medium" },
              { label: "Alta", value: "high" },
              { label: "Urgente", value: "urgent" },
            ]}
          />
        </Form.Item>

        <Form.Item name="category" label="Categoría">
          <Input placeholder="ej: backend, frontend, seguridad" />
        </Form.Item>

        <Form.Item name="dueDate" label="Fecha límite">
          <DatePicker style={{ width: "100%" }} />
        </Form.Item>
      </Form>
    </Modal>
  );
}
