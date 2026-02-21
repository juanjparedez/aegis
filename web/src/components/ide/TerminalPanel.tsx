import { useState, useRef, useCallback, useEffect } from "react";
import { Tabs, Button, Tooltip, Popconfirm, message } from "antd";
import { PlusOutlined, ClearOutlined, CloseOutlined, ReloadOutlined } from "@ant-design/icons";
import { TerminalInstance, type TerminalInstanceHandle } from "./TerminalInstance";
import type { TerminalSession } from "../../types";

interface LocalSession extends TerminalSession {
  exited?: boolean;
  exitCode?: number;
}

interface TerminalPanelProps {
  defaultCwd: string;
  wsConnected: boolean;
  onWsConnect: () => void;
  wsSend: (event: string, data: Record<string, unknown>) => void;
  wsAddHandler: (handler: (event: string, data: any) => void) => () => void;
  fontSize?: number;
}

export function TerminalPanel({ defaultCwd, wsConnected, onWsConnect, wsSend, wsAddHandler, fontSize = 14 }: TerminalPanelProps) {
  const [sessions, setSessions] = useState<LocalSession[]>([]);
  const [activeKey, setActiveKey] = useState<string>("");
  const outputRefs = useRef<Map<string, React.MutableRefObject<((data: string) => void) | null>>>(new Map());
  const termHandles = useRef<Map<string, TerminalInstanceHandle>>(new Map());
  const nextNum = useRef(1);
  const wsConnectedRef = useRef(wsConnected);

  useEffect(() => {
    wsConnectedRef.current = wsConnected;
  }, [wsConnected]);

  useEffect(() => {
    const remove = wsAddHandler((event, data) => {
      switch (event) {
        case "terminal:created": {
          const name = `Terminal ${nextNum.current++}`;
          setSessions((prev) => [...prev, { id: data.sessionId, cwd: data.cwd, createdAt: Date.now(), name }]);
          setActiveKey(data.sessionId);
          break;
        }
        case "terminal:output": {
          const ref = outputRefs.current.get(data.sessionId);
          ref?.current?.(data.data);
          break;
        }
        case "terminal:exit": {
          const code = data.code ?? 0;
          const ref = outputRefs.current.get(data.sessionId);
          ref?.current?.(`\r\n\x1b[90m[Proceso terminado (codigo: ${code})]\x1b[0m\r\n`);
          setSessions((prev) =>
            prev.map((s) => s.id === data.sessionId ? { ...s, exited: true, exitCode: code } : s)
          );
          break;
        }
        case "terminal:error": {
          message.error(data.error || "Error en terminal");
          break;
        }
      }
    });
    return remove;
  }, [wsAddHandler]);

  useEffect(() => {
    if (sessions.length > 0 && !sessions.find((s) => s.id === activeKey)) {
      setActiveKey(sessions[sessions.length - 1].id);
    }
  }, [sessions, activeKey]);

  const createTerminal = useCallback(() => {
    const doCreate = () => {
      wsSend("terminal:create", { cwd: defaultCwd, cols: 80, rows: 24 });
    };

    if (wsConnectedRef.current) {
      doCreate();
      return;
    }

    onWsConnect();
    let attempts = 0;
    const maxAttempts = 20;
    const interval = setInterval(() => {
      attempts++;
      if (wsConnectedRef.current) {
        clearInterval(interval);
        doCreate();
      } else if (attempts >= maxAttempts) {
        clearInterval(interval);
        message.error("No se pudo conectar al servidor de terminal");
      }
    }, 200);
  }, [onWsConnect, wsSend, defaultCwd]);

  const killTerminal = useCallback((sessionId: string) => {
    wsSend("terminal:kill", { sessionId });
    setSessions((prev) => prev.filter((s) => s.id !== sessionId));
    outputRefs.current.delete(sessionId);
    termHandles.current.delete(sessionId);
  }, [wsSend]);

  const restartTerminal = useCallback((sessionId: string) => {
    setSessions((prev) => prev.filter((s) => s.id !== sessionId));
    outputRefs.current.delete(sessionId);
    termHandles.current.delete(sessionId);
    createTerminal();
  }, [createTerminal]);

  const clearTerminal = useCallback((sessionId: string) => {
    const handle = termHandles.current.get(sessionId);
    handle?.clear();
  }, []);

  const removeSession = useCallback((sessionId: string) => {
    setSessions((prev) => prev.filter((s) => s.id !== sessionId));
    outputRefs.current.delete(sessionId);
    termHandles.current.delete(sessionId);
  }, []);

  const getOutputRef = (sessionId: string) => {
    if (!outputRefs.current.has(sessionId)) {
      outputRefs.current.set(sessionId, { current: null });
    }
    return outputRefs.current.get(sessionId)!;
  };

  const handleEdit = useCallback((_targetKey: React.MouseEvent | React.KeyboardEvent | string, action: "add" | "remove") => {
    if (action === "add") createTerminal();
  }, [createTerminal]);

  const tabItems = sessions.map((session) => ({
    key: session.id,
    label: (
      <span style={{ display: "flex", alignItems: "center", gap: 4 }}>
        {session.exited && (
          <Tooltip title="Reiniciar">
            <ReloadOutlined
              style={{ color: "#52c41a", fontSize: 11 }}
              onClick={(e) => { e.stopPropagation(); restartTerminal(session.id); }}
            />
          </Tooltip>
        )}
        <span style={{ color: session.exited ? "#666" : "#d4d4d4", fontSize: 12 }}>
          {session.name || session.id.slice(0, 8)}
        </span>
      </span>
    ),
    closable: false,
    children: (
      <div style={{ height: "100%", padding: "4px 0 0 4px" }}>
        <TerminalInstance
          sessionId={session.id}
          outputRef={getOutputRef(session.id)}
          fontSize={fontSize}
          onData={(data) => {
            if (!session.exited) wsSend("terminal:input", { sessionId: session.id, data });
          }}
          onResize={(cols, rows) => {
            if (!session.exited) wsSend("terminal:resize", { sessionId: session.id, cols, rows });
          }}
          ref={(handle) => { if (handle) termHandles.current.set(session.id, handle); }}
        />
      </div>
    ),
  }));

  // Connection status indicator
  const connectionStatus = wsConnected
    ? null
    : <span style={{ fontSize: 11, color: "#faad14", marginRight: 8 }}>Conectando...</span>;

  return (
    <div style={{ height: "100%", display: "flex", flexDirection: "column", background: "#0a0a0a" }}>
      {sessions.length === 0 ? (
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", height: "100%", gap: 8 }}>
          {!wsConnected && (
            <span style={{ fontSize: 11, color: "#666" }}>Conectando al servidor...</span>
          )}
          <Button
            type="primary"
            size="small"
            icon={<PlusOutlined />}
            onClick={createTerminal}
            style={{ borderRadius: 6 }}
          >
            Nueva Terminal
          </Button>
        </div>
      ) : (
        <Tabs
          type="editable-card"
          activeKey={activeKey}
          onChange={setActiveKey}
          onEdit={handleEdit}
          size="small"
          style={{ height: "100%", flex: 1 }}
          tabBarStyle={{ margin: 0, background: "#111111", borderBottom: "1px solid #252525", minHeight: 32 }}
          tabBarExtraContent={{
            right: (
              <div style={{ display: "flex", alignItems: "center", gap: 2, paddingRight: 6 }}>
                {connectionStatus}
                <Tooltip title="Limpiar">
                  <Button type="text" icon={<ClearOutlined />} size="small" onClick={() => clearTerminal(activeKey)} style={{ color: "#888", fontSize: 12 }} />
                </Tooltip>
                {(() => {
                  const activeSession = sessions.find((s) => s.id === activeKey);
                  if (!activeSession) return null;
                  if (activeSession.exited) {
                    return (
                      <Tooltip title="Cerrar">
                        <Button type="text" icon={<CloseOutlined />} size="small" onClick={() => removeSession(activeKey)} style={{ color: "#888", fontSize: 12 }} />
                      </Tooltip>
                    );
                  }
                  return (
                    <Popconfirm title="Cerrar terminal activa?" onConfirm={() => killTerminal(activeKey)} okText="Si" cancelText="No">
                      <Tooltip title="Cerrar">
                        <Button type="text" icon={<CloseOutlined />} size="small" danger style={{ fontSize: 12 }} />
                      </Tooltip>
                    </Popconfirm>
                  );
                })()}
                <Tooltip title="Nueva terminal">
                  <Button type="text" icon={<PlusOutlined />} size="small" onClick={createTerminal} style={{ color: "#888", fontSize: 12 }} />
                </Tooltip>
              </div>
            ),
          }}
          items={tabItems}
        />
      )}
    </div>
  );
}
