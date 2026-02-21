export enum AegisErrorCode {
  UNKNOWN_LLM = "UNKNOWN_LLM",
  UNAUTHORIZED_SENSITIVITY = "UNAUTHORIZED_SENSITIVITY",
  INPUT_BLOCKED = "INPUT_BLOCKED",
  MISSING_API_KEY = "MISSING_API_KEY",
  LLM_CONNECTION_FAILED = "LLM_CONNECTION_FAILED",
  LLM_REQUEST_FAILED = "LLM_REQUEST_FAILED",
  DATABASE_ERROR = "DATABASE_ERROR",
  ENCRYPTION_KEY_MISSING = "ENCRYPTION_KEY_MISSING",
  ENCRYPTION_FAILED = "ENCRYPTION_FAILED",
  DECRYPTION_FAILED = "DECRYPTION_FAILED",
  TASK_NOT_FOUND = "TASK_NOT_FOUND",
  PROJECT_NOT_FOUND = "PROJECT_NOT_FOUND",
  EPIC_NOT_FOUND = "EPIC_NOT_FOUND",
  GIT_OPERATION_FAILED = "GIT_OPERATION_FAILED",
  GIT_NOT_A_REPO = "GIT_NOT_A_REPO",
  TERMINAL_ERROR = "TERMINAL_ERROR",
  TERMINAL_NOT_FOUND = "TERMINAL_NOT_FOUND",
  TERMINAL_LIMIT_EXCEEDED = "TERMINAL_LIMIT_EXCEEDED",
  WORKSPACE_NOT_FOUND = "WORKSPACE_NOT_FOUND",
  WORKSPACE_DELETE_DEFAULT = "WORKSPACE_DELETE_DEFAULT",
  CONNECTOR_NOT_FOUND = "CONNECTOR_NOT_FOUND",
  CONNECTOR_TYPE_UNSUPPORTED = "CONNECTOR_TYPE_UNSUPPORTED",
  AGENT_SESSION_NOT_FOUND = "AGENT_SESSION_NOT_FOUND",
  AGENT_STEP_NOT_FOUND = "AGENT_STEP_NOT_FOUND",
}

export class AegisError extends Error {
  constructor(
    public readonly code: AegisErrorCode,
    message: string,
    public readonly statusCode: number,
    public readonly details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = "AegisError";
  }
}

export class UnknownLLMError extends AegisError {
  constructor(llm: string, available: string[]) {
    super(
      AegisErrorCode.UNKNOWN_LLM,
      `LLM "${llm}" no soportado. Disponibles: ${available.join(", ")}`,
      400,
      { llm, available },
    );
    this.name = "UnknownLLMError";
  }
}

export class UnauthorizedSensitivityError extends AegisError {
  constructor(llm: string, sensitivity: string, allowedLLMs: string[]) {
    super(
      AegisErrorCode.UNAUTHORIZED_SENSITIVITY,
      `"${llm}" no tiene permiso para datos [${sensitivity}].`,
      403,
      { llm, sensitivity, allowedLLMs },
    );
    this.name = "UnauthorizedSensitivityError";
  }
}

export class InputBlockedError extends AegisError {
  constructor(threats: string[]) {
    super(
      AegisErrorCode.INPUT_BLOCKED,
      `Input bloqueado por amenaza de nivel alto. Threats: ${threats.join(", ")}`,
      400,
      { threats },
    );
    this.name = "InputBlockedError";
  }
}

export class MissingApiKeyError extends AegisError {
  constructor(envVar: string, hint: string) {
    super(
      AegisErrorCode.MISSING_API_KEY,
      `${envVar} no está definida. Configurala con: ${hint}`,
      500,
      { envVar, hint },
    );
    this.name = "MissingApiKeyError";
  }
}

export class LLMConnectionError extends AegisError {
  constructor(llm: string, detail?: string) {
    super(
      AegisErrorCode.LLM_CONNECTION_FAILED,
      detail ?? `No se pudo conectar a ${llm}.`,
      500,
      { llm },
    );
    this.name = "LLMConnectionError";
  }
}

