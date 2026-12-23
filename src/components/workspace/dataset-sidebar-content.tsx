"use client";

import { Database } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { useWorkspace } from "@/components/providers/workspace-provider";
import { cn } from "@/lib/utils";

export function DatasetSidebarContent({
  collapsed,
}: {
  collapsed: boolean;
}) {
  const datasets = useWorkspace((state) => state.datasets);
  const selectedDatasetId = useWorkspace(
    (state) => state.selectedDatasetId,
  );
  const selectDataset = useWorkspace(
    (state) => state.selectDataset,
  );

  return (
    <>
      <div
        className={cn(
          "flex min-h-0 min-w-0 flex-1 flex-col",
          collapsed && "md:hidden",
        )}
      >
        <div className="flex shrink-0 items-center justify-between border-b px-4 py-4">
          <h2 className="text-xs font-semibold tracking-wide">
            Datasets
          </h2>

          <span className="rounded-md bg-muted px-2 py-0.5 font-mono text-xs text-muted-foreground">
            {datasets.length}
          </span>
        </div>

        {datasets.length === 0 ? (
          <div className="px-5 py-8 text-center">
            <div className="mx-auto mb-4 grid size-10 place-items-center rounded-lg border bg-muted">
              <Database
                size={18}
                className="text-muted-foreground"
                aria-hidden="true"
              />
            </div>

            <p className="text-xs font-medium">No datasets</p>

            <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
              Imported datasets will appear here.
            </p>
          </div>
        ) : (
          <ul
            aria-label="Imported datasets"
            className="max-h-64 min-h-0 space-y-1 overflow-y-auto p-2 md:max-h-none"
          >
            {datasets.map((dataset) => {
              const active = dataset.id === selectedDatasetId;

              return (
                <li key={dataset.id} className="min-w-0">
                  <button
                    type="button"
                    aria-pressed={active}
                    title={dataset.name}
                    onClick={() => selectDataset(dataset.id)}
                    className={cn(
                      "flex min-h-12 w-full min-w-0 items-center gap-2.5 rounded-md border p-2.5 text-left transition-colors",
                      active
                        ? "border-primary/20 bg-accent text-accent-foreground"
                        : "border-transparent hover:bg-muted",
                    )}
                  >
                    <Database
                      size={16}
                      aria-hidden="true"
                      className={cn(
                        "shrink-0",
                        active
                          ? "text-primary"
                          : "text-muted-foreground",
                      )}
                    />

                    <div className="min-w-0 flex-1 space-y-1">
                      <p className="truncate text-xs font-medium">
                        {dataset.name}
                      </p>

                      <p className="truncate font-mono text-[10px] text-muted-foreground">
                        {dataset.rowCount.toLocaleString()} rows
                        {" · "}
                        {dataset.columnCount} cols
                      </p>
                    </div>

                    <Badge
                      variant="outline"
                      className="px-1.5 text-[10px] uppercase"
                    >
                      {dataset.format}
                    </Badge>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {collapsed && (
        <div className="hidden flex-col items-center gap-2 p-3 md:flex">
          <div
            title={`${datasets.length} imported datasets`}
            className="grid size-9 place-items-center rounded-md border bg-muted text-muted-foreground"
          >
            <Database size={18} aria-hidden="true" />
            <span className="sr-only">Imported datasets</span>
          </div>

          <span className="font-mono text-xs text-muted-foreground">
            {datasets.length}
          </span>
        </div>
      )}
    </>
  );
}
