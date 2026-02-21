import { useState } from "react";
import { Modal, Form, Input, Button, List, Space, Badge, Popconfirm, ColorPicker, Typography, Tag } from "antd";
import { EditOutlined, DeleteOutlined, PlusOutlined } from "@ant-design/icons";
import { useWorkspace } from "../contexts/WorkspaceContext";

interface WorkspaceManagerProps {
  open: boolean;
  onClose: () => void;
}

export function WorkspaceManager({ open, onClose }: WorkspaceManagerProps) {
  const { workspaces, addWorkspace, editWorkspace, removeWorkspace } = useWorkspace();
  const [creating, setCreating] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form] = Form.useForm();
  const [editForm] = Form.useForm();

  const handleCreate = async () => {
    try {
      const values = await form.validateFields();
      const color = typeof values.color === "string" ? values.color : values.color?.toHexString?.() ?? "#1890ff";
      await addWorkspace({ name: values.name, description: values.description, color });
      form.resetFields();
      setCreating(false);
    } catch {
      // validation failed
    }
  };

  const handleEdit = async (id: string) => {
    try {
      const values = await editForm.validateFields();
      const color = typeof values.color === "string" ? values.color : values.color?.toHexString?.() ?? undefined;
      await editWorkspace(id, { name: values.name, description: values.description, color });
      setEditingId(null);
    } catch {
      // validation failed
    }
  };

  const startEdit = (ws: { id: string; name: string; description: string | null; color: string }) => {
    setEditingId(ws.id);
    editForm.setFieldsValue({ name: ws.name, description: ws.description ?? "", color: ws.color });
  };

  return (
    <Modal
      title="Gestionar Workspaces"
      open={open}
      onCancel={onClose}
      footer={null}
      width={520}
    >
      <List
        dataSource={workspaces}
        renderItem={(ws) =>
          editingId === ws.id ? (
            <List.Item>
              <Form form={editForm} layout="inline" style={{ width: "100%" }}>
                <Form.Item name="name" rules={[{ required: true, message: "Nombre requerido" }]} style={{ flex: 1 }}>
                  <Input size="small" />
                </Form.Item>
                <Form.Item name="description" style={{ flex: 1 }}>
                  <Input size="small" placeholder="Descripcion" />
                </Form.Item>
                <Form.Item name="color">
                  <ColorPicker size="small" />
                </Form.Item>
                <Space>
                  <Button size="small" type="primary" onClick={() => handleEdit(ws.id)}>
                    Guardar
                  </Button>
                  <Button size="small" onClick={() => setEditingId(null)}>
                    Cancelar
                  </Button>
                </Space>
              </Form>
            </List.Item>
          ) : (
            <List.Item
              actions={
                ws.isDefault
                  ? []
                  : [
                      <Button
                        key="edit"
                        type="text"
                        size="small"
                        icon={<EditOutlined />}
                        onClick={() => startEdit(ws)}
                      />,
                      <Popconfirm
                        key="delete"
                        title="Eliminar workspace?"
                        description="Los proyectos se moveran al workspace por defecto."
                        onConfirm={() => removeWorkspace(ws.id)}
                      >
                        <Button type="text" size="small" danger icon={<DeleteOutlined />} />
                      </Popconfirm>,
                    ]
              }
            >
              <List.Item.Meta
                avatar={<Badge color={ws.color} />}
                title={
                  <Space>
                    {ws.name}
                    {ws.isDefault && <Tag color="blue">Default</Tag>}
                  </Space>
                }
                description={ws.description}
              />
            </List.Item>
          )
        }
      />

      {creating ? (
        <Form form={form} layout="vertical" style={{ marginTop: 16 }}>
          <Form.Item name="name" label="Nombre" rules={[{ required: true, message: "Nombre requerido" }]}>
            <Input placeholder="Ej: Work, Hobby, Research" />
          </Form.Item>
          <Form.Item name="description" label="Descripcion">
            <Input placeholder="Descripcion opcional" />
          </Form.Item>
          <Form.Item name="color" label="Color" initialValue="#1890ff">
            <ColorPicker />
          </Form.Item>
          <Space>
            <Button type="primary" onClick={handleCreate}>
              Crear
            </Button>
            <Button onClick={() => { setCreating(false); form.resetFields(); }}>
              Cancelar
            </Button>
          </Space>
        </Form>
      ) : (
        <Button
          type="dashed"
          block
          icon={<PlusOutlined />}
          onClick={() => setCreating(true)}
          style={{ marginTop: 16 }}
        >
          Nuevo Workspace
        </Button>
      )}
    </Modal>
  );
}
