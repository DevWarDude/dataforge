"use client";

import {
  transformationRulesSchema,
  stringPreferenceSchema,
  booleanPreferenceSchema,
} from "@/lib/persistence/workspace-preferences";

import { useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  CheckCircle2,
  Database,
  LoaderCircle,
  RotateCcw,
  Sparkles,
  TriangleAlert,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

import {
  useWorkspace,
  useSavedState,
} from "@/components/providers/workspace-provider";
import { selectActiveDataset } from "@/stores/workspace-store";

import type { Dataset } from "@/lib/analytics/dataset-import";

import {
  compileTransformation,
  createDefaultTransformation,
  isTextTransformation,
  normalizeDerivedDatasetName,
  suggestDerivedDatasetName,
  MAX_COLUMN_NAME_LENGTH,
  MAX_FILL_LENGTH,
  MAX_TRANSFORMATION_COLUMNS,
  TRANSFORMATION_TYPES,
  type ColumnTransformation,
  type NullHandling,
  type TransformationPlan,
  type TransformationType,
} from "@/lib/analytics/data-transformation";

import { createDerivedDataset } from "@/lib/analytics/transformation-execution";

const SELECT_CLASS =
  "h-9 w-full min-w-0 rounded-md border border-input bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50";

const TYPE_LABELS: Record<TransformationType, string> = {
  keep: "Keep original type",
  VARCHAR: "Text",
  BIGINT: "Integer",
  DOUBLE: "Decimal number",
  "DECIMAL(18,2)": "Fixed decimal (18,2)",
  BOOLEAN: "Boolean",
  DATE: "Date",
  TIMESTAMP: "Timestamp",
};

type ColumnRule = ColumnTransformation & {
  included: boolean;
};

type TransformationState =
  | { status: "idle" }
  | { status: "running" }
  | { status: "error"; message: string }
  | { status: "success"; dataset: Dataset };

function getInitialRules(dataset: Dataset): ColumnRule[] {
  return createDefaultTransformation(dataset).columns.map((column) => ({
    ...column,
    included: true,
  }));
}

export function TransformationWorkspace({
  onOpenData,
}: {
  onOpenData: () => void;
}) {
  const datasets = useWorkspace((state) => state.datasets);
  const activeDataset = useWorkspace(selectActiveDataset);

  const [sourceId, setSourceId] = useSavedState<string>(
    "transformationSourceId",
    () => activeDataset?.id ?? "",
    stringPreferenceSchema,
  );

  const [busy, setBusy] = useState(false);

  const source =
    datasets.find((dataset) => dataset.id === sourceId) ?? datasets[0];

  return (
    <section className="mx-auto flex w-full min-w-0 flex-col gap-5 p-4 sm:p-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-3">
          <div className="grid size-11 shrink-0 place-items-center rounded-lg border bg-card">
            <Sparkles size={20} className="text-primary" aria-hidden="true" />
          </div>

          <div>
            <h1 className="text-xl font-semibold tracking-tight">
              Data transformation
            </h1>

            <p className="mt-1 text-xs text-muted-foreground">
              Clean, reshape and prepare your datasets.
            </p>
          </div>
        </div>

        <Badge variant="outline">Non-destructive</Badge>
      </header>

      {!source ? (
        <div className="flex min-h-64 flex-col items-center justify-center gap-3 rounded-lg border border-dashed bg-card p-6 text-center">
          <Database
            size={28}
            className="text-muted-foreground"
            aria-hidden="true"
          />

          <h2 className="text-sm font-semibold">No datasets available</h2>

          <p className="max-w-sm text-xs leading-relaxed text-muted-foreground">
            Import a dataset before configuring transformations.
          </p>

          <Button variant="outline" size="sm" onClick={onOpenData}>
            Open Data Explorer
            <ArrowRight size={14} />
          </Button>
        </div>
      ) : (
        <>
          <section className="flex flex-wrap items-end justify-between gap-4 rounded-lg border bg-card p-4">
            <label className="w-full max-w-sm space-y-2">
              <span className="block text-xs font-medium">Source dataset</span>

              <select
                className={SELECT_CLASS}
                value={source.id}
                disabled={busy}
                onChange={(event) => setSourceId(event.target.value)}
              >
                {datasets.map((dataset) => (
                  <option key={dataset.id} value={dataset.id}>
                    {dataset.name}
                  </option>
                ))}
              </select>
            </label>

            <div className="flex flex-wrap gap-4 font-mono text-xs text-muted-foreground">
              <span>{source.rowCount.toLocaleString()} rows</span>
              <span>{source.columnCount} columns</span>
            </div>
          </section>

          <TransformationPanel
            key={source.id}
            source={source}
            onBusyChange={setBusy}
            onOpenData={onOpenData}
          />
        </>
      )}
    </section>
  );
}

function TransformationPanel({
  source,
  onBusyChange,
  onOpenData,
}: {
  source: Dataset;
  onBusyChange: (busy: boolean) => void;
  onOpenData: () => void;
}) {
  const addDataset = useWorkspace((state) => state.addDataset);
  const selectDataset = useWorkspace((state) => state.selectDataset);

  const rulesSchema = useMemo(
    () =>
      transformationRulesSchema.refine(
        (items) =>
          items.length === source.columns.length &&
          items.every((item, index) => item.columnIndex === index),
      ),
    [source.columns.length],
  );

  const [rules, setRules] = useSavedState<ColumnRule[]>(
    `transformRules:${source.id}`,
    () => getInitialRules(source),
    rulesSchema,
  );

  const [activeIndex, setActiveIndex] = useState(0);
  const [deduplicate, setDeduplicate] = useSavedState<boolean>(
    `transformDeduplicate:${source.id}`,
    false,
    booleanPreferenceSchema,
  );

  const [name, setName] = useSavedState<string>(
    `transformName:${source.id}`,
    () => suggestDerivedDatasetName(source),
    stringPreferenceSchema,
  );

  const [state, setState] = useState<TransformationState>({
    status: "idle",
  });

  const runningRef = useRef(false);

  const running = state.status === "running";
  const activeRule = rules[activeIndex];
  const activeColumn = source.columns[activeIndex];

  const selectedCount = rules.filter((rule) => rule.included).length;

  const changedCount = rules.filter((rule) => {
    const original = source.columns[rule.columnIndex];

    return (
      !rule.included ||
      rule.name !== original.name ||
      rule.targetType !== "keep" ||
      rule.trimWhitespace ||
      rule.nullHandling !== "keep"
    );
  }).length;

  const plan = useMemo<TransformationPlan>(
    () => ({
      columns: rules.filter((rule) => rule.included),
      deduplicate,
    }),
    [rules, deduplicate],
  );

  const validationError = useMemo(() => {
    try {
      normalizeDerivedDatasetName(name);
      compileTransformation(source, plan);

      return null;
    } catch (error) {
      return error instanceof Error
        ? error.message
        : "Invalid transformation configuration.";
    }
  }, [source, plan, name]);

  function updateRule(index: number, patch: Partial<ColumnRule>) {
    setRules((previous) =>
      previous.map((rule, position) =>
        position === index ? { ...rule, ...patch } : rule,
      ),
    );
  }

  function reset() {
    setRules(getInitialRules(source));
    setActiveIndex(0);
    setDeduplicate(false);
    setName(suggestDerivedDatasetName(source));
    setState({ status: "idle" });
  }

  async function applyTransformation() {
    if (runningRef.current || validationError) return;

    runningRef.current = true;
    onBusyChange(true);
    setState({ status: "running" });

    try {
      const derived = await createDerivedDataset(source, plan, name);

      addDataset(derived);

      setState({
        status: "success",
        dataset: derived,
      });
    } catch (error) {
      setState({
        status: "error",
        message:
          error instanceof Error
            ? error.message.slice(0, 3000)
            : "Unable to create the transformed dataset.",
      });
    } finally {
      runningRef.current = false;
      onBusyChange(false);
    }
  }

  return (
    <div className="min-w-0 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline">{selectedCount} columns retained</Badge>

          <Badge variant="outline">{changedCount} column changes</Badge>

          {deduplicate && (
            <Badge variant="outline">Deduplication enabled</Badge>
          )}
        </div>

        <Button variant="outline" size="sm" disabled={running} onClick={reset}>
          <RotateCcw size={14} />
          Reset
        </Button>
      </div>

      <fieldset disabled={running} className="min-w-0 space-y-4">
        <legend className="sr-only">Transformation configuration</legend>

        <div className="grid min-w-0 items-start gap-4 xl:grid-cols-[minmax(240px,0.8fr)_minmax(0,1.2fr)]">
          <section className="min-w-0 rounded-lg border bg-card">
            <header className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3">
              <div>
                <h2 className="text-sm font-semibold">1. Select columns</h2>

                <p className="mt-1 text-[11px] text-muted-foreground">
                  Choose columns to retain and configure.
                </p>
              </div>

              <Badge variant="outline">
                {selectedCount}/{rules.length}
              </Badge>
            </header>

            <div className="flex flex-wrap items-center justify-between gap-2 border-b px-3 py-2">
              <span className="text-[11px] text-muted-foreground">
                Maximum {MAX_TRANSFORMATION_COLUMNS} retained
              </span>

              <div className="flex items-center gap-1">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() =>
                    setRules((previous) =>
                      previous.map((rule) => ({
                        ...rule,
                        included: true,
                      })),
                    )
                  }
                >
                  All
                </Button>

                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() =>
                    setRules((previous) =>
                      previous.map((rule) => ({
                        ...rule,
                        included: false,
                      })),
                    )
                  }
                >
                  Clear
                </Button>
              </div>
            </div>

            <div className="max-h-96 space-y-1 overflow-y-auto p-2">
              {rules.map((rule, index) => {
                const original = source.columns[index];

                return (
                  <div
                    key={rule.columnIndex}
                    className={cn(
                      "flex min-w-0 items-center gap-3 rounded-md border border-transparent px-3 py-2",
                      activeIndex === index
                        ? "border-primary/30 bg-primary/5"
                        : "hover:bg-muted/50",
                    )}
                  >
                    <input
                      type="checkbox"
                      className="size-4 shrink-0 accent-primary"
                      aria-label={`Retain ${original.name}`}
                      checked={rule.included}
                      onChange={(event) =>
                        updateRule(index, {
                          included: event.target.checked,
                        })
                      }
                    />

                    <button
                      type="button"
                      aria-pressed={activeIndex === index}
                      onClick={() => setActiveIndex(index)}
                      className="min-w-0 flex-1 rounded text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <span
                        title={rule.name}
                        className={cn(
                          "block truncate text-xs font-medium",
                          !rule.included &&
                            "text-muted-foreground line-through",
                        )}
                      >
                        {rule.name || original.name}
                      </span>

                      <span className="mt-1 block truncate font-mono text-[10px] text-muted-foreground">
                        {rule.targetType === "keep"
                          ? original.type
                          : rule.targetType}
                      </span>
                    </button>

                    <ArrowRight
                      size={13}
                      aria-hidden="true"
                      className="shrink-0 text-muted-foreground"
                    />
                  </div>
                );
              })}
            </div>
          </section>

          <section className="min-w-0 rounded-lg border bg-card">
            <header className="border-b px-4 py-3">
              <h2 className="text-sm font-semibold">2. Configure column</h2>

              <p className="mt-1 text-[11px] text-muted-foreground">
                Rename, convert and clean individual values.
              </p>
            </header>

            {activeRule && activeColumn && (
              <div className="space-y-5 p-4">
                <div className="rounded-md border bg-muted/30 p-3">
                  <p className="text-[11px] text-muted-foreground">
                    Original column
                  </p>

                  <p className="mt-1 break-words text-sm font-medium">
                    {activeColumn.name}
                  </p>

                  <p className="mt-1 font-mono text-[11px] text-muted-foreground">
                    {activeColumn.type}
                  </p>
                </div>

                {!activeRule.included && (
                  <p className="rounded-md border border-dashed p-3 text-xs text-muted-foreground">
                    This column is excluded from the output. Select its checkbox
                    to retain it.
                  </p>
                )}

                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="min-w-0 space-y-2">
                    <span className="text-xs font-medium">Column name</span>

                    <Input
                      value={activeRule.name}
                      disabled={!activeRule.included}
                      maxLength={MAX_COLUMN_NAME_LENGTH}
                      onChange={(event) =>
                        updateRule(activeIndex, {
                          name: event.target.value,
                        })
                      }
                    />
                  </label>

                  <label className="min-w-0 space-y-2">
                    <span className="text-xs font-medium">Data type</span>

                    <select
                      className={SELECT_CLASS}
                      value={activeRule.targetType}
                      disabled={!activeRule.included}
                      onChange={(event) => {
                        const targetType = event.target
                          .value as TransformationType;

                        updateRule(activeIndex, {
                          targetType,
                          trimWhitespace:
                            isTextTransformation(
                              activeColumn.type,
                              targetType,
                            ) && activeRule.trimWhitespace,
                        });
                      }}
                    >
                      {TRANSFORMATION_TYPES.map((type) => (
                        <option key={type} value={type}>
                          {TYPE_LABELS[type]}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <label className="flex items-start gap-3 rounded-md border bg-background p-3">
                  <input
                    type="checkbox"
                    className="mt-0.5 size-4 shrink-0 accent-primary"
                    checked={activeRule.trimWhitespace}
                    disabled={
                      !activeRule.included ||
                      !isTextTransformation(
                        activeColumn.type,
                        activeRule.targetType,
                      )
                    }
                    onChange={(event) =>
                      updateRule(activeIndex, {
                        trimWhitespace: event.target.checked,
                      })
                    }
                  />

                  <span className="space-y-1">
                    <span className="block text-xs font-medium">
                      Trim surrounding whitespace
                    </span>

                    <span className="block text-[11px] leading-relaxed text-muted-foreground">
                      Remove surrounding spaces from text values.
                    </span>
                  </span>
                </label>

                <label className="block space-y-2">
                  <span className="text-xs font-medium">Missing values</span>

                  <select
                    className={SELECT_CLASS}
                    value={activeRule.nullHandling}
                    disabled={!activeRule.included}
                    onChange={(event) =>
                      updateRule(activeIndex, {
                        nullHandling: event.target.value as NullHandling,
                      })
                    }
                  >
                    <option value="keep">Keep NULL values</option>

                    <option value="drop">Remove rows containing NULL</option>

                    <option value="fill">Replace NULL with a value</option>
                  </select>
                </label>

                {activeRule.nullHandling === "fill" && (
                  <label className="block space-y-2">
                    <span className="text-xs font-medium">
                      Replacement value
                    </span>

                    <Input
                      value={activeRule.fillValue}
                      disabled={!activeRule.included}
                      maxLength={MAX_FILL_LENGTH}
                      placeholder="Enter replacement value"
                      onChange={(event) =>
                        updateRule(activeIndex, {
                          fillValue: event.target.value,
                        })
                      }
                    />

                    <span className="block text-[11px] text-muted-foreground">
                      Must be compatible with the output column type.
                    </span>
                  </label>
                )}
              </div>
            )}
          </section>
        </div>

        <section className="rounded-lg border bg-card">
          <header className="border-b px-4 py-3">
            <h2 className="text-sm font-semibold">
              3. Dataset cleaning and output
            </h2>
          </header>

          <div className="grid gap-5 p-4 lg:grid-cols-2">
            <label className="flex items-start gap-3 rounded-md border bg-background p-4">
              <input
                type="checkbox"
                className="mt-0.5 size-4 shrink-0 accent-primary"
                checked={deduplicate}
                onChange={(event) => setDeduplicate(event.target.checked)}
              />

              <span className="space-y-1">
                <span className="block text-xs font-medium">
                  Remove duplicate rows
                </span>

                <span className="block text-xs leading-relaxed text-muted-foreground">
                  Remove identical records after applying all selected column
                  transformations.
                </span>
              </span>
            </label>

            <label className="min-w-0 space-y-2">
              <span className="text-xs font-medium">New dataset name</span>

              <Input
                value={name}
                maxLength={108}
                onChange={(event) => setName(event.target.value)}
              />

              <span className="block text-[11px] leading-relaxed text-muted-foreground">
                Saved locally as a separate Parquet dataset. Your source dataset
                remains unchanged.
              </span>
            </label>
          </div>
        </section>
      </fieldset>

      <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border bg-card p-4">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium">
            {validationError
              ? "Configuration requires attention"
              : "Ready to create dataset"}
          </p>

          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            {validationError ??
              "All transformations will be applied to a new dataset."}
          </p>
        </div>

        <Button
          disabled={running || Boolean(validationError)}
          onClick={() => void applyTransformation()}
        >
          {running ? (
            <LoaderCircle size={16} className="animate-spin" />
          ) : (
            <Sparkles size={16} />
          )}

          {running ? "Creating dataset..." : "Create dataset"}
        </Button>
      </div>

      {state.status === "running" && (
        <div
          role="status"
          className="rounded-lg border bg-card p-5 text-sm text-muted-foreground"
        >
          Applying transformations locally. The original dataset will remain
          unchanged.
        </div>
      )}

      {state.status === "error" && (
        <section
          role="alert"
          className="space-y-3 rounded-lg border border-destructive/30 bg-card p-5"
        >
          <h2 className="flex items-center gap-2 text-sm font-semibold text-destructive">
            <TriangleAlert size={17} />
            Transformation failed
          </h2>

          <pre className="max-h-56 overflow-auto whitespace-pre-wrap break-words rounded-md bg-muted/50 p-3 font-mono text-xs">
            {state.message}
          </pre>

          <p className="text-xs text-muted-foreground">
            Review the selected types and replacement values. Your source
            dataset has not been modified.
          </p>
        </section>
      )}

      {state.status === "success" && (
        <section
          role="status"
          className="space-y-4 rounded-lg border bg-card p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <CheckCircle2
                size={23}
                className="shrink-0 text-success"
                aria-hidden="true"
              />

              <div className="min-w-0">
                <h2 className="text-sm font-semibold">
                  Derived dataset created
                </h2>

                <p className="mt-1 truncate text-xs text-muted-foreground">
                  {state.dataset.name}
                </p>
              </div>
            </div>

            <Badge variant="success">Success</Badge>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-md border bg-background p-3">
              <p className="text-[11px] text-muted-foreground">Output rows</p>

              <p className="mt-2 font-mono text-lg font-medium">
                {state.dataset.rowCount.toLocaleString()}
              </p>
            </div>

            <div className="rounded-md border bg-background p-3">
              <p className="text-[11px] text-muted-foreground">Rows removed</p>

              <p className="mt-2 font-mono text-lg font-medium">
                {(source.rowCount - state.dataset.rowCount).toLocaleString()}
              </p>
            </div>

            <div className="rounded-md border bg-background p-3">
              <p className="text-[11px] text-muted-foreground">
                Output columns
              </p>

              <p className="mt-2 font-mono text-lg font-medium">
                {state.dataset.columnCount}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-muted-foreground">
              Original dataset preserved. Both datasets are available in your
              workspace.
            </p>

            <Button
              size="sm"
              onClick={() => {
                selectDataset(state.dataset.id);
                onOpenData();
              }}
            >
              Explore new dataset
              <ArrowRight size={14} />
            </Button>
          </div>
        </section>
      )}
    </div>
  );
}
