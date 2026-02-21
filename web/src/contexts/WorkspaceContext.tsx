import { createContext, useContext, useState, useEffect, useCallback, type ReactNode } from "react";
import { fetchWorkspaces, createWorkspace, updateWorkspace, deleteWorkspace } from "../services/api";
import type { Workspace } from "../types";

interface WorkspaceContextValue {
  workspaces: Workspace[];
  activeWorkspaceId: string;
  activeWorkspace: Workspace | null;
  switchWorkspace: (id: string) => void;
  addWorkspace: (input: { name: string; description?: string; icon?: string; color?: string }) => Promise<Workspace>;
  editWorkspace: (id: string, input: { name?: string; description?: string; icon?: string; color?: string }) => Promise<Workspace>;
  removeWorkspace: (id: string) => Promise<void>;
  refreshWorkspaces: () => Promise<void>;
  loading: boolean;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

const ACTIVE_WORKSPACE_KEY = "aegis.activeWorkspaceId";

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [activeWorkspaceId, setActiveWorkspaceId] = useState<string>(() => {
    try {
      return localStorage.getItem(ACTIVE_WORKSPACE_KEY) || "default";
    } catch {
      return "default";
    }
  });
  const [loading, setLoading] = useState(true);

  const refreshWorkspaces = useCallback(async () => {
    try {
      const data = await fetchWorkspaces();
      setWorkspaces(data);
    } catch (err) {
      console.error("Failed to fetch workspaces:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshWorkspaces();
  }, [refreshWorkspaces]);

  const switchWorkspace = useCallback((id: string) => {
    setActiveWorkspaceId(id);
    try {
      localStorage.setItem(ACTIVE_WORKSPACE_KEY, id);
    } catch {
      // localStorage not available
    }
  }, []);

  const addWorkspace = useCallback(async (input: { name: string; description?: string; icon?: string; color?: string }) => {
    const ws = await createWorkspace(input);
    setWorkspaces((prev) => [...prev, ws]);
    return ws;
  }, []);

  const editWorkspace = useCallback(async (id: string, input: { name?: string; description?: string; icon?: string; color?: string }) => {
    const ws = await updateWorkspace(id, input);
    setWorkspaces((prev) => prev.map((w) => (w.id === id ? ws : w)));
    return ws;
  }, []);

  const removeWorkspace = useCallback(async (id: string) => {
    await deleteWorkspace(id);
    setWorkspaces((prev) => prev.filter((w) => w.id !== id));
    if (activeWorkspaceId === id) {
      switchWorkspace("default");
    }
  }, [activeWorkspaceId, switchWorkspace]);

  const activeWorkspace = workspaces.find((w) => w.id === activeWorkspaceId) ?? null;

  return (
    <WorkspaceContext.Provider
      value={{
        workspaces,
        activeWorkspaceId,
        activeWorkspace,
        switchWorkspace,
        addWorkspace,
        editWorkspace,
        removeWorkspace,
        refreshWorkspaces,
        loading,
      }}
    >
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace(): WorkspaceContextValue {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) throw new Error("useWorkspace must be used within WorkspaceProvider");
  return ctx;
}
