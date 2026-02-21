import { useMemo } from "react";
import { Typography, Image, Space, Button, Tooltip, message } from "antd";
import { UserOutlined, RobotOutlined, CopyOutlined, EditOutlined, ReloadOutlined } from "@ant-design/icons";
import ReactMarkdown from "react-markdown";
import { Prism as SyntaxHighlighter } from "react-syntax-highlighter";
import { oneDark } from "react-syntax-highlighter/dist/esm/styles/prism";

interface MessageBubbleProps {
  role: "user" | "assistant";
  content: string;
  images?: { mediaType: string; data: string }[];
  createdAt?: number;
  modelUsed?: string;
  durationMs?: number;
  attempts?: Array<{ llm: string; durationMs?: number; success: boolean; error?: string }>;
  streaming?: boolean;
  onEdit?: (content: string) => void;
  onRetry?: () => void;
}

const markdownStyles: Record<string, React.CSSProperties> = {
  p: { margin: "0 0 8px 0", lineHeight: 1.7 },
  pLast: { margin: 0, lineHeight: 1.7 },
  pre: { margin: "8px 0", borderRadius: 8, overflow: "auto" },
  code: {
    background: "#2a2a2a",
    padding: "2px 6px",
    borderRadius: 4,
    fontSize: 13,
    color: "#e06c75",
  },
  ul: { margin: "4px 0", paddingLeft: 20 },
  ol: { margin: "4px 0", paddingLeft: 20 },
  li: { marginBottom: 2 },
  blockquote: {
    borderLeft: "3px solid #1668dc",
    margin: "8px 0",
    padding: "4px 12px",
    color: "#a3a3a3",
  },
  table: {
    borderCollapse: "collapse" as const,
    width: "100%",
    margin: "8px 0",
    fontSize: 13,
  },
  th: {
    border: "1px solid #303030",
    padding: "6px 10px",
    background: "#1a1a1a",
    textAlign: "left" as const,
  },
  td: {
    border: "1px solid #303030",
    padding: "6px 10px",
  },
  a: { color: "#1890ff" },
  h1: { fontSize: 18, fontWeight: 600, margin: "12px 0 6px" },
  h2: { fontSize: 16, fontWeight: 600, margin: "10px 0 4px" },
  h3: { fontSize: 14, fontWeight: 600, margin: "8px 0 4px" },
};

function MarkdownContent({ content }: { content: string }) {
  return (
    <ReactMarkdown
      components={{
        code({ className, children, ...props }) {
          const match = /language-(\w+)/.exec(className || "");
          const codeString = String(children).replace(/\n$/, "");

          if (match) {
            return (
              <div style={{ position: "relative" }}>
                <div style={{
                  position: "absolute",
                  top: 4,
                  right: 8,
                  fontSize: 11,
                  color: "#666",
                  textTransform: "uppercase",
                }}>
                  {match[1]}
                </div>
                <SyntaxHighlighter
                  style={oneDark}
                  language={match[1]}
                  PreTag="div"
                  customStyle={{
                    margin: "8px 0",
                    borderRadius: 8,
                    fontSize: 13,
                    padding: "12px 14px",
                  }}
                >
                  {codeString}
                </SyntaxHighlighter>
              </div>
            );
          }

          return (
            <code style={markdownStyles.code} {...props}>
              {children}
            </code>
          );
        },
        p({ children }) {
          return <p style={markdownStyles.p}>{children}</p>;
        },
        ul({ children }) {
          return <ul style={markdownStyles.ul}>{children}</ul>;
        },
        ol({ children }) {
          return <ol style={markdownStyles.ol}>{children}</ol>;
        },
        li({ children }) {
          return <li style={markdownStyles.li}>{children}</li>;
        },
        blockquote({ children }) {
          return <blockquote style={markdownStyles.blockquote}>{children}</blockquote>;
        },
        table({ children }) {
          return <table style={markdownStyles.table}>{children}</table>;
        },
        th({ children }) {
          return <th style={markdownStyles.th}>{children}</th>;
        },
        td({ children }) {
          return <td style={markdownStyles.td}>{children}</td>;
        },
        a({ href, children }) {
          return <a href={href} target="_blank" rel="noopener noreferrer" style={markdownStyles.a}>{children}</a>;
        },
        h1({ children }) {
          return <h1 style={markdownStyles.h1}>{children}</h1>;
        },
        h2({ children }) {
          return <h2 style={markdownStyles.h2}>{children}</h2>;
        },
        h3({ children }) {
          return <h3 style={markdownStyles.h3}>{children}</h3>;
        },
      }}
    >
      {content}
    </ReactMarkdown>
  );
}

