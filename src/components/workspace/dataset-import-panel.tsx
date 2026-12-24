"use client";

import { useRef, useState } from "react";
import {
  ArrowUpFromLine,
  CheckCircle2,
  LoaderCircle,
  TriangleAlert,
  Upload,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useWorkspace } from "@/components/providers/workspace-provider";
import {
  importWorkspaceDataset,
  WorkspaceStorageError,
} from "@/lib/persistence/workspace-datasets";
import {
  MAX_DATASET_FILE_SIZE_BYTES,
  DatasetFileValidationError,
} from "@/lib/analytics/dataset-file";
import { selectActiveDataset } from "@/stores/workspace-store";
import { cn } from "@/lib/utils";

export function DatasetImportPanel() {
  const inputRef = useRef<HTMLInputElement>(null);
  const importLock = useRef(false);

  const [isDragging, setIsDragging] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const addDataset = useWorkspace((state) => state.addDataset);
  const activeDataset = useWorkspace(selectActiveDataset);

  async function handleFiles(files: FileList | null) {
    if (!files?.length || importLock.current) {
      return;
    }

    setError(null);

    if (files.length !== 1) {
      setError("Please import one dataset at a time.");
      return;
    }

    importLock.current = true;
    setIsImporting(true);

    try {
      const dataset = await importWorkspaceDataset(files[0]);
      addDataset(dataset);
    } catch (error) {
      setError(
        error instanceof DatasetFileValidationError ||
          error instanceof WorkspaceStorageError
          ? error.message.slice(0, 500)
          : "Unable to read this dataset. Check that the file is valid and try again.",
      );
    } finally {
      importLock.current = false;
      setIsImporting(false);
    }
  }

  return (
    <div className="min-w-0 space-y-4">
      <section
        aria-labelledby="dataset-import-heading"
        onDragOver={(event) => {
          event.preventDefault();

          event.dataTransfer.dropEffect = importLock.current ? "none" : "copy";

          if (!importLock.current) {
            setIsDragging(true);
          }
        }}
        onDragLeave={(event) => {
          if (
            event.relatedTarget instanceof Node &&
            event.currentTarget.contains(event.relatedTarget)
          ) {
            return;
          }

          setIsDragging(false);
        }}
        onDrop={(event) => {
          event.preventDefault();
          setIsDragging(false);

          void handleFiles(event.dataTransfer.files);
        }}
        className={cn(
          "rounded-xl border border-dashed bg-card px-5 py-8 text-center transition-colors sm:px-10 sm:py-12",
          isDragging ? "border-primary bg-accent" : "border-input",
        )}
      >
        <input
          ref={inputRef}
          type="file"
          accept=".csv,.json,.parquet"
          className="hidden"
          disabled={isImporting}
          aria-label="Choose a dataset file"
          onChange={(event) => {
            void handleFiles(event.currentTarget.files);
            event.currentTarget.value = "";
          }}
        />

        <div className="mx-auto mb-5 grid size-14 place-items-center rounded-xl border bg-secondary">
          {isImporting ? (
            <LoaderCircle
              size={23}
              className="animate-spin text-primary"
              aria-hidden="true"
            />
          ) : (
            <ArrowUpFromLine
              size={23}
              className="text-muted-foreground"
              aria-hidden="true"
            />
          )}
        </div>

        <h2
          id="dataset-import-heading"
          className="text-base font-semibold tracking-tight"
        >
          {isDragging ? "Drop your dataset here" : "Import a dataset"}
        </h2>

        <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-muted-foreground">
          Drag and drop a file here, or browse your device to start working with
          your data.
        </p>

        <div className="mt-6">
          <Button
            onClick={() => inputRef.current?.click()}
            disabled={isImporting}
          >
            {isImporting ? (
              <LoaderCircle className="animate-spin" />
            ) : (
              <Upload />
            )}

            {isImporting ? "Importing dataset..." : "Browse files"}
          </Button>
        </div>

        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <Badge variant="outline">CSV</Badge>
          <Badge variant="outline">JSON</Badge>
          <Badge variant="outline">Parquet</Badge>
        </div>

        <p className="mt-3 text-xs text-muted-foreground">
          Maximum file size: {MAX_DATASET_FILE_SIZE_BYTES / (1024 * 1024)} MiB
        </p>
      </section>

      {error && (
        <div
          role="alert"
          className="flex min-w-0 items-start gap-3 rounded-lg border border-destructive/30 bg-destructive/5 p-4"
        >
          <TriangleAlert
            size={18}
            className="mt-0.5 shrink-0 text-destructive"
            aria-hidden="true"
          />

          <div className="min-w-0">
            <p className="text-sm font-medium text-destructive">
              Import failed
            </p>

            <p className="mt-1 break-words text-xs leading-relaxed text-muted-foreground">
              {error}
            </p>
          </div>
        </div>
      )}

      <div aria-live="polite" role="status">
        {isImporting ? (
          <p className="text-xs text-muted-foreground">
            Processing your dataset locally...
          </p>
        ) : activeDataset ? (
          <div className="flex min-w-0 items-start gap-3 rounded-lg border border-success/25 bg-card p-4">
            <CheckCircle2
              size={18}
              className="mt-0.5 shrink-0 text-success"
              aria-hidden="true"
            />

            <div className="min-w-0 flex-1 space-y-1">
              <p className="text-xs font-medium text-success">
                Selected dataset
              </p>

              <p className="break-all text-sm font-medium">
                {activeDataset.name}
              </p>

              <p className="font-mono text-xs text-muted-foreground">
                {activeDataset.format.toUpperCase()}
                {" · "}
                {activeDataset.rowCount.toLocaleString()} rows
                {" · "}
                {activeDataset.columnCount.toLocaleString()} columns
              </p>
            </div>

            <Badge variant="success">Ready</Badge>
          </div>
        ) : null}
      </div>
    </div>
  );
}
