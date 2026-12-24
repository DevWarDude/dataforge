"use client";

import { useRef, useState } from "react";
import {
  HardDrive,
  LoaderCircle,
  Trash2,
  TriangleAlert,
  X,
} from "lucide-react";

import { Button } from "@/components/ui/button";

import {
  useWorkspace,
  useWorkspaceStorage,
} from "@/components/providers/workspace-provider";

export function WorkspaceStorageControls() {
  const dialogRef = useRef<HTMLDialogElement>(null);

  const [error, setError] = useState<string | null>(null);

  const datasets = useWorkspace((state) => state.datasets);

  const { saveStatus, failures, busy, retry, manage } = useWorkspaceStorage();

  const label =
    saveStatus.status === "saving"
      ? "Saving..."
      : saveStatus.status === "error"
        ? "Save failed"
        : failures.length > 0
          ? "Restore issues"
          : "Saved locally";

  async function removeDataset(id: string, name: string) {
    const confirmed = window.confirm(
      `Remove "${name}" and its associated saved charts and configurations? The workspace will reload.`,
    );

    if (!confirmed) return;

    setError(null);

    try {
      await manage({ kind: "delete", id });
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "Unable to remove dataset.",
      );
    }
  }

  async function clearWorkspace() {
    const confirmed = window.confirm(
      "Permanently remove every local dataset, chart and saved workspace configuration? This cannot be undone.",
    );

    if (!confirmed) return;

    setError(null);

    try {
      await manage({ kind: "clear" });
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Unable to clear the workspace.",
      );
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setError(null);
          dialogRef.current?.showModal();
        }}
        className="flex items-center gap-2 rounded text-xs text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
        aria-label={`Manage workspace storage. ${label}`}
      >
        {saveStatus.status === "saving" ? (
          <LoaderCircle size={13} className="animate-spin" aria-hidden="true" />
        ) : saveStatus.status === "error" || failures.length > 0 ? (
          <TriangleAlert
            size={13}
            className="text-destructive"
            aria-hidden="true"
          />
        ) : (
          <span className="size-2 rounded-full bg-success" aria-hidden="true" />
        )}

        <span aria-live="polite">{label}</span>
      </button>

      <dialog
        ref={dialogRef}
        aria-labelledby="storage-dialog-title"
        onCancel={(event) => {
          if (busy) event.preventDefault();
        }}
        className="fixed inset-0 m-auto max-h-[85dvh] w-[min(92vw,32rem)] overflow-y-auto rounded-xl border bg-card text-sm text-foreground shadow-xl backdrop:bg-black/50"
      >
        <header className="flex items-center justify-between gap-3 border-b p-4">
          <div className="flex items-center gap-2">
            <HardDrive size={18} className="text-primary" aria-hidden="true" />

            <h2 id="storage-dialog-title" className="font-semibold">
              Workspace storage
            </h2>
          </div>

          <Button
            variant="ghost"
            size="icon-sm"
            disabled={busy}
            aria-label="Close storage settings"
            onClick={() => dialogRef.current?.close()}
          >
            <X size={16} />
          </Button>
        </header>

        <div className="space-y-4 p-4">
          <p className="text-xs leading-relaxed text-muted-foreground">
            Your datasets and workspace settings are saved in this browser. They
            are not synchronized with a server or other devices.
          </p>

          {saveStatus.status === "error" && (
            <section
              role="alert"
              className="space-y-3 rounded-lg border border-destructive/30 p-3"
            >
              <p className="text-xs font-medium text-destructive">
                Workspace changes could not be saved.
              </p>

              <p className="break-words text-xs text-muted-foreground">
                {saveStatus.message}
              </p>

              <Button
                variant="outline"
                size="sm"
                disabled={busy}
                onClick={() => void retry()}
              >
                Retry saving
              </Button>
            </section>
          )}

          <div className="space-y-2">
            <h3 className="text-xs font-semibold">
              Saved datasets ({datasets.length})
            </h3>

            {datasets.length === 0 && (
              <p className="rounded-lg border border-dashed p-4 text-xs text-muted-foreground">
                No available datasets.
              </p>
            )}

            {datasets.map((dataset) => (
              <div
                key={dataset.id}
                className="flex min-w-0 items-center gap-3 rounded-lg border bg-background p-3"
              >
                <div className="min-w-0 flex-1">
                  <p
                    title={dataset.name}
                    className="truncate text-xs font-medium"
                  >
                    {dataset.name}
                  </p>

                  <p className="mt-1 text-[11px] text-muted-foreground">
                    {dataset.rowCount.toLocaleString()} rows
                    {" · "}
                    {(dataset.sizeBytes / 1024).toFixed(1)} KiB
                  </p>
                </div>

                <Button
                  variant="ghost"
                  size="icon-sm"
                  disabled={busy}
                  title="Remove local dataset"
                  aria-label={`Remove ${dataset.name}`}
                  onClick={() => void removeDataset(dataset.id, dataset.name)}
                  className="hover:text-destructive"
                >
                  <Trash2 size={15} />
                </Button>
              </div>
            ))}
          </div>

          {failures.length > 0 && (
            <section className="space-y-2">
              <h3 className="text-xs font-semibold text-destructive">
                Datasets that could not be restored
              </h3>

              <p className="text-xs text-muted-foreground">
                Their saved files have not been deleted. You can reload to retry
                or explicitly remove them.
              </p>

              {failures.map((failure) => (
                <div
                  key={failure.id}
                  className="space-y-2 rounded-lg border border-destructive/30 p-3"
                >
                  <p className="break-words text-xs font-medium">
                    {failure.name}
                  </p>

                  <p className="break-words text-xs text-muted-foreground">
                    {failure.message}
                  </p>

                  <Button
                    variant="outline"
                    size="sm"
                    disabled={busy}
                    onClick={() => void removeDataset(failure.id, failure.name)}
                  >
                    Remove saved dataset
                  </Button>
                </div>
              ))}
            </section>
          )}

          {error && (
            <p role="alert" className="break-words text-xs text-destructive">
              {error}
            </p>
          )}

          {busy && (
            <p role="status" className="text-xs text-muted-foreground">
              Updating local workspace storage...
            </p>
          )}

          <section className="space-y-3 border-t pt-4">
            <h3 className="text-xs font-semibold">Clear workspace</h3>

            <p className="text-xs leading-relaxed text-muted-foreground">
              Remove all local datasets, charts and workspace configurations.
              Keep a separate copy of important data.
            </p>

            <Button
              variant="destructive"
              size="sm"
              disabled={busy}
              onClick={() => void clearWorkspace()}
            >
              <Trash2 size={14} />
              Clear local workspace
            </Button>
          </section>
        </div>
      </dialog>
    </>
  );
}
