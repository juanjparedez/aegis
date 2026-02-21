import { useState, useCallback } from "react";
import { Tooltip, Popover, List, message } from "antd";
import { CodeOutlined, BranchesOutlined, LoadingOutlined, SettingOutlined } from "@ant-design/icons";
import { fetchGitBranches, gitCheckout } from "../../services/api";
import type { GitStatus } from "../../types";
import type { IdeConfig } from "./IdePanel";

interface IdeStatusBarProps {
  gitStatus: GitStatus | null;
  terminalCollapsed: boolean;
  onToggleTerminal: () => void;
  projectId?: string | null;
  onBranchChanged?: () => void;
  config?: IdeConfig;
  onToggleConfig?: () => void;
}

export function IdeStatusBar({ gitStatus, terminalCollapsed, onToggleTerminal, projectId, onBranchChanged, config, onToggleConfig }: IdeStatusBarProps) {
  const [branchPopoverOpen, setBranchPopoverOpen] = useState(false);
  const [branches, setBranches] = useState<string[]>([]);
  const [loadingBranches, setLoadingBranches] = useState(false);
  const [switchingBranch, setSwitchingBranch] = useState(false);

  const modifiedCount = (gitStatus?.modified?.length || 0);
  const untrackedCount = (gitStatus?.untracked?.length || 0);
  const stagedCount = (gitStatus?.staged?.length || 0);

  const loadBranches = useCallback(async () => {
    if (!projectId) return;
    setLoadingBranches(true);
    try {
      const data = await fetchGitBranches(projectId);
      setBranches(data.branches);
    } catch {
      setBranches([]);
    } finally {
      setLoadingBranches(false);
    }
  }, [projectId]);

  const handleBranchClick = useCallback(() => {
    if (!projectId || !gitStatus?.isGitRepo) return;
    loadBranches();
    setBranchPopoverOpen(true);
  }, [projectId, gitStatus, loadBranches]);

  const handleCheckout = useCallback(async (branch: string) => {
    if (!projectId) return;
    setSwitchingBranch(true);
    try {
      await gitCheckout(projectId, branch);
      message.success(`Cambiado a ${branch}`);
      setBranchPopoverOpen(false);
      onBranchChanged?.();
    } catch {
      message.error(`Error al cambiar a ${branch}`);
    } finally {
      setSwitchingBranch(false);
    }
  }, [projectId, onBranchChanged]);

  const branchContent = (
    <div style={{ width: 200, maxHeight: 300, overflow: "auto" }}>
      {loadingBranches ? (
        <div style={{ textAlign: "center", padding: 16 }}><LoadingOutlined /></div>
      ) : (
        <List
          size="small"
          dataSource={branches}
          renderItem={(branch) => (
            <List.Item
              style={{
                cursor: branch === gitStatus?.branch ? "default" : "pointer",
                padding: "4px 8px",
                background: branch === gitStatus?.branch ? "#1668dc22" : undefined,
                fontWeight: branch === gitStatus?.branch ? 600 : undefined,
              }}
              onClick={() => {
                if (branch !== gitStatus?.branch && !switchingBranch) handleCheckout(branch);
              }}
            >
              <span style={{ fontSize: 12 }}>
                {branch === gitStatus?.branch && <BranchesOutlined style={{ marginRight: 4 }} />}
                {branch}
              </span>
            </List.Item>
          )}
        />
      )}
    </div>
  );

  return (
    <div style={{
      height: 24,
      flexShrink: 0,
      background: "#1668dc",
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      padding: "0 8px",
      fontSize: 11,
      color: "#fff",
      fontFamily: "'Segoe UI', system-ui, sans-serif",
    }}>
      {/* Left: branch + sync */}
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        {gitStatus?.isGitRepo && (
          <Popover
            content={branchContent}
            trigger="click"
            open={branchPopoverOpen}
            onOpenChange={setBranchPopoverOpen}
            placement="topLeft"
          >
            <Tooltip title="Cambiar branch">
              <span
                onClick={handleBranchClick}
                style={{ display: "flex", alignItems: "center", gap: 4, cursor: "pointer" }}
              >
                <BranchesOutlined style={{ fontSize: 11 }} />
                <span>{gitStatus.branch}</span>
                {switchingBranch && <LoadingOutlined style={{ fontSize: 9 }} />}
              </span>
            </Tooltip>
          </Popover>
        )}
        {gitStatus && (gitStatus.ahead > 0 || gitStatus.behind > 0) && (
          <span style={{ opacity: 0.8 }}>
            {gitStatus.ahead > 0 && `\u2191${gitStatus.ahead}`}
            {gitStatus.ahead > 0 && gitStatus.behind > 0 && " "}
            {gitStatus.behind > 0 && `\u2193${gitStatus.behind}`}
          </span>
        )}
      </div>

      {/* Center: change counts + editor info */}
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        {gitStatus && stagedCount > 0 && (
          <span style={{ opacity: 0.8 }}>{stagedCount} staged</span>
        )}
        {gitStatus && modifiedCount > 0 && (
          <span style={{ opacity: 0.8 }}>{modifiedCount} modified</span>
        )}
        {gitStatus && untrackedCount > 0 && (
          <span style={{ opacity: 0.8 }}>{untrackedCount} untracked</span>
        )}
        {config && (
          <>
            <span style={{ opacity: 0.5 }}>|</span>
            <span style={{ opacity: 0.7 }}>Tab: {config.tabSize}</span>
            <span style={{ opacity: 0.7 }}>UTF-8</span>
          </>
        )}
      </div>

      {/* Right: terminal toggle + config */}
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <Tooltip title={terminalCollapsed ? "Mostrar Terminal (Ctrl+`)" : "Ocultar Terminal (Ctrl+`)"}>
          <span
            onClick={onToggleTerminal}
            style={{
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              gap: 4,
              opacity: terminalCollapsed ? 0.6 : 1,
              transition: "opacity 0.15s",
            }}
          >
            <CodeOutlined style={{ fontSize: 11 }} />
            <span>Terminal</span>
          </span>
        </Tooltip>
        {onToggleConfig && (
          <Tooltip title="Configuracion">
            <span
              onClick={onToggleConfig}
              style={{ cursor: "pointer", display: "flex", alignItems: "center", opacity: 0.7 }}
            >
              <SettingOutlined style={{ fontSize: 11 }} />
            </span>
          </Tooltip>
        )}
      </div>
    </div>
  );
}
