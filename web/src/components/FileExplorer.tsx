import { useState, useEffect, useCallback } from "react";
import { Tree, Card, Typography, Space, Button, Input, Breadcrumb, Spin, message, Row, Col } from "antd";
import {
    FileOutlined,
    FolderOpenOutlined,
    FolderOutlined,
    SaveOutlined,
    ArrowLeftOutlined,
    ReloadOutlined,
    FileMarkdownOutlined,
} from "@ant-design/icons";
import { listProjectFiles, readFileContent, writeFileContent, type FileEntry, type Project } from "../services/api";
import ReactMarkdown from "react-markdown";

const { Title, Text } = Typography;
const { DirectoryTree } = Tree;

interface FileExplorerProps {
    project: Project;
    onClose: () => void;
}

export function FileExplorer({ project, onClose }: FileExplorerProps) {
    const [currentPath, setCurrentPath] = useState(""); // Relative path from project root
    const [files, setFiles] = useState<FileEntry[]>([]);
    const [loading, setLoading] = useState(false);
    const [selectedFile, setSelectedFile] = useState<string | null>(null); // Relative path
    const [fileContent, setFileContent] = useState("");
    const [isEditing, setIsEditing] = useState(false);
    const [saving, setSaving] = useState(false);
    const [messageApi, contextHolder] = message.useMessage();

    const loadFiles = useCallback(async (path: string) => {
        setLoading(true);
        try {
            const data = await listProjectFiles(project.path, path);
            setFiles(data);
            setCurrentPath(path);
        } catch (err) {
            messageApi.error("Error al listar archivos");
        } finally {
            setLoading(false);
        }
    }, [project.path, messageApi]);

    useEffect(() => {
        loadFiles("");
    }, [loadFiles]);

    const handleSelect = async (entry: FileEntry) => {
        const entryPath = currentPath ? `${currentPath}/${entry.name}` : entry.name;

        if (entry.type === "directory") {
            loadFiles(entryPath);
        } else {
            setSelectedFile(entryPath);
            loadContent(entryPath);
        }
    };

    const handleNavigateUp = () => {
        if (!currentPath) return; // Already at root
        const parts = currentPath.split("/");
        parts.pop();
        loadFiles(parts.join("/"));
    };

    const loadContent = async (filePath: string) => {
        setLoading(true);
        try {
            const content = await readFileContent(project.path, filePath);
            setFileContent(content);
            setIsEditing(false);
        } catch (err) {
            messageApi.error("Error al leer el archivo");
        } finally {
            setLoading(false);
        }
    };

    const handleSave = async () => {
        if (!selectedFile) return;
        setSaving(true);
        try {
            await writeFileContent(project.path, selectedFile, fileContent);
            messageApi.success("Archivo guardado");
            setIsEditing(false);
        } catch (err) {
            messageApi.error("Error al guardar");
        } finally {
            setSaving(false);
        }
    };

    const isMarkdown = selectedFile?.endsWith(".md");

    return (
        <>
            {contextHolder}
            <div style={{ padding: "16px 24px", borderBottom: "1px solid #303030" }}>
                <Space>
                    <Button icon={<ArrowLeftOutlined />} onClick={onClose}>
                        Volver
                    </Button>
                    <Title level={4} style={{ margin: 0 }}>
                        {project.name}
                    </Title>
                    <Text type="secondary" style={{ fontFamily: "monospace" }}>
                        {project.path}
                    </Text>
                </Space>
            </div>

            <div style={{ display: "flex", height: "calc(100% - 73px)" }}>
                {/* Sidebar: File List */}
                <div style={{ width: 300, borderRight: "1px solid #303030", display: "flex", flexDirection: "column" }}>
                    <div style={{ padding: "8px 16px", borderBottom: "1px solid #1f1f1f", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                        <Space>
                            <Button
                                size="small"
                                icon={<ArrowLeftOutlined />}
                                onClick={handleNavigateUp}
                                disabled={!currentPath}
                            />
                            <Text strong>{currentPath || "/"}</Text>
                        </Space>
                        <Button
                            size="small"
                            icon={<ReloadOutlined />}
                            onClick={() => loadFiles(currentPath)}
                        />
                    </div>
                    <div style={{ flex: 1, overflowY: "auto", padding: "8px" }}>
                        {loading && !selectedFile ? (
                            <div style={{ textAlign: "center", padding: 20 }}><Spin /></div>
                        ) : (
                            <div style={{ display: "flex", flexDirection: "column" }}>
                                {files.map(file => (
                                    <div
                                        key={file.name}
                                        onClick={() => handleSelect(file)}
                                        style={{
                                            padding: "8px 12px",
                                            cursor: "pointer",
                                            borderRadius: 4,
                                            background: selectedFile === (currentPath ? `${currentPath}/${file.name}` : file.name) ? "#1f1f1f" : "transparent",
                                            display: "flex", alignItems: "center", gap: 8
                                        }}
                                        className="file-entry" // can add hover effect via css later
                                    >
                                        {file.type === "directory" ? <FolderOutlined style={{ color: "#dcb67a" }} /> : <FileOutlined style={{ color: "#aaa" }} />}
                                        <Text style={{ color: "#e5e5e5" }}>{file.name}</Text>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </div>

                {/* Main: Editor/Viewer */}
                <div style={{ flex: 1, display: "flex", flexDirection: "column" }}>
                    {selectedFile ? (
                        <>
                            <div style={{ padding: "8px 16px", borderBottom: "1px solid #303030", display: "flex", justifyContent: "space-between", alignItems: "center", background: "#141414" }}>
                                <Space>
                                    <FileOutlined />
                                    <Text strong>{selectedFile}</Text>
                                </Space>
                                <Space>
                                    {isMarkdown && !isEditing && (
                                        <Button type="primary" size="small" onClick={() => setIsEditing(true)}>
                                            Editar
                                        </Button>
                                    )}
                                    {isMarkdown && isEditing && (
                                        <Button size="small" onClick={() => setIsEditing(false)}>
                                            Ver Vista Previa
                                        </Button>
                                    )}
                                    <Button
                                        type="primary"
                                        icon={<SaveOutlined />}
                                        onClick={handleSave}
                                        loading={saving}
                                        disabled={!isEditing && !isMarkdown} // Simple text files always editing? or explicit?
                                    >
                                        Guardar
                                    </Button>
                                </Space>
                            </div>

                            <div style={{ flex: 1, overflow: "hidden", position: "relative" }}>
                                {loading ? (
                                    <div style={{ position: "absolute", inset: 0, display: "flex", justifyContent: "center", alignItems: "center", background: "rgba(0,0,0,0.5)" }}>
                                        <Spin size="large" />
                                    </div>
                                ) : null}

                                {isMarkdown && !isEditing ? (
                                    <div style={{ padding: "24px", overflowY: "auto", height: "100%", color: "#e5e5e5" }} className="markdown-body">
                                        <ReactMarkdown>{fileContent}</ReactMarkdown>
                                    </div>
                                ) : (
                                    <textarea
                                        style={{
                                            width: "100%",
                                            height: "100%",
                                            background: "#0f0f0f",
                                            color: "#e5e5e5",
                                            border: "none",
                                            padding: "16px",
                                            fontFamily: "monospace",
                                            fontSize: "14px",
                                            resize: "none",
                                            outline: "none",
                                        }}
                                        value={fileContent}
                                        onChange={(e) => setFileContent(e.target.value)}
                                        spellCheck={false}
                                    />
                                )}
                            </div>
                        </>
                    ) : (
                        <div style={{ display: "flex", alignItems: "center", justifyContent: "center", height: "100%", color: "#666" }}>
                            <Space direction="vertical" align="center">
                                <FolderOpenOutlined style={{ fontSize: 48 }} />
                                <Text type="secondary">Seleccioná un archivo para ver su contenido</Text>
                            </Space>
                        </div>
                    )}
                </div>
            </div>
        </>
    );
}
