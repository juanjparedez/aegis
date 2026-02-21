export interface WorkspaceSettings {
  workspaceId: string;
  defaultLlm: string;
  defaultSensitivity: string;
  terminalShell: string | null;
  updatedAt: string;
}

export interface UpdateWorkspaceSettingsInput {
  defaultLlm?: string;
  defaultSensitivity?: string;
  terminalShell?: string | null;
}

export interface IWorkspaceSettingsStore {
  get(workspaceId: string): WorkspaceSettings;
  upsert(workspaceId: string, input: UpdateWorkspaceSettingsInput): WorkspaceSettings;
}
