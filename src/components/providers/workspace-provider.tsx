"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
} from "react";

import { useStore } from "zustand";
import type { ZodType } from "zod";

import { Button } from "@/components/ui/button";

import {
  createWorkspaceStore,
  type WorkspaceState,
} from "@/stores/workspace-store";

import {
  acquireWorkspaceSession,
  beginWorkspaceMaintenance,
  hasActiveDatasetMutation,
} from "@/lib/persistence/workspace-session";

import {
  restoreWorkspaceDatasets,
  type DatasetRestoreFailure,
} from "@/lib/persistence/workspace-datasets";

import {
  readAllWorkspacePreferences,
  deleteSavedDataset,
  clearWorkspaceStorage,
  type WorkspacePreferenceKey,
} from "@/lib/persistence/workspace-storage";

import {
  createPreferenceWriter,
  type PreferenceSaveStatus,
} from "@/lib/persistence/preference-writer";

type WorkspaceStore = ReturnType<typeof createWorkspaceStore>;

type StorageAction = { kind: "delete"; id: string } | { kind: "clear" };

type StorageContextValue = {
  saveStatus: PreferenceSaveStatus;
  failures: DatasetRestoreFailure[];
  busy: boolean;
  retry: () => Promise<boolean>;
  manage: (action: StorageAction) => Promise<void>;
};

type BootState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | {
      status: "ready";
      failures: DatasetRestoreFailure[];
    };

const WorkspaceContext = createContext<WorkspaceStore | null>(null);

const StorageContext = createContext<StorageContextValue | null>(null);

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const [store] = useState(createWorkspaceStore);

  const [boot, setBoot] = useState<BootState>({
    status: "loading",
  });

  const [saveStatus, setSaveStatus] = useState<PreferenceSaveStatus>({
    status: "saved",
  });

  const [writer] = useState(() => createPreferenceWriter(setSaveStatus));

  const [busy, setBusy] = useState(false);

  const allowReload = useRef(false);

  useEffect(() => {
    let cancelled = false;
    let unsubscribe: (() => void) | undefined;

    async function initialize() {
      try {
        await acquireWorkspaceSession();

        const [restored, preferences] = await Promise.all([
          restoreWorkspaceDatasets(),
          readAllWorkspacePreferences(),
        ]);

        if (cancelled) return;

        store.getState().hydrateWorkspace(restored.datasets, preferences);

        unsubscribe = store.subscribe((next, previous) => {
          if (next.selectedDatasetId !== previous.selectedDatasetId) {
            writer.enqueue("selectedDatasetId", next.selectedDatasetId);
          }

          if (next.preferences !== previous.preferences) {
            for (const [key, value] of Object.entries(next.preferences)) {
              const preferenceKey = key as WorkspacePreferenceKey;

              if (!Object.is(value, previous.preferences[preferenceKey])) {
                writer.enqueue(preferenceKey, value);
              }
            }
          }
        });

        setBoot({
          status: "ready",
          failures: restored.failures,
        });
      } catch (error) {
        if (cancelled) return;

        setBoot({
          status: "error",
          message:
            error instanceof Error
              ? error.message
              : "Unable to restore the local workspace.",
        });
      }
    }

    void initialize();

    return () => {
      cancelled = true;
      unsubscribe?.();
    };
  }, [store, writer]);

  useEffect(() => {
    function beforeUnload(event: BeforeUnloadEvent) {
      if (allowReload.current) return;

      if (writer.isDirty() || hasActiveDatasetMutation()) {
        event.preventDefault();
        event.returnValue = "";
      }
    }

    window.addEventListener("beforeunload", beforeUnload);

    return () => window.removeEventListener("beforeunload", beforeUnload);
  }, [writer]);

  async function manage(action: StorageAction) {
    const release = beginWorkspaceMaintenance();

    setBusy(true);
    writer.pause();

    let reloading = false;

    try {
      const saved = await writer.flush();

      if (action.kind === "delete") {
        if (!saved) {
          throw new Error(
            "Save pending workspace changes before deleting a dataset.",
          );
        }

        await deleteSavedDataset(action.id);
      } else {
        await clearWorkspaceStorage();
      }

      allowReload.current = true;
      window.location.reload();

      reloading = true;
    } finally {
      if (!reloading) {
        allowReload.current = false;
        release();
        writer.resume();
        setBusy(false);
      }
    }
  }

  if (boot.status !== "ready") {
    return (
      <main className="grid min-h-dvh place-items-center bg-background p-6">
        <section
          role={boot.status === "error" ? "alert" : "status"}
          className="w-full max-w-sm space-y-4 rounded-xl border bg-card p-8 text-center"
        >
          {boot.status === "loading" ? (
            <>
              <div className="mx-auto size-8 animate-spin rounded-full border-2 border-border border-t-primary" />

              <h1 className="text-sm font-semibold">
                Restoring your workspace
              </h1>

              <p className="text-xs text-muted-foreground">
                Preparing your saved local datasets.
              </p>
            </>
          ) : (
            <>
              <h1 className="text-sm font-semibold">Workspace unavailable</h1>

              <p className="text-xs leading-relaxed text-muted-foreground">
                {boot.message}
              </p>

              <Button
                variant="outline"
                onClick={() => window.location.reload()}
              >
                Reload workspace
              </Button>
            </>
          )}
        </section>
      </main>
    );
  }

  return (
    <WorkspaceContext.Provider value={store}>
      <StorageContext.Provider
        value={{
          saveStatus,
          failures: boot.failures,
          busy,
          retry: writer.flush,
          manage,
        }}
      >
        <div className="contents" inert={busy}>
          {children}
        </div>
      </StorageContext.Provider>
    </WorkspaceContext.Provider>
  );
}

function useWorkspaceStore() {
  const store = useContext(WorkspaceContext);

  if (!store) {
    throw new Error("useWorkspace must be used within WorkspaceProvider.");
  }

  return store;
}

export function useWorkspace<T>(selector: (state: WorkspaceState) => T): T {
  return useStore(useWorkspaceStore(), selector);
}

export function useWorkspaceStorage() {
  const context = useContext(StorageContext);

  if (!context) {
    throw new Error("Workspace storage context is unavailable.");
  }

  return context;
}

export function useSavedState<T>(
  key: WorkspacePreferenceKey,
  initial: T | (() => T),
  schema: ZodType<T>,
): [T, Dispatch<SetStateAction<T>>] {
  const store = useWorkspaceStore();

  const [fallback] = useState<T>(initial);

  const saved = useStore(store, (state) => state.preferences[key]);

  const value = useMemo(() => {
    const parsed = schema.safeParse(saved);

    return parsed.success ? parsed.data : fallback;
  }, [saved, schema, fallback]);

  const setValue = useCallback<Dispatch<SetStateAction<T>>>(
    (action) => {
      const current = store.getState();

      const parsed = schema.safeParse(current.preferences[key]);

      const previous = parsed.success ? parsed.data : fallback;

      const next =
        typeof action === "function"
          ? (action as (previous: T) => T)(previous)
          : action;

      current.setPreference(key, next);
    },
    [store, key, schema, fallback],
  );

  return [value, setValue];
}
