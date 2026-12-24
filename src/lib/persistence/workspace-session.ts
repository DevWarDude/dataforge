let session: Promise<void> | undefined;
let activeMutations = 0;
let maintenance = false;

export function acquireWorkspaceSession(): Promise<void> {
  if (!session) {
    session = new Promise<void>((resolve, reject) => {
      if (!navigator.locks) {
        reject(
          new Error("This browser does not support safe workspace locking."),
        );
        return;
      }

      void navigator.locks
        .request(
          "dataforge-workspace-session",
          { ifAvailable: true },
          async (lock) => {
            if (!lock) {
              throw new Error(
                "DataForge is open in another tab. Close that tab and reload.",
              );
            }

            resolve();

            // Hold the lock for the lifetime of this page.
            await new Promise<never>(() => {});
          },
        )
        .catch(reject);
    });
  }

  return session;
}

export async function withDatasetMutation<T>(
  operation: () => Promise<T>,
): Promise<T> {
  if (maintenance) {
    throw new Error("Workspace maintenance is in progress.");
  }

  activeMutations++;

  try {
    return await operation();
  } finally {
    activeMutations--;
  }
}

export function hasActiveDatasetMutation(): boolean {
  return activeMutations > 0;
}

export function beginWorkspaceMaintenance(): () => void {
  if (maintenance || activeMutations > 0) {
    throw new Error(
      "An import or transformation is running. Finish it before managing storage.",
    );
  }

  maintenance = true;

  return () => {
    maintenance = false;
  };
}
