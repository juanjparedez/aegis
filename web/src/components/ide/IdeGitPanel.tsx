import { useState, useCallback, useEffect } from "react";
import { Input, Button, Tooltip, message, Spin } from "antd";
import {
  PlusOutlined,
  MinusOutlined,
  SyncOutlined,
  CloudUploadOutlined,
  CloudDownloadOutlined,
  CheckCircleOutlined,
  InboxOutlined,
} from "@ant-design/icons";
import { gitStage, gitUnstage, gitCommit, gitPull, gitPush, fetchGitLog } from "../../services/api";
import type { GitStatus, GitLogEntry } from "../../types";

interface IdeGitPanelProps {
  projectId: string | null;
  gitStatus: GitStatus | null;
  onRefresh: () => void;
  onOpenDiff: (filePath: string) => void;
}

export function IdeGitPanel({ projectId, gitStatus, onRefresh, onOpenDiff }: IdeGitPanelProps) {
  const [commitMsg, setCommitMsg] = useState("");
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [recentCommits, setRecentCommits] = useState<GitLogEntry[]>([]);

  useEffect(() => {
    if (!projectId) return;
    fetchGitLog(projectId, 10).then(setRecentCommits).catch(() => {});
  }, [projectId, gitStatus]);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    onRefresh();
    setTimeout(() => setRefreshing(false), 600);
  }, [onRefresh]);

  const handleStage = useCallback(async (files: string[]) => {
    if (!projectId) return;
    try {
      await gitStage(projectId, files);
      onRefresh();
    } catch {
      message.error("Error al agregar al stage");
    }
  }, [projectId, onRefresh]);

  const handleUnstage = useCallback(async (files: string[]) => {
    if (!projectId) return;
    try {
      await gitUnstage(projectId, files);
      onRefresh();
    } catch {
      message.error("Error al quitar del stage");
    }
  }, [projectId, onRefresh]);

  const handleCommit = useCallback(async () => {
    if (!projectId || !commitMsg.trim()) return;
    if (!gitStatus?.staged?.length) {
      message.warning("No hay archivos en stage para commit");
      return;
    }
    setLoading(true);
    try {
      const files = gitStatus.staged.map((f) => f.path);
      await gitCommit(projectId, commitMsg.trim(), files);
      setCommitMsg("");
      message.success("Commit exitoso");
      onRefresh();
    } catch {
      message.error("Error al hacer commit");
    } finally {
      setLoading(false);
    }
  }, [projectId, commitMsg, gitStatus, onRefresh]);

  const handlePull = useCallback(async () => {
    if (!projectId) return;
    setLoading(true);
    try {
      await gitPull(projectId);
      message.success("Pull exitoso");
      onRefresh();
    } catch {
      message.error("Error al hacer pull");
    } finally {
      setLoading(false);
    }
  }, [projectId, onRefresh]);

  const handlePush = useCallback(async () => {
    if (!projectId) return;
    setLoading(true);
    try {
      await gitPush(projectId);
      message.success("Push exitoso");
      onRefresh();
    } catch {
      message.error("Error al hacer push");
    } finally {
      setLoading(false);
    }
  }, [projectId, onRefresh]);

  if (!projectId) {
    return (
      <div style={{ padding: 32, color: "#555", textAlign: "center", fontSize: 12 }}>
        <InboxOutlined style={{ fontSize: 28, marginBottom: 8, display: "block" }} />
        Selecciona un proyecto
      </div>
    );
  }

  if (!gitStatus?.isGitRepo) {
    return (
      <div style={{ padding: 32, color: "#555", textAlign: "center", fontSize: 12 }}>
        <InboxOutlined style={{ fontSize: 28, marginBottom: 8, display: "block" }} />
        No es un repositorio git
      </div>
    );
  }

  const totalChanges = (gitStatus.staged?.length || 0) + (gitStatus.modified?.length || 0) + (gitStatus.untracked?.length || 0);
  const hasNoChanges = totalChanges === 0 && (!gitStatus.conflicts || gitStatus.conflicts.length === 0);

  return (
    <div style={{
      height: "100%",
      display: "flex",
      flexDirection: "column",
      background: "#141414",
      color: "#d4d4d4",
      overflow: "hidden",
    }}>
      {/* Header with actions */}
      <div style={{
        padding: "6px 8px",
        borderBottom: "1px solid #252525",
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
      }}>
        <span style={{ fontWeight: 600, fontSize: 12, color: "#ccc" }}>
          Source Control
          {totalChanges > 0 && (
            <span style={{ color: "#888", fontWeight: 400, marginLeft: 6 }}>{totalChanges}</span>
          )}
        </span>
        <div style={{ display: "flex", gap: 2 }}>
          <Tooltip title="Refresh">
            <Button
              type="text"
              icon={<SyncOutlined spin={refreshing} />}
              size="small"
              onClick={handleRefresh}
              style={{ color: "#999", height: 22, width: 22 }}
            />
          </Tooltip>
          <Tooltip title="Pull">
            <Button
              type="text"
              icon={<CloudDownloadOutlined />}
              size="small"
              onClick={handlePull}
              loading={loading}
              style={{ color: "#999", height: 22, width: 22 }}
            />
          </Tooltip>
          <Tooltip title="Push">
            <Button
              type="text"
              icon={<CloudUploadOutlined />}
              size="small"
              onClick={handlePush}
              loading={loading}
              style={{ color: "#999", height: 22, width: 22 }}
            />
          </Tooltip>
        </div>
      </div>

      <div style={{ flex: 1, overflow: "auto" }}>
        {/* Commit message */}
        <div style={{ padding: "8px" }}>
          <Input.TextArea
            placeholder="Mensaje de commit (Ctrl+Enter para confirmar)"
            value={commitMsg}
            onChange={(e) => setCommitMsg(e.target.value)}
            autoSize={{ minRows: 2, maxRows: 4 }}
            style={{
              background: "#1a1a1a",
              border: "1px solid #333",
              color: "#d4d4d4",
              fontSize: 12,
              borderRadius: 4,
            }}
            onKeyDown={(e) => {
              if (e.ctrlKey && e.key === "Enter") {
                handleCommit();
              }
            }}
          />
          <Button
            type="primary"
            size="small"
            block
            style={{ marginTop: 4, fontSize: 12, height: 26 }}
            disabled={!commitMsg.trim() || !gitStatus.staged?.length}
            loading={loading}
            onClick={handleCommit}
          >
            Commit ({gitStatus.staged?.length || 0} staged)
          </Button>
        </div>

        {/* Empty state */}
        {hasNoChanges && (
          <div style={{ padding: "24px 16px", textAlign: "center" }}>
            <CheckCircleOutlined style={{ fontSize: 24, color: "#52c41a", marginBottom: 8, display: "block" }} />
            <div style={{ color: "#666", fontSize: 12 }}>Sin cambios</div>
            <div style={{ color: "#444", fontSize: 11, marginTop: 4 }}>El directorio de trabajo esta limpio</div>
          </div>
        )}

        {/* Staged Changes */}
        {gitStatus.staged && gitStatus.staged.length > 0 && (
          <GitFileSection
            title="Staged Changes"
            files={gitStatus.staged.map((f) => ({ path: f.path, status: f.status }))}
            color="#73c991"
            action={{
              icon: <MinusOutlined />,
              tooltip: "Unstage",
              onClick: (path) => handleUnstage([path]),
            }}
            onClickFile={onOpenDiff}
          />
        )}

        {/* Changes (modified) */}
        {gitStatus.modified && gitStatus.modified.length > 0 && (
          <GitFileSection
            title="Changes"
            files={gitStatus.modified.map((f) => ({ path: f.path, status: f.status }))}
            color="#e2b93d"
            action={{
              icon: <PlusOutlined />,
              tooltip: "Stage",
              onClick: (path) => handleStage([path]),
            }}
            onClickFile={onOpenDiff}
          />
        )}

        {/* Untracked */}
        {gitStatus.untracked && gitStatus.untracked.length > 0 && (
          <GitFileSection
            title="Untracked"
            files={gitStatus.untracked.map((p) => ({ path: p, status: "?" }))}
            color="#73c991"
            action={{
              icon: <PlusOutlined />,
              tooltip: "Stage",
              onClick: (path) => handleStage([path]),
            }}
            onClickFile={onOpenDiff}
          />
        )}

        {/* Conflicts */}
        {gitStatus.conflicts && gitStatus.conflicts.length > 0 && (
          <GitFileSection
            title="Merge Conflicts"
            files={gitStatus.conflicts.map((p) => ({ path: p, status: "C" }))}
            color="#f44747"
            onClickFile={onOpenDiff}
          />
        )}

        {/* Recent commits */}
        {recentCommits.length > 0 && (
          <div style={{ padding: "4px 0" }}>
            <div style={{
              padding: "4px 12px",
              fontSize: 11,
              fontWeight: 600,
              color: "#666",
              textTransform: "uppercase",
              letterSpacing: 0.5,
            }}>
              Recent Commits
            </div>
            {recentCommits.map((c) => (
              <div key={c.hash} style={{
                padding: "3px 12px",
                fontSize: 11,
                color: "#888",
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
              }}>
                <span style={{ color: "#569cd6", marginRight: 6, fontFamily: "monospace", fontSize: 10 }}>{c.hash.slice(0, 7)}</span>
                <span>{c.message}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {loading && (
        <div style={{ padding: 8, textAlign: "center" }}>
          <Spin size="small" />
        </div>
      )}
    </div>
  );
}

// --- Section for file list ---
function GitFileSection({ title, files, color, action, onClickFile }: {
  title: string;
  files: { path: string; status: string }[];
  color: string;
  action?: {
    icon: React.ReactNode;
    tooltip: string;
    onClick: (path: string) => void;
  };
  onClickFile?: (path: string) => void;
}) {
  return (
    <div style={{ padding: "2px 0" }}>
      <div style={{
        padding: "4px 12px",
        fontSize: 11,
        fontWeight: 600,
        color: "#666",
        textTransform: "uppercase",
        letterSpacing: 0.5,
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
      }}>
        <span>{title} ({files.length})</span>
        {action && files.length > 1 && (
          <Tooltip title={`${action.tooltip} all`}>
            <Button
              type="text"
              icon={action.icon}
              size="small"
              style={{ height: 18, width: 18, minWidth: 18, color: "#888" }}
              onClick={() => files.forEach((f) => action.onClick(f.path))}
            />
          </Tooltip>
        )}
      </div>
      {files.map((f) => (
        <div
          key={f.path}
          style={{
            padding: "2px 12px",
            fontSize: 12,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            cursor: "pointer",
            borderRadius: 3,
            margin: "0 4px",
          }}
          onClick={() => onClickFile?.(f.path)}
          onMouseEnter={(e) => (e.currentTarget.style.background = "#1e1e1e")}
          onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
        >
          <span style={{
            flex: 1,
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
            direction: "rtl",
            textAlign: "left",
          }}>
            <span style={{ direction: "ltr", unicodeBidi: "bidi-override" }}>
              {f.path.split("/").pop()}
              <span style={{ color: "#555", marginLeft: 6, fontSize: 10 }}>
                {f.path.includes("/") ? f.path.split("/").slice(0, -1).join("/") : ""}
              </span>
            </span>
          </span>
          <div style={{ display: "flex", alignItems: "center", gap: 2, flexShrink: 0 }}>
            <span style={{ color, fontWeight: 600, fontSize: 11, width: 14, textAlign: "center" }}>
              {f.status}
            </span>
            {action && (
              <Tooltip title={action.tooltip}>
                <Button
                  type="text"
                  icon={action.icon}
                  size="small"
                  style={{ height: 18, width: 18, minWidth: 18, color: "#888" }}
                  onClick={(e) => { e.stopPropagation(); action.onClick(f.path); }}
                />
              </Tooltip>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
