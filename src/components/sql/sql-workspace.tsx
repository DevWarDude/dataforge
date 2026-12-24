"use client";

import { stringPreferenceSchema } from "@/lib/persistence/workspace-preferences";

import { useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import {
  Code,
  Database,
  LoaderCircle,
  Play,
  Square,
  TriangleAlert,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  useWorkspace,
  useSavedState,
} from "@/components/providers/workspace-provider";

import {
  executeSql,
  type SqlExecutionResult,
} from "@/lib/analytics/sql-execution";

import {
  getSqlDatasetBindings,
  SQL_MAX_LENGTH,
} from "@/lib/analytics/sql-query";

import { SqlResults } from "./sql-results";

const SqlEditor = dynamic(() => import("./sql-editor"), {
  ssr: false,
  loading: () => (
    <div role="status" className="grid h-full place-items-center">
      <LoaderCircle
        className="animate-spin text-primary"
        aria-label="Loading editor"
      />
    </div>
  ),
});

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

export function SqlWorkspace() {
  const datasets = useWorkspace((state) => state.datasets);

  const selectedDatasetId = useWorkspace((state) => state.selectedDatasetId);

  const bindings = useMemo(() => getSqlDatasetBindings(datasets), [datasets]);

  const [sql, setSql] = useSavedState<string>(
    "sqlDraft",
    () => {
      const binding =
        bindings.find((item) => item.dataset.id === selectedDatasetId) ??
        bindings[0];

      return binding
        ? `SELECT *\nFROM ${binding.tableName}\nLIMIT 100;`
        : "SELECT 42 AS answer;";
    },
    stringPreferenceSchema,
  );

  const [state, setState] = useState<QueryState>({
    status: "idle",
  });

  const controllerRef = useRef<AbortController | null>(null);

  const running = state.status === "running";

  const canRun =
    !running && Boolean(sql.trim()) && sql.length <= SQL_MAX_LENGTH;

  useEffect(() => {
    return () => {
      const active = controllerRef.current;

      controllerRef.current = null;

      active?.abort();
    };
  }, []);

  async function runQuery() {
    if (!canRun || controllerRef.current) return;

    const controller = new AbortController();

    controllerRef.current = controller;

    setState({ status: "running" });

    const submittedSql = sql;

    try {
      const result = await executeSql(
        submittedSql,
        datasets,
        controller.signal,
      );

      if (controllerRef.current !== controller) {
        return;
      }

      setState({
        status: "success",
        result,
        sql: submittedSql,
      });
    } catch (error) {
      if (controllerRef.current !== controller) {
        return;
      }

      if (controller.signal.aborted) {
        setState({ status: "cancelled" });
      } else {
        setState({
          status: "error",
          message:
            error instanceof Error
              ? error.message.slice(0, 3000)
              : "Unable to execute the SQL query.",
        });
      }
    } finally {
      if (controllerRef.current === controller) {
        controllerRef.current = null;
      }
    }
  }

  return (
    <section className="mx-auto flex w-full min-w-0 flex-col gap-5 p-4 sm:p-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-3">
          <div className="grid size-11 shrink-0 place-items-center rounded-lg border bg-card">
            <Code size={20} className="text-primary" aria-hidden="true" />
          </div>

          <div>
            <h1 className="text-xl font-semibold tracking-tight">SQL editor</h1>

            <p className="mt-1 text-xs text-muted-foreground">
              Query and analyze your datasets locally.
            </p>
          </div>
        </div>

        <Badge variant="outline">DuckDB · Read-only queries</Badge>
      </header>

      <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1fr)_260px]">
        <section className="min-w-0 overflow-hidden rounded-lg border bg-card">
          <header className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3">
            <h2 className="flex items-center gap-2 text-sm font-medium">
              <Code
                size={15}
                className="text-muted-foreground"
                aria-hidden="true"
              />
              Query
            </h2>

            <div className="flex items-center gap-2">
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
                  disabled={!canRun}
                  onClick={() => void runQuery()}
                >
                  <Play size={14} />
                  Run query
                </Button>
              )}
            </div>
          </header>

          <div className="h-[280px] min-w-0 sm:h-[320px]">
            <SqlEditor
              value={sql}
              bindings={bindings}
              onChange={setSql}
              onRun={() => void runQuery()}
            />
          </div>

          <footer className="flex flex-wrap items-center justify-between gap-2 border-t px-4 py-2.5 text-[11px] text-muted-foreground">
            <span className="font-mono">SQL · UTF-8</span>

            <span>
              {sql.length.toLocaleString()} / {SQL_MAX_LENGTH.toLocaleString()}{" "}
              characters
            </span>

            <span>
              Run:{" "}
              <kbd className="rounded border bg-muted px-1.5 py-0.5 font-mono">
                Ctrl/⌘ + Enter
              </kbd>
            </span>
          </footer>
        </section>

        <aside className="flex min-w-0 flex-col rounded-lg border bg-card">
          <header className="flex items-center justify-between gap-2 border-b px-4 py-3">
            <h2 className="flex items-center gap-2 text-sm font-medium">
              <Database size={15} className="text-primary" aria-hidden="true" />
              Available tables
            </h2>

            <Badge variant="outline">{bindings.length}</Badge>
          </header>

          <div className="max-h-[340px] space-y-2 overflow-y-auto p-3">
            {bindings.length === 0 && (
              <div className="space-y-2 rounded-md border border-dashed p-4">
                <p className="text-xs font-medium">No imported datasets</p>

                <p className="text-xs leading-relaxed text-muted-foreground">
                  Import a dataset in the Data Explorer to query its records
                  here. You can also run standalone SQL expressions.
                </p>
              </div>
            )}

            {bindings.map((binding) => (
              <details
                key={binding.dataset.id}
                className="group rounded-md border bg-background"
              >
                <summary className="cursor-pointer space-y-1 p-3">
                  <code
                    title={binding.tableName}
                    className="break-all font-mono text-xs font-medium text-primary"
                  >
                    {binding.tableName}
                  </code>

                  <p
                    title={binding.dataset.name}
                    className="truncate text-[11px] text-muted-foreground"
                  >
                    {binding.dataset.name}
                  </p>

                  <p className="text-[11px] text-muted-foreground">
                    {binding.dataset.rowCount.toLocaleString()} rows ·{" "}
                    {binding.dataset.columnCount} columns
                  </p>
                </summary>

                <div className="space-y-1 border-t p-2">
                  {binding.dataset.columns.map((column, index) => (
                    <div
                      key={index}
                      className="flex min-w-0 items-center justify-between gap-2 rounded px-2 py-1.5"
                    >
                      <span
                        title={column.name}
                        className="truncate font-mono text-[11px]"
                      >
                        {column.name}
                      </span>

                      <span
                        title={column.type}
                        className="max-w-28 truncate font-mono text-[10px] text-muted-foreground"
                      >
                        {column.type}
                      </span>
                    </div>
                  ))}
                </div>
              </details>
            ))}
          </div>

          <div className="mt-auto border-t p-3 text-[11px] leading-relaxed text-muted-foreground">
            Use these table names in your SQL queries. Press Ctrl/⌘ + Space for
            editor suggestions.
          </div>
        </aside>
      </div>

      {state.status === "idle" && (
        <div className="flex min-h-44 flex-col items-center justify-center gap-3 rounded-lg border border-dashed bg-card p-6 text-center">
          <Database
            size={24}
            className="text-muted-foreground"
            aria-hidden="true"
          />

          <p className="text-sm font-medium">No query results yet</p>

          <p className="max-w-sm text-xs leading-relaxed text-muted-foreground">
            Write a SQL query and run it to explore your results here.
          </p>
        </div>
      )}

      {state.status === "running" && (
        <div
          role="status"
          className="flex min-h-44 flex-col items-center justify-center gap-3 rounded-lg border bg-card p-6"
        >
          <LoaderCircle
            size={24}
            className="animate-spin text-primary"
            aria-hidden="true"
          />

          <p className="text-sm font-medium">Executing query</p>

          <p className="text-center text-xs text-muted-foreground">
            Preparing local datasets and processing your SQL statement.
          </p>
        </div>
      )}

      {state.status === "cancelled" && (
        <div role="status" className="space-y-2 rounded-lg border bg-card p-5">
          <p className="text-sm font-medium">Query cancelled</p>

          <p className="text-xs text-muted-foreground">
            The original datasets remain available.
          </p>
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
            Review your statement and run it again.
          </p>
        </div>
      )}

      {state.status === "success" && (
        <div className="min-w-0 space-y-3">
          {state.sql !== sql && (
            <p role="status" className="text-xs text-muted-foreground">
              These results belong to the previously executed query.
            </p>
          )}

          <SqlResults result={state.result} />
        </div>
      )}
    </section>
  );
}