function formatDuration(ms: number): string {
  if (ms < 1000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}

export function MessageBubble({ role, content, images, createdAt, modelUsed, durationMs, attempts, streaming, onEdit, onRetry }: MessageBubbleProps) {
  const isUser = role === "user";
  const [messageApi, contextHolder] = message.useMessage();

  const timestamp = createdAt
    ? new Date(createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
    : undefined;

  const metaLine = useMemo(() => {
    const parts: string[] = [];
    if (timestamp) parts.push(timestamp);
    if (modelUsed) parts.push(modelUsed);
    if (durationMs) parts.push(formatDuration(durationMs));
    return parts.join(" \u00b7 ");
  }, [timestamp, modelUsed, durationMs]);

  const attemptsTooltip = useMemo(() => {
    if (!attempts || attempts.length === 0) return null;
    return attempts
      .slice(-5)
      .map((a) => `${a.llm} ${a.success ? "\u2713" : "\u2717"}${a.durationMs ? ` ${a.durationMs}ms` : ""}`)
      .join("\n");
  }, [attempts]);

  const handleCopy = () => {
    navigator.clipboard.writeText(content);
    messageApi.success("Copiado al portapapeles");
  };

  const renderedContent = useMemo(() => {
    if (isUser) {
      return (
        <Typography.Text style={{ color: "#e5e5e5", lineHeight: 1.7 }}>
          {content}
        </Typography.Text>
      );
    }
    return (
      <div style={{ color: "#e5e5e5", lineHeight: 1.7, wordBreak: "break-word" }}>
        <MarkdownContent content={content} />
      </div>
    );
  }, [content, isUser]);

  // Assistant messages: full-width, subtle bg
  if (!isUser) {
    return (
      <div
        className="message-row message-enter"
        style={{
          padding: "20px 0",
          borderBottom: "1px solid #1a1a1a",
        }}
      >
        {contextHolder}
        <div style={{ maxWidth: 800, margin: "0 auto" }}>
          <div style={{ display: "flex", gap: 14, alignItems: "flex-start" }}>
            {/* Avatar */}
            <div
              style={{
                width: 28,
                height: 28,
                borderRadius: "50%",
                background: "linear-gradient(135deg, #1a2332, #2a3a4a)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                flexShrink: 0,
                marginTop: 2,
              }}
            >
              <RobotOutlined style={{ color: "#4a90d9", fontSize: 14 }} />
            </div>

            {/* Content */}
            <div style={{ flex: 1, minWidth: 0 }}>
              {renderedContent}
              {streaming && <span className="streaming-dot" style={{ fontSize: 18, marginLeft: 2 }}>{"\u25cf"}</span>}

              {/* Meta + actions row */}
              {!streaming && (
                <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 6 }}>
                  {metaLine && (
                    <Tooltip title={attemptsTooltip} placement="top">
                      <Typography.Text style={{ color: "#595959", fontSize: 11, cursor: attemptsTooltip ? "help" : "default" }}>
                        {metaLine}
                      </Typography.Text>
                    </Tooltip>
                  )}
                  <Space size={2} className="message-actions">
                    <Button type="text" size="small" icon={<CopyOutlined />} onClick={handleCopy} style={{ color: "#595959", fontSize: 12 }} />
                    {onRetry && (
                      <Button type="text" size="small" icon={<ReloadOutlined />} onClick={onRetry} style={{ color: "#595959", fontSize: 12 }} />
                    )}
                  </Space>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // User messages: right-aligned bubble
  return (
    <div
      className="message-row message-enter"
      style={{
        padding: "12px 0",
        display: "flex",
        justifyContent: "flex-end",
      }}
    >
      {contextHolder}
      <div style={{ maxWidth: 680, display: "flex", gap: 12, alignItems: "flex-start" }}>
        {/* Content */}
        <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end" }}>
          {images && images.length > 0 && (
            <div style={{ marginBottom: 8, display: "flex", flexWrap: "wrap", gap: 6, justifyContent: "flex-end" }}>
              {images.map((img, idx) => (
                <Image
                  key={idx}
                  src={`data:${img.mediaType};base64,${img.data}`}
                  width={150}
                  style={{ borderRadius: 10 }}
                />
              ))}
            </div>
          )}
          <div
            style={{
              background: "rgba(22, 104, 220, 0.1)",
              border: "1px solid rgba(22, 104, 220, 0.15)",
              borderRadius: 18,
              borderBottomRightRadius: 4,
              padding: "10px 16px",
              wordBreak: "break-word",
            }}
          >
            {renderedContent}
          </div>

          {/* Meta + actions */}
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 4 }}>
            {metaLine && (
              <Tooltip title={attemptsTooltip} placement="top">
                <Typography.Text style={{ color: "#595959", fontSize: 11, cursor: attemptsTooltip ? "help" : "default" }}>
                  {metaLine}
                </Typography.Text>
              </Tooltip>
            )}
            <Space size={2} className="message-actions">
              <Button type="text" size="small" icon={<CopyOutlined />} onClick={handleCopy} style={{ color: "#595959", fontSize: 12 }} />
              {onEdit && (
                <Button type="text" size="small" icon={<EditOutlined />} onClick={() => onEdit(content)} style={{ color: "#595959", fontSize: 12 }} />
              )}
            </Space>
          </div>
        </div>

        {/* Avatar */}
        <div
          style={{
            width: 28,
            height: 28,
            borderRadius: "50%",
            background: "linear-gradient(135deg, #1668dc, #4a90d9)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            flexShrink: 0,
            marginTop: 2,
          }}
        >
          <UserOutlined style={{ color: "#fff", fontSize: 13 }} />
        </div>
      </div>
    </div>
  );
}
