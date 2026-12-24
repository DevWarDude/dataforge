"use client";

import { DatasetExportControls } from "@/components/export/data-export-controls";

import { ChevronDown, Upload } from "lucide-react";

import { useWorkspace } from "@/components/providers/workspace-provider";
import { selectActiveDataset } from "@/stores/workspace-store";
import { DatasetExplorer } from "@/components/explorer/dataset-explorer";
import { DatasetImportPanel } from "./dataset-import-panel";
import { EmptyWorkspace } from "./empty-workspace";

export function WorkspaceContent() {
  const dataset = useWorkspace(selectActiveDataset);

  if (!dataset) {
    return <EmptyWorkspace />;
  }

  return (
    <div className="df-workspace-content mx-auto flex w-full min-w-0 flex-col gap-5 p-4 sm:p-6">
      <details className="group rounded-lg border bg-card">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-lg px-4 py-3 text-sm font-medium [&::-webkit-details-marker]:hidden">
          <span className="flex items-center gap-2">
            <Upload size={16} className="text-primary" aria-hidden="true" />
            Import another dataset
          </span>

          <ChevronDown
            size={16}
            className="text-muted-foreground transition-transform group-open:rotate-180"
            aria-hidden="true"
          />
        </summary>

        <div className="border-t p-4">
          <DatasetImportPanel />
        </div>
      </details>

      <DatasetExportControls key={`export-${dataset.id}`} dataset={dataset} />
      <DatasetExplorer key={`explorer-${dataset.id}`} dataset={dataset} />
    </div>
  );
}
