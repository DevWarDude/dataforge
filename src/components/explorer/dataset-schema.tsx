import { ChevronDown, Braces } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import type { Dataset } from "@/lib/analytics/dataset-import";

export function DatasetSchema({ dataset }: { dataset: Dataset }) {
  return (
    <details className="group min-w-0 rounded-lg border bg-card">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-lg px-4 py-3 [&::-webkit-details-marker]:hidden">
        <div className="flex min-w-0 items-center gap-3">
          <Braces
            size={16}
            className="shrink-0 text-primary"
            aria-hidden="true"
          />

          <span className="text-sm font-medium">Dataset schema</span>

          <Badge variant="outline">{dataset.columnCount} columns</Badge>
        </div>

        <ChevronDown
          size={16}
          aria-hidden="true"
          className="shrink-0 text-muted-foreground transition-transform group-open:rotate-180"
        />
      </summary>

      <div className="border-t">
        <div
          role="region"
          aria-label="Dataset column metadata"
          tabIndex={0}
          className="max-h-64 overflow-auto"
        >
          <table
            aria-label="Dataset schema"
            className="w-full min-w-[440px] table-fixed border-separate border-spacing-0 text-left text-xs"
          >
            <thead className="sticky top-0 z-10 bg-muted">
              <tr>
                <th scope="col" className="w-12 border-b px-4 py-3">
                  #
                </th>

                <th scope="col" className="w-[40%] border-b px-4 py-3">
                  Column name
                </th>

                <th scope="col" className="border-b px-4 py-3">
                  Data type
                </th>

                <th scope="col" className="w-24 border-b px-4 py-3">
                  Nullable
                </th>
              </tr>
            </thead>

            <tbody>
              {dataset.columns.map((column, index) => (
                <tr key={index} className="hover:bg-muted/60">
                  <td className="border-b px-4 py-3 font-mono text-muted-foreground">
                    {index + 1}
                  </td>

                  <th
                    scope="row"
                    className="border-b px-4 py-3 font-normal [overflow-wrap:anywhere]"
                  >
                    {column.name}
                  </th>

                  <td className="border-b px-4 py-3 font-mono text-primary [overflow-wrap:anywhere]">
                    {column.type}
                  </td>

                  <td className="border-b px-4 py-3">
                    <Badge variant="outline">
                      {column.nullable ? "Yes" : "No"}
                    </Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <p className="border-t px-4 py-3 text-xs text-muted-foreground">
          Column definitions reported by the DuckDB analytics engine.
        </p>
      </div>
    </details>
  );
}
