"use client";

import { QueryResultExportControls } from "@/components/export/data-export-controls";

import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Clock } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { DataGrid } from "@/components/explorer/data-grid";

import type { SqlExecutionResult } from "@/lib/analytics/sql-execution";

import {
  DEFAULT_PAGE_SIZE,
  type DatasetPage,
} from "@/lib/analytics/dataset-query";

const formatNumber = new Intl.NumberFormat("en-NG");

function SqlResultsContent({ result }: { result: SqlExecutionResult }) {
  const [offset, setOffset] = useState(0);

  const page = useMemo<DatasetPage>(
    () => ({
      rows: result.rows.slice(offset, offset + DEFAULT_PAGE_SIZE),
      offset,
      limit: DEFAULT_PAGE_SIZE,
      totalRows: result.rows.length,
      hasMore: offset + DEFAULT_PAGE_SIZE < result.rows.length,
    }),
    [result, offset],
  );

  const dataset = useMemo(
    () => ({
      name: "SQL query results",
      columns: result.columns,
    }),
    [result.columns],
  );

  return (
    <section className="min-w-0 overflow-hidden rounded-lg border bg-card">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-sm font-semibold">Query results</h2>

          <Badge variant="outline">
            {formatNumber.format(result.rows.length)} rows
          </Badge>

          <Badge variant="outline">{result.columns.length} columns</Badge>
        </div>

        <span className="flex items-center gap-1.5 font-mono text-xs text-muted-foreground">
          <Clock size={13} aria-hidden="true" />
          {result.durationMs.toFixed(1)} ms
        </span>
      </header>

      {result.truncated && (
        <div
          role="status"
          className="border-b bg-muted/40 px-4 py-3 text-xs text-muted-foreground"
        >
          Showing the first {formatNumber.format(result.rows.length)} rows.
          Additional results were omitted.
        </div>
      )}

      <DataGrid
        dataset={dataset}
        page={page}
        busy={false}
        emptyMessage="The query returned no records."
      />

      <footer className="flex flex-wrap items-center justify-between gap-3 border-t px-4 py-3">
        <div className="space-y-1">
          <p className="font-mono text-xs text-muted-foreground">
            {page.rows.length
              ? `${offset + 1}-${offset + page.rows.length} of ${formatNumber.format(result.rows.length)} rows`
              : "0 rows"}
          </p>

          <p className="text-[11px] text-muted-foreground">
            Total execution: {result.elapsedMs.toFixed(1)} ms
          </p>

          <p className="text-[11px] text-muted-foreground">
            Cell previews limited to{" "}
            {formatNumber.format(result.cellCharacterLimit)} characters,
            excluding the truncation marker.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={offset === 0}
            onClick={() =>
              setOffset((current) => Math.max(0, current - DEFAULT_PAGE_SIZE))
            }
          >
            <ChevronLeft />
            Previous
          </Button>

          <Button
            variant="outline"
            size="sm"
            disabled={!page.hasMore}
            onClick={() => setOffset((current) => current + DEFAULT_PAGE_SIZE)}
          >
            Next
            <ChevronRight />
          </Button>
        </div>
      </footer>
    </section>
  );
}

export function SqlResults(props: Parameters<typeof SqlResultsContent>[0]) {
  return (
    <div className="min-w-0 space-y-3">
      <QueryResultExportControls result={props.result} />
      <SqlResultsContent {...props} />
    </div>
  );
}
