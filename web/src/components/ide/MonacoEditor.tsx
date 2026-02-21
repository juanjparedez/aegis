import { useRef, useCallback, useEffect } from "react";
import Editor, { type OnMount } from "@monaco-editor/react";
import type { OpenFile } from "../../types";
import type { IdeConfig } from "./IdePanel";

const EXTENSION_LANGUAGE_MAP: Record<string, string> = {
  ts: "typescript",
  tsx: "typescript",
  js: "javascript",
  jsx: "javascript",
  json: "json",
  md: "markdown",
  css: "css",
  scss: "scss",
  less: "less",
  html: "html",
  htm: "html",
  xml: "xml",
  svg: "xml",
  yaml: "yaml",
  yml: "yaml",
  sh: "shell",
  bash: "shell",
  zsh: "shell",
  py: "python",
  rs: "rust",
  go: "go",
  java: "java",
  kt: "kotlin",
  sql: "sql",
  graphql: "graphql",
  gql: "graphql",
  dockerfile: "dockerfile",
  toml: "ini",
  ini: "ini",
  env: "ini",
  gitignore: "plaintext",
  txt: "plaintext",
};

export function detectLanguage(filename: string): string {
  const lower = filename.toLowerCase();
  if (lower === "dockerfile") return "dockerfile";
  if (lower === "makefile") return "makefile";
  if (lower.endsWith(".d.ts")) return "typescript";
  const ext = lower.split(".").pop() || "";
  return EXTENSION_LANGUAGE_MAP[ext] || "plaintext";
}

interface MonacoEditorProps {
  file: OpenFile | null;
  onChange: (content: string) => void;
  onSave: () => void;
  config?: IdeConfig;
}

export function MonacoEditor({ file, onChange, onSave, config }: MonacoEditorProps) {
  const editorRef = useRef<any>(null);

  const handleMount: OnMount = useCallback((editor, monaco) => {
    editorRef.current = editor;
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS, () => {
      onSave();
    });
    editor.focus();
  }, [onSave]);

  // Update editor options when config changes
  useEffect(() => {
    if (!editorRef.current || !config) return;
    editorRef.current.updateOptions({
      fontSize: config.fontSize,
      wordWrap: config.wordWrap,
      minimap: { enabled: config.minimap },
      tabSize: config.tabSize,
      suggestOnTriggerCharacters: config.autoComplete,
      quickSuggestions: config.autoComplete ? { other: true, comments: false, strings: false } : false,
    });
  }, [config?.fontSize, config?.wordWrap, config?.minimap, config?.tabSize, config?.autoComplete]);

  if (!file) {
    return (
      <div style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        height: "100%",
        color: "#555",
        fontSize: 13,
        background: "#0a0a0a",
      }}>
        Selecciona un archivo para editar
      </div>
    );
  }

  return (
    <Editor
      height="100%"
      language={file.language}
      value={file.content}
      theme="vs-dark"
      onChange={(value) => onChange(value ?? "")}
      onMount={handleMount}
      options={{
        minimap: { enabled: config?.minimap ?? false },
        fontSize: config?.fontSize ?? 14,
        fontFamily: "'JetBrains Mono', 'Fira Code', 'Cascadia Code', monospace",
        scrollBeyondLastLine: false,
        wordWrap: config?.wordWrap ?? "on",
        tabSize: config?.tabSize ?? 2,
        automaticLayout: true,
        renderWhitespace: "selection",
        bracketPairColorization: { enabled: true },
        smoothScrolling: true,
        cursorBlinking: "smooth",
        padding: { top: 8 },
        suggestOnTriggerCharacters: config?.autoComplete ?? true,
        quickSuggestions: (config?.autoComplete ?? true) ? { other: true, comments: false, strings: false } : false,
      }}
    />
  );
}
