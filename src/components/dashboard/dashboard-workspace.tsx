"use client";

import { createChartPngExport } from "@/lib/export/chart-png";
import { downloadArtifact } from "@/lib/export/download";

import { dashboardSchema } from "@/lib/persistence/workspace-preferences";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  BarChart3,
  Database,
  Download,
  LayoutDashboard,
  LoaderCircle,
  Pencil,
  Plus,
  RefreshCw,
  Square,
  Trash2,
  TriangleAlert,
  X,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  useWorkspace,
  useSavedState,
} from "@/components/providers/workspace-provider";

import {
  CHART_TYPES,
  CHART_AGGREGATIONS,
  MAX_DASHBOARD_CHARTS,
  compileChartQuery,
  createDefaultChartConfig,
  isChartNumericType,
  maxChartPoints,
  prepareChartData,
  type ChartConfig,
  type ChartData,
  type ChartKind,
  type ChartAggregation,
  type ChartQueryPlan,
} from "@/lib/analytics/chart-query";

import {
  getSqlDatasetBindings,
  type SqlDatasetBinding,
} from "@/lib/analytics/sql-query";

import { executeSql } from "@/lib/analytics/sql-execution";
import type { Dataset } from "@/lib/analytics/dataset-import";
import { ChartVisualization } from "./chart-visualization";

const SELECT_CLASS =
  "h-9 w-full min-w-0 rounded-md border border-input bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50";

const KIND_LABELS: Record<ChartKind, string> = {
  bar: "Bar chart",
  line: "Line chart",
  area: "Area chart",
  pie: "Pie chart",
  donut: "Donut chart",
  scatter: "Scatter plot",
  kpi: "KPI card",
};

const AGGREGATION_LABELS: Record<ChartAggregation, string> = {
  count_rows: "Count records",
  sum: "Sum",
  avg: "Average",
  min: "Minimum",
  max: "Maximum",
};

type DashboardChart = {
  id: string;
  config: ChartConfig;
  plan: ChartQueryPlan;
  data: ChartData;
  sourceName: string;
  durationMs: number;
};

