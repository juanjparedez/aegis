import { useEffect, useRef, useImperativeHandle, forwardRef } from "react";
import { Terminal } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
import { WebLinksAddon } from "@xterm/addon-web-links";
import "@xterm/xterm/css/xterm.css";

export interface TerminalInstanceHandle {
  clear: () => void;
}

interface TerminalInstanceProps {
  sessionId: string;
  onData: (data: string) => void;
  onResize: (cols: number, rows: number) => void;
  outputRef: React.MutableRefObject<((data: string) => void) | null>;
  fontSize?: number;
}

export const TerminalInstance = forwardRef<TerminalInstanceHandle, TerminalInstanceProps>(
  function TerminalInstance({ sessionId, onData, onResize, outputRef, fontSize = 14 }, ref) {
    const containerRef = useRef<HTMLDivElement>(null);
    const termRef = useRef<Terminal | null>(null);
    const fitRef = useRef<FitAddon | null>(null);

    useImperativeHandle(ref, () => ({
      clear: () => {
        termRef.current?.clear();
      },
    }));

    useEffect(() => {
      if (!containerRef.current) return;

      const term = new Terminal({
        cursorBlink: true,
        fontSize,
        fontFamily: "'JetBrains Mono', 'Fira Code', 'Cascadia Code', monospace",
        theme: {
          background: "#0a0a0a",
          foreground: "#d4d4d4",
          cursor: "#d4d4d4",
          selectionBackground: "#264f78",
          black: "#1e1e1e",
          red: "#f44747",
          green: "#6a9955",
          yellow: "#dcdcaa",
          blue: "#569cd6",
          magenta: "#c586c0",
          cyan: "#4ec9b0",
          white: "#d4d4d4",
          brightBlack: "#808080",
          brightRed: "#f44747",
          brightGreen: "#6a9955",
          brightYellow: "#dcdcaa",
          brightBlue: "#569cd6",
          brightMagenta: "#c586c0",
          brightCyan: "#4ec9b0",
          brightWhite: "#ffffff",
        },
      });

      const fitAddon = new FitAddon();
      const webLinksAddon = new WebLinksAddon();

      term.loadAddon(fitAddon);
      term.loadAddon(webLinksAddon);
      term.open(containerRef.current);

      // Small delay to let the DOM settle
      requestAnimationFrame(() => {
        fitAddon.fit();
        onResize(term.cols, term.rows);
      });

      term.onData((data) => {
        onData(data);
      });

      termRef.current = term;
      fitRef.current = fitAddon;

      // Expose write function via ref
      outputRef.current = (data: string) => {
        term.write(data);
      };

      const resizeObserver = new ResizeObserver(() => {
        requestAnimationFrame(() => {
          fitAddon.fit();
          onResize(term.cols, term.rows);
        });
      });
      resizeObserver.observe(containerRef.current);

      return () => {
        resizeObserver.disconnect();
        outputRef.current = null;
        term.dispose();
      };
    }, [sessionId]);

    return (
      <div
        ref={containerRef}
        style={{ width: "100%", height: "100%", background: "#0a0a0a" }}
      />
    );
  }
);
