import {
  saveWorkspacePreference,
  type WorkspacePreferenceKey,
} from "./workspace-storage";

export type PreferenceSaveStatus =
  | { status: "saved" }
  | { status: "saving" }
  | { status: "error"; message: string };

export function createPreferenceWriter(
  onStatus: (status: PreferenceSaveStatus) => void,
  write = saveWorkspacePreference,
) {
  const pending = new Map<WorkspacePreferenceKey, unknown>();

  let running: Promise<boolean> | undefined;
  let paused = false;

  function flush(): Promise<boolean> {
    if (running) return running;

    if (pending.size === 0) {
      return Promise.resolve(true);
    }

    onStatus({ status: "saving" });

    const task = async () => {
      while (pending.size > 0) {
        const entry = pending.entries().next();

        if (entry.done) break;

        const [key, value] = entry.value;

        pending.delete(key);

        try {
          await write(key, value);
        } catch (error) {
          // Preserve a newer value if one arrived during this write.
          if (!pending.has(key)) {
            pending.set(key, value);
          }

          onStatus({
            status: "error",
            message:
              error instanceof Error
                ? error.message
                : "Unable to save workspace preferences.",
          });

          return false;
        }
      }

      onStatus({ status: "saved" });
      return true;
    };

    running = task().finally(() => {
      running = undefined;
    });

    return running;
  }

  return {
    enqueue(key: WorkspacePreferenceKey, value: unknown) {
      pending.set(key, value);

      if (!paused) {
        void flush();
      }
    },

    flush,

    pause() {
      paused = true;
    },

    resume() {
      paused = false;
      void flush();
    },

    isDirty() {
      return running !== undefined || pending.size > 0;
    },
  };
}
