"use client";

import { useRef, useState } from "react";
import { Download, LoaderCircle, TriangleAlert } from "lucide-react";

import { Button } from "@/components/ui/button";

import type { Dataset } from "@/lib/analytics/dataset-import";
import type { SqlExecutionResult } from "@/lib/analytics/sql-execution";

import {
  DATASET_EXPORT_FORMATS,
  createQueryResultExport,
  type DatasetExportFormat,
  type ExportArtifact,
} from "@/lib/export/export-format";

import { exportDataset } from "@/lib/export/dataset-export";
import { downloadArtifact } from "@/lib/export/download";

const FORMAT_LABELS: Record<DatasetExportFormat, string> = {
  csv: "CSV",
  json: "JSON",
  parquet: "Parquet",
};

function ExportControls<F extends DatasetExportFormat>({
  title,
  description,
  formats,
  onExport,
}: {
  title: string;
  description: string;
  formats: readonly [F, ...F[]];
  onExport: (format: F) => ExportArtifact | Promise<ExportArtifact>;
}) {
  const [format, setFormat] = useState<F>(() => formats[0]);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const runningRef = useRef(false);

  async function handleExport() {
    if (runningRef.current) return;

    runningRef.current = true;

    setBusy(true);
    setError(null);
    setNotice(null);

    try {
      const artifact = await onExport(format);

      downloadArtifact(artifact);

      setNotice("Download started.");
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message.slice(0, 1000)
          : "Unable to generate the export.",
      );
    } finally {
      runningRef.current = false;
      setBusy(false);
    }
  }

  return (
    <section className="min-w-0 space-y-2 rounded-lg border bg-card px-4 py-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h3 className="text-xs font-semibold">{title}</h3>

          <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
            {description}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <select
            aria-label={`${title} format`}
            value={format}
            disabled={busy}
            className="h-8 rounded-md border border-input bg-background px-2 text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
            onChange={(event) => {
              const next = formats.find((item) => item === event.target.value);

              if (next) {
                setFormat(next);
                setNotice(null);
                setError(null);
              }
            }}
          >
            {formats.map((item) => (
              <option key={item} value={item}>
                {FORMAT_LABELS[item]}
              </option>
            ))}
          </select>

          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={busy}
            onClick={() => void handleExport()}
          >
            {busy ? (
              <LoaderCircle size={14} className="animate-spin" />
            ) : (
              <Download size={14} />
            )}

            {busy ? "Exporting..." : "Export"}
          </Button>
        </div>
      </div>

      {format === "csv" && (
        <p className="text-[11px] leading-relaxed text-muted-foreground">
          Formula-like text is escaped for safer spreadsheet use. This may
          change affected text values.
        </p>
      )}

      {error && (
        <p
          role="alert"
          className="flex items-start gap-2 break-words text-xs text-destructive"
        >
          <TriangleAlert size={14} className="shrink-0" />
          {error}
        </p>
      )}

      <p
        role="status"
        className="text-[11px] text-muted-foreground empty:hidden"
      >
        {notice}
      </p>
    </section>
  );
}

export function DatasetExportControls({ dataset }: { dataset: Dataset }) {
  return (
    <ExportControls
      title="Export dataset"
      description={`Export all ${dataset.rowCount.toLocaleString()} records, not just the current page.`}
      formats={DATASET_EXPORT_FORMATS}
      onExport={(format) => exportDataset(dataset, format)}
    />
  );
}

export function QueryResultExportControls({
  result,
}: {
  result: SqlExecutionResult;
}) {
  const description =
    `Export ${result.rows.length.toLocaleString()} returned rows. ` +
    (result.truncated ? "The query exceeded the result limit. " : "") +
    "Exported values follow the displayed result limits.";

  return (
    <ExportControls
      title="Export query results"
      description={description}
      formats={["csv", "json"] as const}
      onExport={(format) => createQueryResultExport(result, format)}
    />
  );
}
