import {
  ArrowUpFromLine,
  ChartColumn,
  Database,
  Table2,
  Terminal,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";

const capabilities = [
  {
    title: "Explore",
    description: "Inspect datasets with a high-performance data grid.",
    icon: Table2,
  },
  {
    title: "Query",
    description: "Work with your datasets using SQL.",
    icon: Terminal,
  },
  {
    title: "Visualize",
    description: "Turn raw data into meaningful visual insights.",
    icon: ChartColumn,
  },
];

export function EmptyWorkspace() {
  return (
    <div className="mx-auto flex min-h-full w-full max-w-4xl flex-col justify-center px-4 py-10 sm:px-8 lg:px-12">
      <div className="space-y-8">
        <section className="space-y-4">
          <Badge variant="primary">
            <Database size={12} aria-hidden="true" />
            Analytics workspace
          </Badge>

          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
            Start with your data.
          </h1>

          <p className="max-w-lg leading-relaxed text-muted-foreground">
            Explore datasets, write SQL queries and uncover insights in a
            workspace designed for browser-based analytics.
          </p>
        </section>

        <section
          aria-labelledby="dataset-heading"
          className="rounded-xl border border-dashed border-input bg-card px-5 py-10 text-center sm:px-10 sm:py-14"
        >
          <div className="mx-auto mb-5 grid size-14 place-items-center rounded-xl border bg-secondary">
            <ArrowUpFromLine
              size={23}
              className="text-muted-foreground"
              aria-hidden="true"
            />
          </div>

          <h2
            id="dataset-heading"
            className="text-base font-semibold tracking-tight"
          >
            Your workspace is empty
          </h2>

          <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-muted-foreground">
            Dataset importing will be available once the analytics engine is
            connected.
          </p>

          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <Badge variant="outline">CSV</Badge>
            <Badge variant="outline">JSON</Badge>
            <Badge variant="outline">Parquet</Badge>
          </div>
        </section>

        <section
          aria-label="Analytics capabilities"
          className="grid gap-3 sm:grid-cols-3"
        >
          {capabilities.map(({ title, description, icon: Icon }) => (
            <article
              key={title}
              className="min-w-0 space-y-3 rounded-lg border bg-card p-5"
            >
              <div className="grid size-9 place-items-center rounded-md border bg-muted">
                <Icon
                  size={17}
                  className="text-foreground"
                  aria-hidden="true"
                />
              </div>

              <h2 className="text-sm font-semibold">{title}</h2>

              <p className="text-xs leading-relaxed text-muted-foreground">
                {description}
              </p>
            </article>
          ))}
        </section>
      </div>
    </div>
  );
}
