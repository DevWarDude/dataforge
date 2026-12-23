"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import { useStore } from "zustand";

import {
  createWorkspaceStore,
  type WorkspaceState,
} from "@/stores/workspace-store";

type WorkspaceStore = ReturnType<typeof createWorkspaceStore>;

const WorkspaceContext = createContext<WorkspaceStore | null>(null);

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const [store] = useState(createWorkspaceStore);

  return (
    <WorkspaceContext.Provider value={store}>
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace<T>(selector: (state: WorkspaceState) => T): T {
  const store = useContext(WorkspaceContext);

  if (!store) {
    throw new Error("useWorkspace must be used within WorkspaceProvider.");
  }

  return useStore(store, selector);
}
