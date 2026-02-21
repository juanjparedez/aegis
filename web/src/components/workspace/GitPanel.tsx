import { useState, useEffect } from "react";
import { Card, Typography, List, Tag, Button, Input, Space, Checkbox, message, Spin, Empty } from "antd";
import { BranchesOutlined, SyncOutlined, PlusOutlined, CheckOutlined } from "@ant-design/icons";
import type { GitStatus, GitBranches, GitLogEntry } from "../../types";
import { fetchGitStatus, fetchGitBranches, fetchGitLog, gitCheckout, gitCreateBranch, gitCommit } from "../../services/api";

interface GitPanelProps {
  projectId: string;
  projectName: string;
}

export function GitPanel({ projectId, projectName }: GitPanelProps) {
  const [status, setStatus] = useState<GitStatus | null>(null);
  const [branches, setBranches] = useState<GitBranches | null>(null);
  const [log, setLog] = useState<GitLogEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [newBranch, setNewBranch] = useState("");
  const [commitMsg, setCommitMsg] = useState("");
  const [selectedFiles, setSelectedFiles] = useState<string[]>([]);

  const refresh = async () => {
    setLoading(true);
    try {
      const [s, b, l] = await Promise.all([
        fetchGitStatus(projectId),
        fetchGitBranches(projectId),
        fetchGitLog(projectId, 10),
      ]);
      setStatus(s);
      setBranches(b);
      setLog(l);
    } catch {
      message.error("Error cargando datos de Git");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refresh();
  }, [projectId]);

  const handleCheckout = async (branch: string) => {
    try {
      await gitCheckout(projectId, branch);
      message.success(`Branch: ${branch}`);
      refresh();
    } catch {
      message.error("Error al cambiar de branch");
    }
  };

  const handleCreateBranch = async () => {
    const name = newBranch.trim();
    if (!name) return;
    try {
      await gitCreateBranch(projectId, name);
      message.success(`Branch creada: ${name}`);
      setNewBranch("");
      refresh();
    } catch {
      message.error("Error al crear branch");
    }
  };

  const handleCommit = async () => {
    const msg = commitMsg.trim();
    if (!msg || selectedFiles.length === 0) {
      message.warning("Seleccioná archivos y escribí un mensaje");
      return;
    }
    try {
      await gitCommit(projectId, msg, selectedFiles);
      message.success("Commit realizado");
      setCommitMsg("");
      setSelectedFiles([]);
      refresh();
    } catch {
      message.error("Error al hacer commit");
    }
  };

  const toggleFile = (path: string) => {
    setSelectedFiles((prev) =>
      prev.includes(path) ? prev.filter((f) => f !== path) : [...prev, path],
    );
  };

  if (loading && !status) {
    return <Spin style={{ display: "block", margin: "40px auto" }} />;
  }

  if (!status) {
    return <Empty description="No se pudo cargar Git" />;
  }

  return (
    <div style={{ padding: 16 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
        <Typography.Title level={5} style={{ margin: 0 }}>
          <BranchesOutlined /> Git — {projectName}
        </Typography.Title>
        <Button icon={<SyncOutlined />} onClick={refresh} loading={loading} size="small">
          Refrescar
        </Button>
      </div>

      <Space direction="vertical" style={{ width: "100%" }} size={16}>
        {/* Current branch */}
        <Card size="small" title="Branch actual">
          <Tag color="blue" style={{ fontSize: 14 }}>{status.branch}</Tag>
        </Card>

        {/* Changed files + commit */}
        <Card size="small" title={`Archivos modificados (${status.files.length})`}>
          {status.files.length === 0 ? (
            <Typography.Text type="secondary">Working tree limpio</Typography.Text>
          ) : (
            <>
              <List
                size="small"
                dataSource={status.files}
                renderItem={(file) => (
                  <List.Item style={{ padding: "4px 0", border: "none" }}>
                    <Checkbox
                      checked={selectedFiles.includes(file.path)}
                      onChange={() => toggleFile(file.path)}
                    >
                      <Tag style={{ fontSize: 11 }}>{file.status}</Tag>
                      <Typography.Text code style={{ fontSize: 12 }}>{file.path}</Typography.Text>
                    </Checkbox>
                  </List.Item>
                )}
              />
              <div style={{ marginTop: 12 }}>
                <Input.TextArea
                  value={commitMsg}
                  onChange={(e) => setCommitMsg(e.target.value)}
                  placeholder="Mensaje de commit..."
                  rows={2}
                  style={{ marginBottom: 8 }}
                />
                <Button
                  type="primary"
                  icon={<CheckOutlined />}
                  onClick={handleCommit}
                  disabled={selectedFiles.length === 0 || !commitMsg.trim()}
                  size="small"
                >
                  Commit ({selectedFiles.length} archivo{selectedFiles.length !== 1 ? "s" : ""})
                </Button>
              </div>
            </>
          )}
        </Card>

        {/* Branches */}
        {branches && (
          <Card size="small" title={`Branches (${branches.branches.length})`}>
            <List
              size="small"
              dataSource={branches.branches}
              renderItem={(branch) => (
                <List.Item
                  style={{ padding: "4px 0", border: "none" }}
                  extra={
                    branch !== branches.current ? (
                      <Button size="small" onClick={() => handleCheckout(branch)}>Checkout</Button>
                    ) : null
                  }
                >
                  <Typography.Text strong={branch === branches.current}>
                    {branch === branches.current ? `* ${branch}` : branch}
                  </Typography.Text>
                </List.Item>
              )}
            />
            <Space style={{ marginTop: 8 }}>
              <Input
                size="small"
                placeholder="Nueva branch..."
                value={newBranch}
                onChange={(e) => setNewBranch(e.target.value)}
                onPressEnter={handleCreateBranch}
              />
              <Button size="small" icon={<PlusOutlined />} onClick={handleCreateBranch}>
                Crear
              </Button>
            </Space>
          </Card>
        )}

        {/* Recent log */}
        <Card size="small" title="Commits recientes">
          <List
            size="small"
            dataSource={log.slice(0, 10)}
            renderItem={(entry) => (
              <List.Item style={{ padding: "4px 0", border: "none" }}>
                <div>
                  <Typography.Text code style={{ fontSize: 11, marginRight: 8 }}>
                    {entry.hash.slice(0, 7)}
                  </Typography.Text>
                  <Typography.Text style={{ fontSize: 13 }}>{entry.message}</Typography.Text>
                  <Typography.Text type="secondary" style={{ fontSize: 11, marginLeft: 8 }}>
                    {entry.author}
                  </Typography.Text>
                </div>
              </List.Item>
            )}
            locale={{ emptyText: "Sin commits" }}
          />
        </Card>
      </Space>
    </div>
  );
}
