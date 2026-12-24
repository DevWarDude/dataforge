"use client";

import { visualQuerySchema } from "@/lib/persistence/workspace-preferences";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Code,
  Database,
  LoaderCircle,
  Play,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Square,
  TriangleAlert,
  Trash2,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { SqlResults } from "@/components/sql/sql-results";

import {
  useWorkspace,
  useSavedState,
} from "@/components/providers/workspace-provider";
import { selectActiveDataset } from "@/stores/workspace-store";

import type { Dataset } from "@/lib/analytics/dataset-import";

import {
  executeSql,
  type SqlExecutionResult,
} from "@/lib/analytics/sql-execution";

import {
  getSqlDatasetBindings,
  SQL_MAX_COLUMNS,
  SQL_MAX_ROWS,
  type SqlDatasetBinding,
} from "@/lib/analytics/sql-query";

import {
  compileVisualQuery,
  createDefaultVisualQuery,
  MAX_VISUAL_FILTERS,
  MAX_VISUAL_AGGREGATES,
  MAX_FILTER_LENGTH,
  type CompiledVisualQuery,
  type FilterOperator,
  type VisualFilter,
  type VisualAggregate,
  type VisualQuery,
} from "@/lib/analytics/visual-query";

const SELECT_CLASS =
  "h-9 w-full min-w-0 rounded-md border border-input bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50";

const FILTER_OPERATORS: [FilterOperator, string][] = [
  ["eq", "Equals"],
  ["neq", "Does not equal"],
  ["gt", "Greater than"],
  ["gte", "Greater than or equal"],
  ["lt", "Less than"],
  ["lte", "Less than or equal"],
  ["contains", "Contains"],
  ["not_contains", "Does not contain"],
  ["is_null", "Is NULL"],
  ["is_not_null", "Is not NULL"],
];

const AGGREGATIONS: [VisualAggregate["kind"], string][] = [
  ["count_rows", "Count all rows"],
  ["count", "Count non-null values"],
  ["sum", "Sum"],
  ["avg", "Average"],
  ["min", "Minimum"],
  ["max", "Maximum"],
];

type QueryState =
  | { status: "idle" }
  | { status: "running" }
  | { status: "cancelled" }
  | { status: "error"; message: string }
  | {
      status: "success";
      result: SqlExecutionResult;
      sql: string;
    };

type Compilation =
  | { compiled: CompiledVisualQuery; error?: never }
  | { compiled?: never; error: string };

function isNumericType(type: string) {
  return /^(U?(TINYINT|SMALLINT|INTEGER|BIGINT|HUGEINT)|FLOAT|DOUBLE|REAL|DECIMAL)\b/i.test(
    type,
  );
}

export function VisualQueryBuilder() {
  const datasets = useWorkspace((state) => state.datasets);
  const activeDataset = useWorkspace(selectActiveDataset);
  const selectDataset = useWorkspace((state) => state.selectDataset);

  const bindings = useMemo(() => getSqlDatasetBindings(datasets), [datasets]);

  const binding =
    bindings.find((item) => item.dataset.id === activeDataset?.id) ??
    bindings[0];

  return (
    <section className="mx-auto flex w-full min-w-0 flex-col gap-5 p-4 sm:p-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-3">
          <div className="grid size-11 shrink-0 place-items-center rounded-lg border bg-card">
            <SlidersHorizontal
              size={20}
              className="text-primary"
              aria-hidden="true"
            />
          </div>

          <div>
            <h1 className="text-xl font-semibold tracking-tight">
              Query builder
            </h1>
            <p className="mt-1 text-xs text-muted-foreground">
              Explore and summarize data without writing SQL.
            </p>
          </div>
        </div>

        <Badge variant="outline">Visual analysis</Badge>
      </header>

      {!binding ? (
        <div className="flex min-h-64 flex-col items-center justify-center gap-3 rounded-lg border border-dashed bg-card p-6 text-center">
          <Database
            size={28}
            className="text-muted-foreground"
            aria-hidden="true"
          />

          <h2 className="text-sm font-semibold">No datasets available</h2>

          <p className="max-w-sm text-xs leading-relaxed text-muted-foreground">
            Import a CSV, JSON or Parquet dataset in the Data Explorer to start
            building visual queries.
          </p>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-end justify-between gap-4 rounded-lg border bg-card p-4">
            <label className="w-full max-w-sm space-y-2">
              <span className="block text-xs font-medium">Source dataset</span>

              <select
                className={SELECT_CLASS}
                value={binding.dataset.id}
                onChange={(event) => selectDataset(event.target.value)}
              >
                {bindings.map((item) => (
                  <option key={item.dataset.id} value={item.dataset.id}>
                    {item.dataset.name} ({item.tableName})
                  </option>
                ))}
              </select>
            </label>

            <div className="flex flex-wrap gap-4 font-mono text-xs text-muted-foreground">
              <span>{binding.dataset.rowCount.toLocaleString()} rows</span>
              <span>{binding.dataset.columnCount} columns</span>
            </div>
          </div>

          <QueryPanel
            key={binding.dataset.id}
            binding={binding}
            datasets={datasets}
          />
        </>
      )}
    </section>
  );
}

