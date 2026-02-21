import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  OnGatewayDisconnect,
  ConnectedSocket,
  MessageBody,
} from "@nestjs/websockets";
import { Logger } from "@nestjs/common";
import type { Server, WebSocket } from "ws";
import { TerminalService } from "./terminal.service.js";

interface ClientState {
  sessionIds: Set<string>;
  listeners: Map<string, { onData: (data: string) => void; onExit: (info: { exitCode: number; signal?: number }) => void }>;
}

@WebSocketGateway({ path: "/ws/terminal" })
export class TerminalGateway implements OnGatewayDisconnect {
  private readonly logger = new Logger(TerminalGateway.name);
  private readonly clientState = new WeakMap<WebSocket, ClientState>();

  @WebSocketServer()
  server!: Server;

  constructor(private readonly terminalService: TerminalService) {}

  private getState(client: WebSocket): ClientState {
    let state = this.clientState.get(client);
    if (!state) {
      state = { sessionIds: new Set(), listeners: new Map() };
      this.clientState.set(client, state);
    }
    return state;
  }

  handleDisconnect(client: WebSocket) {
    const state = this.clientState.get(client);
    if (!state) return;
    for (const sessionId of state.sessionIds) {
      this.terminalService.kill(sessionId);
    }
    this.clientState.delete(client);
    this.logger.log("Client disconnected, cleaned up sessions");
  }

  @SubscribeMessage("terminal:create")
  handleCreate(
    @ConnectedSocket() client: WebSocket,
    @MessageBody() data: { cwd: string; shell?: string; cols?: number; rows?: number; workspaceId?: string; projectId?: string; name?: string },
  ) {
    try {
      const session = this.terminalService.create({
        cwd: data.cwd,
        shell: data.shell,
        cols: data.cols,
        rows: data.rows,
        workspaceId: data.workspaceId,
        projectId: data.projectId,
        name: data.name,
      });

      const state = this.getState(client);
      state.sessionIds.add(session.id);

      const onData = (output: string) => {
        this.send(client, "terminal:output", { sessionId: session.id, data: output });
      };

      const onExit = (info: { exitCode: number; signal?: number }) => {
        this.send(client, "terminal:exit", { sessionId: session.id, code: info.exitCode });
        state.sessionIds.delete(session.id);
        state.listeners.delete(session.id);
        this.terminalService.kill(session.id);
      };

      session.pty.onData(onData);
      session.pty.onExit(onExit);
      state.listeners.set(session.id, { onData, onExit });

      return { event: "terminal:created", data: { sessionId: session.id, cwd: session.cwd, workspaceId: session.workspaceId, projectId: session.projectId, name: session.name } };
    } catch (err: any) {
      return { event: "terminal:error", data: { error: err.message } };
    }
  }

  @SubscribeMessage("terminal:input")
  handleInput(
    @ConnectedSocket() client: WebSocket,
    @MessageBody() data: { sessionId: string; data: string },
  ) {
    try {
      const state = this.getState(client);
      if (!state.sessionIds.has(data.sessionId)) {
        return { event: "terminal:error", data: { error: "Session not owned by this client" } };
      }
      this.terminalService.write(data.sessionId, data.data);
    } catch (err: any) {
      return { event: "terminal:error", data: { error: err.message } };
    }
  }

  @SubscribeMessage("terminal:resize")
  handleResize(
    @ConnectedSocket() client: WebSocket,
    @MessageBody() data: { sessionId: string; cols: number; rows: number },
  ) {
    try {
      const state = this.getState(client);
      if (!state.sessionIds.has(data.sessionId)) {
        return { event: "terminal:error", data: { error: "Session not owned by this client" } };
      }
      this.terminalService.resize(data.sessionId, data.cols, data.rows);
    } catch (err: any) {
      return { event: "terminal:error", data: { error: err.message } };
    }
  }

  @SubscribeMessage("terminal:kill")
  handleKill(
    @ConnectedSocket() client: WebSocket,
    @MessageBody() data: { sessionId: string },
  ) {
    try {
      const state = this.getState(client);
      if (!state.sessionIds.has(data.sessionId)) {
        return { event: "terminal:error", data: { error: "Session not owned by this client" } };
      }
      this.terminalService.kill(data.sessionId);
      state.sessionIds.delete(data.sessionId);
      state.listeners.delete(data.sessionId);
      return { event: "terminal:killed", data: { sessionId: data.sessionId } };
    } catch (err: any) {
      return { event: "terminal:error", data: { error: err.message } };
    }
  }

  @SubscribeMessage("terminal:list")
  handleList(
    @MessageBody() data?: { workspaceId?: string; projectId?: string },
  ) {
    return { event: "terminal:sessions", data: { sessions: this.terminalService.list(data) } };
  }

  private send(client: WebSocket, event: string, data: Record<string, unknown>) {
    if (client.readyState === client.OPEN) {
      client.send(JSON.stringify({ event, data }));
    }
  }
}