export class LLMRequestError extends AegisError {
  constructor(llm: string, detail?: string) {
    super(
      AegisErrorCode.LLM_REQUEST_FAILED,
      detail ?? `Error en la petición a ${llm}.`,
      502,
      { llm },
    );
    this.name = "LLMRequestError";
  }
}

export class DatabaseError extends AegisError {
  constructor(detail: string) {
    super(
      AegisErrorCode.DATABASE_ERROR,
      detail,
      500,
      {},
    );
    this.name = "DatabaseError";
  }
}

export class TaskNotFoundError extends AegisError {
  constructor(taskId: string) {
    super(
      AegisErrorCode.TASK_NOT_FOUND,
      `Tarea "${taskId}" no encontrada.`,
      404,
      { taskId },
    );
    this.name = "TaskNotFoundError";
  }
}

export class EncryptionError extends AegisError {
  constructor(code: AegisErrorCode.ENCRYPTION_KEY_MISSING | AegisErrorCode.ENCRYPTION_FAILED | AegisErrorCode.DECRYPTION_FAILED, detail: string) {
    super(
      code,
      detail,
      500,
      {},
    );
    this.name = "EncryptionError";
  }
}

export class ProjectNotFoundError extends AegisError {
  constructor(projectId: string) {
    super(
      AegisErrorCode.PROJECT_NOT_FOUND,
      `Proyecto "${projectId}" no encontrado.`,
      404,
      { projectId },
    );
    this.name = "ProjectNotFoundError";
  }
}

export class EpicNotFoundError extends AegisError {
  constructor(epicId: string) {
    super(
      AegisErrorCode.EPIC_NOT_FOUND,
      `Épica "${epicId}" no encontrada.`,
      404,
      { epicId },
    );
    this.name = "EpicNotFoundError";
  }
}

export class GitOperationError extends AegisError {
  constructor(detail: string) {
    super(
      AegisErrorCode.GIT_OPERATION_FAILED,
      detail,
      500,
      {},
    );
    this.name = "GitOperationError";
  }
}

export class GitNotARepoError extends AegisError {
  constructor(path: string) {
    super(
      AegisErrorCode.GIT_NOT_A_REPO,
      `"${path}" no es un repositorio Git.`,
      400,
      { path },
    );
    this.name = "GitNotARepoError";
  }
}

export class WorkspaceNotFoundError extends AegisError {
  constructor(workspaceId: string) {
    super(
      AegisErrorCode.WORKSPACE_NOT_FOUND,
      `Workspace "${workspaceId}" no encontrado.`,
      404,
      { workspaceId },
    );
    this.name = "WorkspaceNotFoundError";
  }
}

export class WorkspaceDeleteDefaultError extends AegisError {
  constructor() {
    super(
      AegisErrorCode.WORKSPACE_DELETE_DEFAULT,
      "No se puede eliminar el workspace por defecto.",
      400,
      {},
    );
    this.name = "WorkspaceDeleteDefaultError";
  }
}

export class ConnectorNotFoundError extends AegisError {
  constructor(connectorId: string) {
    super(
      AegisErrorCode.CONNECTOR_NOT_FOUND,
      `Conector "${connectorId}" no encontrado.`,
      404,
      { connectorId },
    );
    this.name = "ConnectorNotFoundError";
  }
}

export class ConnectorTypeUnsupportedError extends AegisError {
  constructor(type: string) {
    super(
      AegisErrorCode.CONNECTOR_TYPE_UNSUPPORTED,
      `Tipo de conector "${type}" no soportado.`,
      400,
      { type },
    );
    this.name = "ConnectorTypeUnsupportedError";
  }
}

export class AgentSessionNotFoundError extends AegisError {
  constructor(sessionId: string) {
    super(
      AegisErrorCode.AGENT_SESSION_NOT_FOUND,
      `Sesion de agente "${sessionId}" no encontrada.`,
      404,
      { sessionId },
    );
    this.name = "AgentSessionNotFoundError";
  }
}

export class AgentStepNotFoundError extends AegisError {
  constructor(stepId: number) {
    super(
      AegisErrorCode.AGENT_STEP_NOT_FOUND,
      `Paso de agente "${stepId}" no encontrado.`,
      404,
      { stepId },
    );
    this.name = "AgentStepNotFoundError";
  }
}