function QueryPanel({
  binding,
  datasets,
}: {
  binding: SqlDatasetBinding;
  datasets: Dataset[];
}) {
  const columns = binding.dataset.columns;

  const [query, setQuery] = useSavedState<VisualQuery>(
    `visualQuery:${binding.dataset.id}`,
    () => createDefaultVisualQuery(binding),
    visualQuerySchema,
  );

  const [state, setState] = useState<QueryState>({
    status: "idle",
  });

  const controllerRef = useRef<AbortController | null>(null);

  const running = state.status === "running";

  const compilation = useMemo<Compilation>(() => {
    try {
      return {
        compiled: compileVisualQuery(binding, query),
      };
    } catch (error) {
      return {
        error:
          error instanceof Error ? error.message : "Unable to generate SQL.",
      };
    }
  }, [binding, query]);

  const { compiled, error: compilationError } = compilation;

  const maxSelection = SQL_MAX_COLUMNS - query.aggregates.length;

  const numericColumns = useMemo(
    () =>
      columns.flatMap((column, index) =>
        isNumericType(column.type) ? [index] : [],
      ),
    [columns],
  );

  useEffect(() => {
    return () => {
      const active = controllerRef.current;
      controllerRef.current = null;
      active?.abort();
    };
  }, []);

  function updateQuery(patch: Partial<VisualQuery>) {
    setQuery((previous) => ({
      ...previous,
      ...patch,
    }));
  }

  function changeMode(mode: VisualQuery["mode"]) {
    if (mode === query.mode) return;

    updateQuery({
      mode,
      columns:
        mode === "records" ? createDefaultVisualQuery(binding).columns : [],
      aggregates: mode === "summary" ? [{ kind: "count_rows" }] : [],
      sort: undefined,
    });
  }

  function toggleColumn(index: number) {
    setQuery((previous) => {
      const selected = previous.columns.includes(index);

      if (
        !selected &&
        previous.columns.length + previous.aggregates.length >= SQL_MAX_COLUMNS
      ) {
        return previous;
      }

      return {
        ...previous,
        columns: selected
          ? previous.columns.filter((item) => item !== index)
          : [...previous.columns, index],
        sort: undefined,
      };
    });
  }

  function updateFilter(index: number, patch: Partial<VisualFilter>) {
    setQuery((previous) => ({
      ...previous,
      filters: previous.filters.map((filter, position) =>
        position === index ? { ...filter, ...patch } : filter,
      ),
    }));
  }

  function replaceAggregate(index: number, aggregate: VisualAggregate) {
    updateQuery({
      aggregates: query.aggregates.map((item, position) =>
        position === index ? aggregate : item,
      ),
      sort: undefined,
    });
  }

  function changeAggregateKind(index: number, kind: VisualAggregate["kind"]) {
    if (kind === "count_rows") {
      replaceAggregate(index, { kind });
      return;
    }

    const available =
      kind === "sum" || kind === "avg"
        ? numericColumns
        : columns.map((_, position) => position);

    const current = query.aggregates[index];

    const columnIndex =
      current.kind !== "count_rows" && available.includes(current.columnIndex)
        ? current.columnIndex
        : available[0];

    if (columnIndex === undefined) return;

    replaceAggregate(index, {
      kind,
      columnIndex,
    });
  }

  async function runQuery() {
    if (!compiled || controllerRef.current) return;

    const controller = new AbortController();
    controllerRef.current = controller;

    const submittedSql = compiled.sql;

    setState({ status: "running" });

    try {
      const result = await executeSql(
        submittedSql,
        datasets,
        controller.signal,
      );

      if (controllerRef.current !== controller) return;

      setState({
        status: "success",
        result,
        sql: submittedSql,
      });
    } catch (error) {
      if (controllerRef.current !== controller) return;

      setState(
        controller.signal.aborted
          ? { status: "cancelled" }
          : {
              status: "error",
              message:
                error instanceof Error
                  ? error.message.slice(0, 3000)
                  : "Query execution failed.",
            },
      );
    } finally {
      if (controllerRef.current === controller) {
        controllerRef.current = null;
      }
    }
  }

  return (
    <div className="min-w-0 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline">
            {query.mode === "records" ? "Records" : "Summary"}
          </Badge>

          <Badge variant="outline">{query.filters.length} filters</Badge>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={running}
            onClick={() => {
              setQuery(createDefaultVisualQuery(binding));
              setState({ status: "idle" });
            }}
          >
            <RotateCcw size={14} />
            Reset
          </Button>

          {running ? (
            <Button
              variant="outline"
              size="sm"
              onClick={() => controllerRef.current?.abort()}
            >
              <Square size={14} />
              Cancel query
            </Button>
          ) : (
            <Button
              size="sm"
              disabled={!compiled}
              onClick={() => void runQuery()}
            >
              <Play size={14} />
              Run query
            </Button>
          )}
        </div>
      </div>

      <fieldset
        disabled={running}
        className="grid min-w-0 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(260px,0.65fr)]"
      >
        <legend className="sr-only">Query configuration</legend>

        <div className="min-w-0 space-y-4">
          <section className="rounded-lg border bg-card">
            <header className="border-b px-4 py-3">
              <h2 className="text-sm font-semibold">1. Select columns</h2>
            </header>

            <div className="space-y-4 p-4">
              <label className="block space-y-2">
                <span className="text-xs font-medium">Query mode</span>

                <select
                  className={SELECT_CLASS}
                  value={query.mode}
                  onChange={(event) =>
                    changeMode(
                      event.target.value === "summary" ? "summary" : "records",
                    )
                  }
                >
                  <option value="records">Explore records</option>
                  <option value="summary">Summarize data</option>
                </select>
              </label>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-muted-foreground">
                  {query.mode === "summary"
                    ? "Group by columns (optional)"
                    : "Columns to return"}{" "}
                  · {query.columns.length} selected
                </p>

                <div className="flex gap-1">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() =>
                      updateQuery({
                        columns: columns
                          .slice(0, maxSelection)
                          .map((_, index) => index),
                        sort: undefined,
                      })
                    }
                  >
                    Select all
                  </Button>

                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() =>
                      updateQuery({
                        columns: [],
                        sort: undefined,
                      })
                    }
                  >
                    Clear
                  </Button>
                </div>
              </div>

              <div className="max-h-56 space-y-1 overflow-y-auto rounded-md border bg-background p-2">
                {columns.map((column, index) => {
                  const checked = query.columns.includes(index);

                  return (
                    <label
                      key={index}
                      className="flex min-w-0 cursor-pointer items-center gap-3 rounded-md px-2 py-2 hover:bg-muted"
                    >
                      <input
                        type="checkbox"
                        className="size-4 shrink-0 accent-primary"
                        checked={checked}
                        disabled={
                          !checked && query.columns.length >= maxSelection
                        }
                        onChange={() => toggleColumn(index)}
                      />

                      <span
                        title={column.name}
                        className="min-w-0 flex-1 truncate text-xs font-medium"
                      >
                        {column.name}
                      </span>

                      <span
                        title={column.type}
                        className="max-w-28 truncate font-mono text-[10px] text-muted-foreground"
                      >
                        {column.type}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>
          </section>

          <section className="rounded-lg border bg-card">
            <header className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3">
              <h2 className="text-sm font-semibold">2. Filters</h2>

              <Button
                variant="outline"
                size="sm"
                disabled={query.filters.length >= MAX_VISUAL_FILTERS}
                onClick={() =>
                  updateQuery({
                    filters: [
                      ...query.filters,
                      {
                        columnIndex: 0,
                        operator: "eq",
                        value: "",
                      },
                    ],
                  })
                }
              >
                <Plus size={14} />
                Add filter
              </Button>
            </header>

            <div className="space-y-3 p-4">
              {query.filters.length === 0 && (
                <p className="text-xs text-muted-foreground">
                  No filters. All records are included.
                </p>
              )}

              {query.filters.map((filter, index) => (
                <div key={index} className="space-y-2">
                  {index > 0 && <Badge variant="outline">AND</Badge>}

                  <div className="grid gap-2 rounded-md border bg-background p-3 sm:grid-cols-2">
                    <label className="min-w-0 space-y-1.5">
                      <span className="text-[11px] text-muted-foreground">
                        Column
                      </span>

                      <select
                        className={SELECT_CLASS}
                        value={filter.columnIndex}
                        onChange={(event) =>
                          updateFilter(index, {
                            columnIndex: Number(event.target.value),
                            value: "",
                          })
                        }
                      >
                        {columns.map((column, position) => (
                          <option key={position} value={position}>
                            {column.name}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="min-w-0 space-y-1.5">
                      <span className="text-[11px] text-muted-foreground">
                        Condition
                      </span>

                      <select
                        className={SELECT_CLASS}
                        value={filter.operator}
                        onChange={(event) =>
                          updateFilter(index, {
                            operator: event.target.value as FilterOperator,
                          })
                        }
                      >
                        {FILTER_OPERATORS.map(([value, label]) => (
                          <option key={value} value={value}>
                            {label}
                          </option>
                        ))}
                      </select>
                    </label>

                    <div className="flex min-w-0 items-end gap-2 sm:col-span-2">
                      {filter.operator !== "is_null" &&
                        filter.operator !== "is_not_null" && (
                          <label className="min-w-0 flex-1 space-y-1.5">
                            <span className="text-[11px] text-muted-foreground">
                              Value
                            </span>

                            <Input
                              value={filter.value}
                              maxLength={MAX_FILTER_LENGTH}
                              placeholder="Enter a value"
                              onChange={(event) =>
                                updateFilter(index, {
                                  value: event.target.value,
                                })
                              }
                            />
                          </label>
                        )}

                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Remove filter ${index + 1}`}
                        title="Remove filter"
                        onClick={() =>
                          updateQuery({
                            filters: query.filters.filter(
                              (_, position) => position !== index,
                            ),
                          })
                        }
                      >
                        <Trash2 size={15} />
                      </Button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {query.mode === "summary" && (
            <section className="rounded-lg border bg-card">
              <header className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3">
                <h2 className="text-sm font-semibold">3. Aggregations</h2>

                <Button
                  variant="outline"
                  size="sm"
                  disabled={
                    query.aggregates.length >= MAX_VISUAL_AGGREGATES ||
                    query.columns.length + query.aggregates.length >=
                      SQL_MAX_COLUMNS
                  }
                  onClick={() =>
                    updateQuery({
                      aggregates: [...query.aggregates, { kind: "count_rows" }],
                      sort: undefined,
                    })
                  }
                >
                  <Plus size={14} />
                  Add aggregation
                </Button>
              </header>

              <div className="space-y-3 p-4">
                {query.aggregates.length === 0 && (
                  <p className="text-xs text-muted-foreground">
                    Add an aggregation to summarize records.
                  </p>
                )}

                {query.aggregates.map((aggregate, index) => (
                  <div
                    key={index}
                    className="space-y-3 rounded-md border bg-background p-3"
                  >
                    <label className="block space-y-1.5">
                      <span className="text-[11px] text-muted-foreground">
                        Calculation
                      </span>

                      <select
                        className={SELECT_CLASS}
                        value={aggregate.kind}
                        onChange={(event) =>
                          changeAggregateKind(
                            index,
                            event.target.value as VisualAggregate["kind"],
                          )
                        }
                      >
                        {AGGREGATIONS.map(([value, label]) => (
                          <option
                            key={value}
                            value={value}
                            disabled={
                              (value === "sum" || value === "avg") &&
                              numericColumns.length === 0
                            }
                          >
                            {label}
                          </option>
                        ))}
                      </select>
                    </label>

                    <div className="flex min-w-0 items-end gap-2">
                      {aggregate.kind !== "count_rows" && (
                        <label className="min-w-0 flex-1 space-y-1.5">
                          <span className="text-[11px] text-muted-foreground">
                            Column
                          </span>

                          <select
                            className={SELECT_CLASS}
                            value={aggregate.columnIndex}
                            onChange={(event) =>
                              replaceAggregate(index, {
                                kind: aggregate.kind,
                                columnIndex: Number(event.target.value),
                              })
                            }
                          >
                            {columns.map((column, position) => (
                              <option
                                key={position}
                                value={position}
                                disabled={
                                  (aggregate.kind === "sum" ||
                                    aggregate.kind === "avg") &&
                                  !numericColumns.includes(position)
                                }
                              >
                                {column.name}
                              </option>
                            ))}
                          </select>
                        </label>
                      )}

                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Remove aggregation ${index + 1}`}
                        title="Remove aggregation"
                        onClick={() =>
                          updateQuery({
                            aggregates: query.aggregates.filter(
                              (_, position) => position !== index,
                            ),
                            sort: undefined,
                          })
                        }
                      >
                        <Trash2 size={15} />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>

        <div className="min-w-0 space-y-4">
          <section className="rounded-lg border bg-card">
            <header className="border-b px-4 py-3">
              <h2 className="text-sm font-semibold">Result settings</h2>
            </header>

            <div className="space-y-4 p-4">
              <label className="block space-y-2">
                <span className="text-xs font-medium">Sort by</span>

                <select
                  className={SELECT_CLASS}
                  disabled={!compiled}
                  value={query.sort?.outputIndex ?? ""}
                  onChange={(event) =>
                    updateQuery({
                      sort:
                        event.target.value === ""
                          ? undefined
                          : {
                              outputIndex: Number(event.target.value),
                              direction: query.sort?.direction ?? "asc",
                            },
                    })
                  }
                >
                  <option value="">No sorting</option>

                  {compiled?.outputs.map((output, index) => (
                    <option key={index} value={index}>
                      {output.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-2">
                <span className="text-xs font-medium">Sort direction</span>

                <select
                  className={SELECT_CLASS}
                  disabled={!query.sort}
                  value={query.sort?.direction ?? "asc"}
                  onChange={(event) => {
                    if (!query.sort) return;

                    updateQuery({
                      sort: {
                        ...query.sort,
                        direction:
                          event.target.value === "desc" ? "desc" : "asc",
                      },
                    });
                  }}
                >
                  <option value="asc">Ascending</option>
                  <option value="desc">Descending</option>
                </select>
              </label>

              <label className="block space-y-2">
                <span className="text-xs font-medium">Row limit</span>

                <select
                  className={SELECT_CLASS}
                  value={query.limit}
                  onChange={(event) =>
                    updateQuery({
                      limit: Number(event.target.value),
                    })
                  }
                >
                  {[10, 50, 100, 250, 500, SQL_MAX_ROWS].map((limit) => (
                    <option key={limit} value={limit}>
                      {limit.toLocaleString()} rows
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </section>

          <section className="min-w-0 overflow-hidden rounded-lg border bg-card">
            <header className="flex items-center gap-2 border-b px-4 py-3">
              <Code size={16} className="text-primary" aria-hidden="true" />

              <h2 className="text-sm font-semibold">Generated SQL</h2>
            </header>

            {compiled ? (
              <pre className="max-h-80 overflow-auto whitespace-pre-wrap break-words p-4 font-mono text-xs leading-relaxed">
                {compiled.sql}
              </pre>
            ) : (
              <p className="p-4 text-xs leading-relaxed text-muted-foreground">
                {compilationError}
              </p>
            )}

            <footer className="border-t px-4 py-3 text-[11px] leading-relaxed text-muted-foreground">
              SQL is generated automatically from your selections. Queries run
              locally through DuckDB.
            </footer>
          </section>
        </div>
      </fieldset>

      {state.status === "idle" && (
        <div className="flex min-h-36 flex-col items-center justify-center gap-2 rounded-lg border border-dashed bg-card p-6 text-center">
          <Database
            size={24}
            className="text-muted-foreground"
            aria-hidden="true"
          />
          <p className="text-sm font-medium">No query results yet</p>
          <p className="text-xs text-muted-foreground">
            Configure your query and select Run query.
          </p>
        </div>
      )}

      {state.status === "running" && (
        <div
          role="status"
          className="flex min-h-36 flex-col items-center justify-center gap-3 rounded-lg border bg-card p-6"
        >
          <LoaderCircle
            className="animate-spin text-primary"
            aria-hidden="true"
          />
          <p className="text-sm font-medium">Executing query...</p>
        </div>
      )}

      {state.status === "cancelled" && (
        <div role="status" className="rounded-lg border bg-card p-5 text-sm">
          Query cancelled. Your original datasets are unchanged.
        </div>
      )}

      {state.status === "error" && (
        <div
          role="alert"
          className="space-y-3 rounded-lg border border-destructive/30 bg-card p-5"
        >
          <h2 className="flex items-center gap-2 text-sm font-semibold text-destructive">
            <TriangleAlert size={17} />
            Query execution failed
          </h2>

          <pre className="max-h-56 overflow-auto whitespace-pre-wrap break-words rounded-md bg-muted/50 p-3 font-mono text-xs">
            {state.message}
          </pre>

          <p className="text-xs text-muted-foreground">
            Review your filters and selected columns, then try again.
          </p>
        </div>
      )}

      {state.status === "success" && (
        <div className="min-w-0 space-y-3">
          {state.sql !== compiled?.sql && (
            <p role="status" className="text-xs text-muted-foreground">
              Configuration changed. Run the query again to refresh these
              results.
            </p>
          )}

          <SqlResults result={state.result} />
        </div>
      )}
    </div>
  );
}
