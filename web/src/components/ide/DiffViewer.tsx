import { DiffEditor } from "@monaco-editor/react";
import type { DiffTab } from "./IdePanel";

interface DiffViewerProps {
  diff: DiffTab;
}

export function DiffViewer({ diff }: DiffViewerProps) {
  return (
    <DiffEditor
      original={diff.original}
      modified={diff.modified}
      language={diff.language}
      theme="vs-dark"
      options={{
        readOnly: true,
        renderSideBySide: true,
        fontSize: 14,
        fontFamily: "'JetBrains Mono', 'Fira Code', 'Cascadia Code', monospace",
        minimap: { enabled: false },
        scrollBeyondLastLine: false,
        automaticLayout: true,
        padding: { top: 8 },
      }}
    />
  );
}
