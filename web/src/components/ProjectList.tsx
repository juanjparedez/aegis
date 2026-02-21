import { useState, useEffect, useCallback } from "react";
import { Typography, Button, Space, Empty, Popconfirm, Spin, Row, Col, Card, Input, Modal, Form, Tag, Tooltip } from "antd";
import {
    FolderOpenOutlined,
    PlusOutlined,
    DeleteOutlined,
    EditOutlined,
    SyncOutlined,
    ExperimentOutlined,
} from "@ant-design/icons";
import {
    fetchProjects,
    createProject,
    updateProject,
    deleteProject,
    analyzeProject,
    type Project,
    type CreateProjectInput,
} from "../services/api";
import { FolderBrowser } from "./FolderBrowser";
import { AiCategorizationWizard } from "./AiCategorizationWizard";

const { Title, Text, Paragraph } = Typography;

const CATEGORY_COLORS: Record<string, string> = {
    fullstack: "purple",
    frontend: "blue",
    api: "green",
    cli: "orange",
    library: "cyan",
    project: "default",
};

interface ProjectListProps {
    onOpenProject: (project: Project) => void;
}

export function ProjectList({ onOpenProject }: ProjectListProps) {
    const [projects, setProjects] = useState<Project[]>([]);
    const [loading, setLoading] = useState(false);
    const [analyzingIds, setAnalyzingIds] = useState<Set<string>>(new Set());
    const [isModalVisible, setIsModalVisible] = useState(false);
    const [editingProject, setEditingProject] = useState<Project | null>(null);
    const [wizardProject, setWizardProject] = useState<Project | null>(null);
    const [form] = Form.useForm();

    const loadProjects = useCallback(async () => {
        setLoading(true);
        try {
            const data = await fetchProjects();
            setProjects(data);
        } catch (err) {
            console.error(err);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        loadProjects();
    }, [loadProjects]);

    const handleCreateOrUpdate = async (values: CreateProjectInput) => {
        try {
            if (editingProject) {
                await updateProject(editingProject.id, values);
                setIsModalVisible(false);
                form.resetFields();
                setEditingProject(null);
                loadProjects();
            } else {
                const newProject = await createProject(values);
                setIsModalVisible(false);
                form.resetFields();
                setEditingProject(null);
                await loadProjects();
                // Open AI wizard for newly created projects
                setWizardProject(newProject);
            }
        } catch (err) {
            console.error(err);
        }
    };

    const handleDelete = async (id: string) => {
        try {
            await deleteProject(id);
            loadProjects();
        } catch (err) {
            console.error(err);
        }
    };

    const handleAnalyze = async (id: string) => {
        setAnalyzingIds(prev => new Set(prev).add(id));
        try {
            await analyzeProject(id);
            loadProjects();
        } catch (err) {
            console.error(err);
        } finally {
            setAnalyzingIds(prev => {
                const next = new Set(prev);
                next.delete(id);
                return next;
            });
        }
    };

    const openModal = (project?: Project) => {
        setEditingProject(project || null);
        if (project) {
            form.setFieldsValue(project);
        } else {
            form.resetFields();
        }
        setIsModalVisible(true);
    };

    return (
        <>
            <div style={{ padding: "16px 24px", borderBottom: "1px solid #303030" }}>
                <Row gutter={16} align="middle">
                    <Col flex="auto">
                        <Title level={4} style={{ margin: 0 }}>
                            Proyectos
                        </Title>
                    </Col>
                    <Col>
                        <Button type="primary" icon={<PlusOutlined />} onClick={() => openModal()}>
                            Nuevo Proyecto
                        </Button>
                    </Col>
                </Row>
            </div>

            <div style={{ padding: "24px", overflowY: "auto", height: "calc(100% - 73px)" }}>
                {loading ? (
                    <div style={{ textAlign: "center", padding: "40px" }}>
                        <Spin size="large" />
                    </div>
                ) : projects.length === 0 ? (
                    <Empty
                        description="No hay proyectos configurados"
                        image={Empty.PRESENTED_IMAGE_SIMPLE}
                        style={{ marginTop: 48 }}
                    >
                        <Button type="primary" onClick={() => openModal()}>
                            Crear el primero
                        </Button>
                    </Empty>
                ) : (
                    <Row gutter={[16, 16]}>
                        {projects.map((project) => (
                            <Col xs={24} sm={12} md={8} lg={6} key={project.id}>
                                <Card
                                    bordered={false}
                                    style={{ background: "#1f1f1f", height: "100%" }}
                                    actions={[
                                        <Button type="text" icon={<FolderOpenOutlined />} onClick={() => onOpenProject(project)} />,
                                        <Tooltip title="Re-analizar">
                                            <Button
                                                type="text"
                                                icon={<SyncOutlined spin={analyzingIds.has(project.id)} />}
                                                onClick={() => handleAnalyze(project.id)}
                                                loading={analyzingIds.has(project.id)}
                                            />
                                        </Tooltip>,
                                        <Tooltip title="Wizard IA">
                                            <Button
                                                type="text"
                                                icon={<ExperimentOutlined />}
                                                onClick={() => setWizardProject(project)}
                                            />
                                        </Tooltip>,
                                        <Button type="text" icon={<EditOutlined />} onClick={() => openModal(project)} />,
                                        <Popconfirm
                                            title="Eliminar proyecto"
                                            description="Estas seguro?"
                                            onConfirm={() => handleDelete(project.id)}
                                            okText="Si"
                                            cancelText="No"
                                        >
                                            <Button type="text" danger icon={<DeleteOutlined />} />
                                        </Popconfirm>,
                                    ]}
                                >
                                    <Card.Meta
                                        avatar={<FolderOpenOutlined style={{ fontSize: 24, color: "#1890ff" }} />}
                                        title={
                                            <Space size={4} wrap>
                                                <Text style={{ color: "#fff" }}>{project.name}</Text>
                                                {project.analysis && (
                                                    <Tag color={CATEGORY_COLORS[project.analysis.category] || "default"} style={{ marginLeft: 4 }}>
                                                        {project.analysis.category}
                                                    </Tag>
                                                )}
                                            </Space>
                                        }
                                        description={
                                            <Space direction="vertical" size={4} style={{ width: "100%" }}>
                                                <Text type="secondary" style={{ fontSize: 12 }}>
                                                    {project.path}
                                                </Text>
                                                {project.analysis && project.analysis.stack.length > 0 && (
                                                    <div style={{ marginTop: 4 }}>
                                                        {project.analysis.stack.slice(0, 6).map(tech => (
                                                            <Tag key={tech} style={{ fontSize: 11, marginBottom: 2 }}>{tech}</Tag>
                                                        ))}
                                                    </div>
                                                )}
                                                <Paragraph ellipsis={{ rows: 2 }} style={{ color: "#aaa", marginTop: 4, marginBottom: 0, minHeight: 44 }}>
                                                    {(project.analysis?.summary) || project.description || "Sin descripcion"}
                                                </Paragraph>
                                                {project.analysis?.analyzedAt && (
                                                    <Text type="secondary" style={{ fontSize: 11 }}>
                                                        Analizado: {new Date(project.analysis.analyzedAt).toLocaleDateString()}
                                                    </Text>
                                                )}
                                            </Space>
                                        }
                                    />
                                </Card>
                            </Col>
                        ))}
                    </Row>
                )}
            </div>

            <Modal
                title={editingProject ? "Editar Proyecto" : "Nuevo Proyecto"}
                open={isModalVisible}
                onCancel={() => setIsModalVisible(false)}
                onOk={form.submit}
                okText="Guardar"
                cancelText="Cancelar"
                width={640}
            >
                <Form form={form} layout="vertical" onFinish={handleCreateOrUpdate}>
                    <Form.Item
                        name="name"
                        label="Nombre"
                        rules={[{ required: true, message: "Ingresa un nombre" }]}
                    >
                        <Input placeholder="Mi Proyecto" />
                    </Form.Item>
                    <Form.Item
                        name="path"
                        label="Ruta del Proyecto"
                        rules={[{ required: true, message: "Selecciona la carpeta del proyecto" }]}
                    >
                        <FolderBrowser
                            value={form.getFieldValue("path")}
                            onChange={(path) => form.setFieldValue("path", path)}
                        />
                    </Form.Item>
                    <Form.Item name="description" label="Descripcion">
                        <Input.TextArea rows={3} placeholder="De que trata este proyecto..." />
                    </Form.Item>
                </Form>
            </Modal>

            {wizardProject && (
                <AiCategorizationWizard
                    project={wizardProject}
                    open={!!wizardProject}
                    onClose={() => {
                        setWizardProject(null);
                        loadProjects();
                    }}
                    onProjectUpdated={loadProjects}
                />
            )}
        </>
    );
}