function ChartCard({
  chart,
  active,
  busy,
  onEdit,
  onRefresh,
  onRemove,
}: {
  chart: DashboardChart;
  active: boolean;
  busy: boolean;
  onEdit: () => void;
  onRefresh: () => void;
  onRemove: () => void;
}) {
  const { config, plan, data } = chart;

  const chartRef = useRef<HTMLElement>(null);
  const exportLock = useRef(false);

  const [exporting, setExporting] = useState(false);

  const [exportError, setExportError] = useState<string | null>(null);

  async function exportChart() {
    if (exportLock.current || !chartRef.current) return;

    exportLock.current = true;

    setExporting(true);
    setExportError(null);

    try {
      const artifact = await createChartPngExport({
        root: chartRef.current,
        title: config.title,
        sourceName: chart.sourceName,
        plan,
        data,
      });

      downloadArtifact(artifact);
    } catch (error) {
      setExportError(
        error instanceof Error
          ? error.message.slice(0, 1000)
          : "Unable to export chart.",
      );
    } finally {
      exportLock.current = false;
      setExporting(false);
    }
  }

  return (
    <article
      ref={chartRef}
      className="flex min-w-0 flex-col overflow-hidden rounded-lg border bg-card"
    >
      <header className="flex flex-wrap items-start justify-between gap-3 border-b p-4">
        <div className="min-w-0 flex-1">
          <h3
            title={config.title}
            className="break-words text-sm font-semibold"
          >
            {config.title}
          </h3>

          <p
            title={chart.sourceName}
            className="mt-1 truncate text-xs text-muted-foreground"
          >
            {chart.sourceName}
          </p>

          <div className="mt-2 flex flex-wrap gap-1.5">
            <Badge variant="outline">{KIND_LABELS[config.kind]}</Badge>

            {data.limited && <Badge variant="outline">Limited results</Badge>}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            disabled={busy || exporting || !active}
            title="Export chart as PNG"
            aria-label={`Export ${config.title} as PNG`}
            onClick={() => void exportChart()}
          >
            {exporting ? (
              <LoaderCircle size={14} className="animate-spin" />
            ) : (
              <Download size={14} />
            )}
          </Button>

          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            disabled={busy || exporting}
            title="Edit chart"
            aria-label={`Edit ${config.title}`}
            onClick={onEdit}
          >
            <Pencil size={14} />
          </Button>

          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            disabled={busy || exporting}
            title="Refresh chart"
            aria-label={`Refresh ${config.title}`}
            onClick={onRefresh}
          >
            <RefreshCw size={14} />
          </Button>

          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            disabled={busy || exporting}
            title="Remove chart"
            aria-label={`Remove ${config.title}`}
            onClick={onRemove}
            className="hover:text-destructive"
          >
            <Trash2 size={14} />
          </Button>
        </div>
      </header>

      {exportError && (
        <p
          role="alert"
          className="break-words border-b px-4 py-3 text-xs text-destructive"
        >
          {exportError}
        </p>
      )}

      {active && (
        <ChartVisualization title={config.title} plan={plan} data={data} />
      )}

      {(data.limited || data.omittedRows > 0 || data.missingValues > 0) && (
        <div className="space-y-1 border-t bg-muted/30 px-4 py-3 text-[11px] leading-relaxed text-muted-foreground">
          {data.limited && (
            <p>
              {config.kind === "scatter"
                ? "Showing a limited subset ordered by the X column, not a representative sample."
                : `Showing up to ${plan.limit} groups. Additional groups are not displayed.`}
            </p>
          )}

          {data.limited &&
            (config.kind === "pie" || config.kind === "donut") && (
              <p>Proportions represent displayed categories only.</p>
            )}

          {data.omittedRows > 0 && (
            <p>{data.omittedRows} unplottable points omitted.</p>
          )}

          {data.missingValues > 0 && (
            <p>{data.missingValues} missing or non-finite values.</p>
          )}
        </div>
      )}

      {config.kind !== "kpi" && (
        <details className="border-t">
          <summary className="cursor-pointer px-4 py-3 text-xs font-medium">
            View chart data
          </summary>

          <div className="max-h-56 overflow-auto">
            <table className="w-full table-fixed text-left text-xs">
              <thead className="sticky top-0 bg-muted">
                <tr>
                  <th scope="col" className="break-words px-4 py-2 font-medium">
                    {plan.dimensionLabel}
                  </th>

                  <th
                    scope="col"
                    className="break-words px-4 py-2 text-right font-medium"
                  >
                    {plan.metricLabel}
                  </th>
                </tr>
              </thead>

              <tbody>
                {data.points.map((point, index) => (
                  <tr key={index} className="border-t">
                    <td
                      title={point.rawX ?? "NULL"}
                      className="truncate px-4 py-2"
                    >
                      {point.label}
                    </td>

                    <td
                      title={point.rawValue ?? "NULL"}
                      className="break-all px-4 py-2 text-right font-mono"
                    >
                      {point.rawValue ?? "NULL"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      )}

      <footer className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t px-4 py-3 text-[11px] text-muted-foreground">
        <span>
          {config.kind === "kpi"
            ? plan.metricLabel
            : `${data.points.length.toLocaleString()} points`}
        </span>

        <span className="font-mono">{chart.durationMs.toFixed(1)} ms</span>
      </footer>
    </article>
  );
}

export function DashboardWorkspace({
  active,
  onOpenData,
}: {
  active: boolean;
  onOpenData: () => void;
}) {
  const datasets = useWorkspace((state) => state.datasets);

  const selectedDatasetId = useWorkspace((state) => state.selectedDatasetId);

  const bindings = useMemo(() => getSqlDatasetBindings(datasets), [datasets]);

  const initialBinding =
    bindings.find((binding) => binding.dataset.id === selectedDatasetId) ??
    bindings[0];

  return (
    <section className="mx-auto flex w-full min-w-0 flex-col gap-5 p-4 sm:p-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-3">
          <div className="grid size-11 shrink-0 place-items-center rounded-lg border bg-card">
            <LayoutDashboard
              size={20}
              className="text-primary"
              aria-hidden="true"
            />
          </div>

          <div>
            <h1 className="text-xl font-semibold tracking-tight">Dashboard</h1>

            <p className="mt-1 text-xs text-muted-foreground">
              Create visualizations and explore your data.
            </p>
          </div>
        </div>

        <Badge variant="outline">Local analytics</Badge>
      </header>

      {initialBinding ? (
        <DashboardPanel
          active={active}
          datasets={datasets}
          bindings={bindings}
          initialBinding={initialBinding}
        />
      ) : (
        <div className="flex min-h-64 flex-col items-center justify-center gap-3 rounded-lg border border-dashed bg-card p-6 text-center">
          <Database
            size={28}
            aria-hidden="true"
            className="text-muted-foreground"
          />

          <h2 className="text-sm font-semibold">No datasets available</h2>

          <p className="max-w-sm text-xs leading-relaxed text-muted-foreground">
            Import a dataset before creating visualizations.
          </p>

          <Button variant="outline" size="sm" onClick={onOpenData}>
            Open Data Explorer
            <ArrowRight size={14} />
          </Button>
        </div>
      )}
    </section>
  );
}

function DashboardPanel({
  active,
  datasets,
  bindings,
  initialBinding,
}: {
  active: boolean;
  datasets: Dataset[];
  bindings: SqlDatasetBinding[];
  initialBinding: SqlDatasetBinding;
}) {
  const [charts, setCharts] = useSavedState<DashboardChart[]>(
    "dashboard",
    () => [],
    dashboardSchema,
  );

  const [draft, setDraft] = useState<ChartConfig>(() =>
    createDefaultChartConfig(initialBinding),
  );

  const [editingId, setEditingId] = useState<string | null>(null);
  const [operation, setOperation] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const controllerRef = useRef<AbortController | null>(null);
  const formRef = useRef<HTMLFormElement>(null);

  const busy = operation !== null;

  const binding = bindings.find((item) => item.dataset.id === draft.datasetId);

  const columns = binding?.dataset.columns ?? [];

  const numericColumns = columns.flatMap((column, index) =>
    isChartNumericType(column.type) ? [index] : [],
  );

  const scatter = draft.kind === "scatter";
  const kpi = draft.kind === "kpi";

  const validationError = useMemo(() => {
    try {
      const source = bindings.find(
        (item) => item.dataset.id === draft.datasetId,
      );

      if (!source) {
        return "Select an available source dataset.";
      }

      compileChartQuery(source, draft);

      return null;
    } catch (error) {
      return error instanceof Error
        ? error.message
        : "Invalid chart configuration.";
    }
  }, [bindings, draft]);

  useEffect(() => {
    return () => {
      const controller = controllerRef.current;
      controllerRef.current = null;
      controller?.abort();
    };
  }, []);

  function updateDraft(patch: Partial<ChartConfig>) {
    setDraft((previous) => ({
      ...previous,
      ...patch,
    }));

    setError(null);
    setNotice(null);
  }

  function changeKind(kind: ChartKind) {
    let dimension = draft.dimension;
    let metric = draft.metric;

    if (kind === "scatter") {
      dimension = numericColumns.includes(dimension)
        ? dimension
        : (numericColumns[0] ?? -1);

      metric =
        numericColumns.includes(metric) && metric !== dimension
          ? metric
          : (numericColumns.find((index) => index !== dimension) ?? -1);
    }

    updateDraft({
      kind,
      dimension,
      metric,
      limit: kind === "scatter" ? 100 : Math.min(50, maxChartPoints(kind)),
    });
  }

  function resetDraft() {
    setEditingId(null);
    setDraft(createDefaultChartConfig(binding ?? initialBinding));
    setError(null);
    setNotice(null);
  }

  function editChart(chart: DashboardChart) {
    setEditingId(chart.id);
    setDraft({ ...chart.config });
    setError(null);
    setNotice(null);

    formRef.current?.scrollIntoView({
      block: "start",
    });
  }

  async function runChart(
    config: ChartConfig,
    id: string | null,
    purpose: "save" | "refresh",
  ) {
    if (controllerRef.current) return;

    if (!id && charts.length >= MAX_DASHBOARD_CHARTS) {
      setError(`A dashboard supports up to ${MAX_DASHBOARD_CHARTS} charts.`);
      return;
    }

    const source = bindings.find(
      (item) => item.dataset.id === config.datasetId,
    );

    if (!source) {
      setError("The chart source dataset is unavailable.");
      return;
    }

    let plan: ChartQueryPlan;

    try {
      plan = compileChartQuery(source, config);
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "Invalid chart configuration.",
      );
      return;
    }

    const controller = new AbortController();

    controllerRef.current = controller;

    setOperation(
      purpose === "refresh"
        ? `Refreshing ${config.title}...`
        : `Creating ${config.title}...`,
    );

    setError(null);
    setNotice(null);

    try {
      const result = await executeSql(plan.sql, datasets, controller.signal);

      const data = prepareChartData(plan, result);

      if (controllerRef.current !== controller) return;

      const chart: DashboardChart = {
        id: id ?? crypto.randomUUID(),
        config: { ...config },
        plan,
        data,
        sourceName: source.dataset.name,
        durationMs: result.durationMs,
      };

      setCharts((previous) =>
        id
          ? previous.map((item) => (item.id === id ? chart : item))
          : [...previous, chart],
      );

      if (purpose === "save") {
        setEditingId(null);
      }

      setNotice(
        purpose === "refresh"
          ? "Chart refreshed."
          : id
            ? "Chart updated."
            : "Chart added to dashboard.",
      );
    } catch (error) {
      if (controllerRef.current !== controller) return;

      if (controller.signal.aborted) {
        setNotice("Chart operation cancelled.");
      } else {
        setError(
          error instanceof Error
            ? error.message.slice(0, 3000)
            : "Unable to generate chart.",
        );
      }
    } finally {
      if (controllerRef.current === controller) {
        controllerRef.current = null;
        setOperation(null);
      }
    }
  }

  return (
    <div className="min-w-0 space-y-5">
      <form
        ref={formRef}
        className="min-w-0 scroll-mt-4 rounded-lg border bg-card"
        onSubmit={(event) => {
          event.preventDefault();

          if (!validationError) {
            void runChart(draft, editingId, "save");
          }
        }}
      >
        <header className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3">
          <div className="flex items-center gap-2">
            <BarChart3 size={17} aria-hidden="true" className="text-primary" />

            <h2 className="text-sm font-semibold">
              {editingId ? "Edit visualization" : "Create visualization"}
            </h2>
          </div>

          <Badge variant="outline">
            {charts.length}/{MAX_DASHBOARD_CHARTS} charts
          </Badge>
        </header>

        <fieldset
          disabled={busy}
          className="grid min-w-0 gap-4 p-4 sm:grid-cols-2 xl:grid-cols-3"
        >
          <legend className="sr-only">Chart configuration</legend>

          <label className="min-w-0 space-y-2">
            <span className="block text-xs font-medium">Source dataset</span>

            <select
              className={SELECT_CLASS}
              value={draft.datasetId}
              onChange={(event) => {
                const source = bindings.find(
                  (item) => item.dataset.id === event.target.value,
                );

                if (source) {
                  setDraft(createDefaultChartConfig(source));
                  setError(null);
                  setNotice(null);
                }
              }}
            >
              {bindings.map((item) => (
                <option key={item.dataset.id} value={item.dataset.id}>
                  {item.dataset.name}
                </option>
              ))}
            </select>
          </label>

          <label className="min-w-0 space-y-2">
            <span className="block text-xs font-medium">Chart title</span>

            <Input
              value={draft.title}
              maxLength={100}
              onChange={(event) => updateDraft({ title: event.target.value })}
              placeholder="Enter chart title"
            />
          </label>

          <label className="min-w-0 space-y-2">
            <span className="block text-xs font-medium">Chart type</span>

            <select
              className={SELECT_CLASS}
              value={draft.kind}
              onChange={(event) => changeKind(event.target.value as ChartKind)}
            >
              {CHART_TYPES.map((kind) => (
                <option
                  key={kind}
                  value={kind}
                  disabled={kind === "scatter" && numericColumns.length < 2}
                >
                  {KIND_LABELS[kind]}
                </option>
              ))}
            </select>
          </label>

          {!kpi && (
            <label className="min-w-0 space-y-2">
              <span className="block text-xs font-medium">
                {scatter ? "X-axis column" : "Group by column"}
              </span>

              <select
                className={SELECT_CLASS}
                value={draft.dimension}
                onChange={(event) =>
                  updateDraft({
                    dimension: Number(event.target.value),
                  })
                }
              >
                {columns.map((column, index) => (
                  <option
                    key={index}
                    value={index}
                    disabled={scatter && !numericColumns.includes(index)}
                  >
                    {column.name}
                  </option>
                ))}
              </select>
            </label>
          )}

          {!scatter && (
            <label className="min-w-0 space-y-2">
              <span className="block text-xs font-medium">Calculation</span>

              <select
                className={SELECT_CLASS}
                value={draft.aggregation}
                onChange={(event) =>
                  updateDraft({
                    aggregation: event.target.value as ChartAggregation,
                    metric: numericColumns.includes(draft.metric)
                      ? draft.metric
                      : (numericColumns[0] ?? -1),
                  })
                }
              >
                {CHART_AGGREGATIONS.map((aggregation) => (
                  <option
                    key={aggregation}
                    value={aggregation}
                    disabled={
                      aggregation !== "count_rows" &&
                      numericColumns.length === 0
                    }
                  >
                    {AGGREGATION_LABELS[aggregation]}
                  </option>
                ))}
              </select>
            </label>
          )}

          {(scatter || draft.aggregation !== "count_rows") && (
            <label className="min-w-0 space-y-2">
              <span className="block text-xs font-medium">
                {scatter ? "Y-axis column" : "Numeric metric"}
              </span>

              <select
                className={SELECT_CLASS}
                value={draft.metric}
                onChange={(event) =>
                  updateDraft({
                    metric: Number(event.target.value),
                  })
                }
              >
                <option value={-1} disabled>
                  Select a numeric column
                </option>

                {numericColumns.map((index) => (
                  <option
                    key={index}
                    value={index}
                    disabled={scatter && index === draft.dimension}
                  >
                    {columns[index].name}
                  </option>
                ))}
              </select>
            </label>
          )}

          {!kpi && (
            <label className="min-w-0 space-y-2">
              <span className="block text-xs font-medium">
                {scatter ? "Point limit" : "Group limit"}
              </span>

              <Input
                type="number"
                min={1}
                max={maxChartPoints(draft.kind)}
                step={1}
                required
                value={draft.limit || ""}
                onChange={(event) =>
                  updateDraft({
                    limit: Number(event.target.value),
                  })
                }
              />

              <span className="block text-[11px] text-muted-foreground">
                Maximum {maxChartPoints(draft.kind)}
              </span>
            </label>
          )}
        </fieldset>

        <footer className="flex flex-wrap items-center justify-between gap-3 border-t p-4">
          <div className="min-w-0 flex-1">
            <p
              aria-live="polite"
              className="text-xs leading-relaxed text-muted-foreground"
            >
              {validationError ??
                "Calculations run locally using your source dataset."}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {editingId && !busy && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={resetDraft}
              >
                <X size={14} />
                Cancel edit
              </Button>
            )}

            {busy ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => controllerRef.current?.abort()}
              >
                <Square size={14} />
                Cancel operation
              </Button>
            ) : (
              <Button
                type="submit"
                size="sm"
                disabled={
                  Boolean(validationError) ||
                  (!editingId && charts.length >= MAX_DASHBOARD_CHARTS)
                }
              >
                {editingId ? <RefreshCw size={14} /> : <Plus size={14} />}

                {editingId ? "Save changes" : "Add chart"}
              </Button>
            )}
          </div>
        </footer>
      </form>

      {operation && (
        <div
          role="status"
          className="flex items-center gap-3 rounded-lg border bg-card p-4 text-xs"
        >
          <LoaderCircle
            size={17}
            className="shrink-0 animate-spin text-primary"
            aria-hidden="true"
          />

          {operation}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="space-y-2 rounded-lg border border-destructive/30 bg-card p-4"
        >
          <h2 className="flex items-center gap-2 text-sm font-semibold text-destructive">
            <TriangleAlert size={16} />
            Chart generation failed
          </h2>

          <pre className="max-h-40 overflow-auto whitespace-pre-wrap break-words font-mono text-xs">
            {error}
          </pre>
        </div>
      )}

      {notice && (
        <p
          role="status"
          className="rounded-lg border bg-card p-3 text-xs text-muted-foreground"
        >
          {notice}
        </p>
      )}

      <section className="min-w-0 space-y-3">
        <header className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold">Your visualizations</h2>

          <span className="text-xs text-muted-foreground">
            {charts.length} charts
          </span>
        </header>

        {charts.length === 0 ? (
          <div className="flex min-h-56 flex-col items-center justify-center gap-3 rounded-lg border border-dashed bg-card p-6 text-center">
            <BarChart3
              size={30}
              className="text-muted-foreground"
              aria-hidden="true"
            />

            <p className="text-sm font-medium">Your dashboard is empty</p>

            <p className="max-w-sm text-xs leading-relaxed text-muted-foreground">
              Configure a visualization above and select Add chart to start
              building your dashboard.
            </p>
          </div>
        ) : (
          <div className="grid min-w-0 items-start gap-4 xl:grid-cols-2">
            {charts.map((chart) => (
              <ChartCard
                key={chart.id}
                chart={chart}
                active={active}
                busy={busy}
                onEdit={() => editChart(chart)}
                onRefresh={() =>
                  void runChart(chart.config, chart.id, "refresh")
                }
                onRemove={() => {
                  setCharts((previous) =>
                    previous.filter((item) => item.id !== chart.id),
                  );

                  if (editingId === chart.id) {
                    resetDraft();
                  }

                  setNotice("Chart removed.");
                }}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
