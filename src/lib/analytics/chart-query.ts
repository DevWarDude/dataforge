import {
  compileVisualQuery,
  type VisualAggregate,
  type VisualQuery,
} from "./visual-query";

import type { SqlDatasetBinding } from "./sql-query";
import type { SqlExecutionResult } from "./sql-execution";

export const MAX_DASHBOARD_CHARTS = 12;

export const CHART_TYPES = [
  "bar",
  "line",
  "area",
  "pie",
  "donut",
  "scatter",
  "kpi",
] as const;

export const CHART_AGGREGATIONS = [
  "count_rows",
  "sum",
  "avg",
  "min",
  "max",
] as const;

export type ChartKind = (typeof CHART_TYPES)[number];

export type ChartAggregation = (typeof CHART_AGGREGATIONS)[number];

export type ChartConfig = {
  datasetId: string;
  title: string;
  kind: ChartKind;
  dimension: number;
  metric: number;
  aggregation: ChartAggregation;
  limit: number;
};

export type ChartQueryPlan = {
  sql: string;
  kind: ChartKind;
  limit: number;
  dimensionLabel: string;
  metricLabel: string;
};

export type ChartPoint = {
  label: string;
  x: number | null;
  value: number | null;
  rawX: string | null;
  rawValue: string | null;
};

export type ChartData = {
  points: ChartPoint[];
  kpi: string | null;
  limited: boolean;
  omittedRows: number;
  missingValues: number;
};

const AGGREGATION_LABELS: Record<ChartAggregation, string> = {
  count_rows: "Record count",
  sum: "Sum",
  avg: "Average",
  min: "Minimum",
  max: "Maximum",
};

export function isChartNumericType(type: string): boolean {
  return /^(U?(TINYINT|SMALLINT|INTEGER|BIGINT|HUGEINT)|FLOAT|DOUBLE|REAL|DECIMAL)\b/i.test(
    type,
  );
}

export function maxChartPoints(kind: ChartKind): number {
  switch (kind) {
    case "pie":
    case "donut":
      return 12;

    case "scatter":
      return 500;

    case "kpi":
      return 1;

    default:
      return 100;
  }
}

export function createDefaultChartConfig(
  binding: SqlDatasetBinding,
): ChartConfig {
  const columns = binding.dataset.columns;

  const categorical = columns.findIndex(
    (column) => !isChartNumericType(column.type),
  );

  const dimension = categorical >= 0 ? categorical : 0;

  return {
    datasetId: binding.dataset.id,
    title: `Records by ${columns[dimension]?.name ?? "column"}`.slice(0, 100),
    kind: "bar",
    dimension,
    metric: columns.findIndex((column) => isChartNumericType(column.type)),
    aggregation: "count_rows",
    limit: 50,
  };
}

export function compileChartQuery(
  binding: SqlDatasetBinding,
  config: ChartConfig,
): ChartQueryPlan {
  if (config.datasetId !== binding.dataset.id) {
    throw new Error("Invalid chart dataset.");
  }

  if (!CHART_TYPES.includes(config.kind)) {
    throw new Error("Unsupported chart type.");
  }

  if (
    typeof config.title !== "string" ||
    !config.title.trim() ||
    config.title.length > 100
  ) {
    throw new Error("Enter a chart title of up to 100 characters.");
  }

  const limit = config.kind === "kpi" ? 1 : config.limit;

  if (
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > maxChartPoints(config.kind)
  ) {
    throw new Error("Invalid chart point limit.");
  }

  function getColumn(index: number) {
    if (
      !Number.isInteger(index) ||
      index < 0 ||
      index >= binding.dataset.columns.length
    ) {
      throw new Error("Select a valid chart column.");
    }

    return binding.dataset.columns[index];
  }

  function getNumericColumn(index: number) {
    const column = getColumn(index);

    if (!isChartNumericType(column.type)) {
      throw new Error(`${column.name} must be a numeric column.`);
    }

    return column;
  }

  if (config.kind === "scatter") {
    const x = getNumericColumn(config.dimension);
    const y = getNumericColumn(config.metric);

    if (config.dimension === config.metric) {
      throw new Error("Select different columns for the scatter plot axes.");
    }

    const query: VisualQuery = {
      mode: "records",
      columns: [config.dimension, config.metric],
      filters: [
        {
          columnIndex: config.dimension,
          operator: "is_not_null",
          value: "",
        },
        {
          columnIndex: config.metric,
          operator: "is_not_null",
          value: "",
        },
      ],
      aggregates: [],
      sort: {
        outputIndex: 0,
        direction: "asc",
      },
      limit: limit + 1,
    };

    return {
      sql: compileVisualQuery(binding, query).sql,
      kind: config.kind,
      limit,
      dimensionLabel: x.name,
      metricLabel: y.name,
    };
  }

  if (!CHART_AGGREGATIONS.includes(config.aggregation)) {
    throw new Error("Invalid chart aggregation.");
  }

  let aggregate: VisualAggregate;
  let metricLabel: string;

  if (config.aggregation === "count_rows") {
    aggregate = { kind: "count_rows" };
    metricLabel = AGGREGATION_LABELS.count_rows;
  } else {
    const metric = getNumericColumn(config.metric);

    aggregate = {
      kind: config.aggregation,
      columnIndex: config.metric,
    };

    metricLabel = `${AGGREGATION_LABELS[config.aggregation]} of ${metric.name}`;
  }

  if (config.kind === "kpi") {
    const query: VisualQuery = {
      mode: "summary",
      columns: [],
      filters: [],
      aggregates: [aggregate],
      limit: 1,
    };

    return {
      sql: compileVisualQuery(binding, query).sql,
      kind: config.kind,
      limit,
      dimensionLabel: "",
      metricLabel,
    };
  }

  const dimension = getColumn(config.dimension);

  const ordered = config.kind === "line" || config.kind === "area";

  const query: VisualQuery = {
    mode: "summary",
    columns: [config.dimension],
    filters: [],
    aggregates: [aggregate],
    sort: ordered
      ? {
          outputIndex: 0,
          direction: "asc",
        }
      : {
          outputIndex: 1,
          direction: "desc",
        },
    limit: limit + 1,
  };

  return {
    sql: compileVisualQuery(binding, query).sql,
    kind: config.kind,
    limit,
    dimensionLabel: dimension.name,
    metricLabel,
  };
}

function parseNumericValue(raw: string | null): number | null {
  if (
    raw === null ||
    !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(raw)
  ) {
    return null;
  }

  const value = Number(raw);

  return Number.isFinite(value) ? value : null;
}

export function prepareChartData(
  plan: ChartQueryPlan,
  result: Pick<SqlExecutionResult, "rows" | "truncated">,
): ChartData {
  if (plan.kind === "kpi") {
    return {
      points: [],
      kpi: result.rows[0]?.[0] ?? null,
      limited: false,
      omittedRows: 0,
      missingValues: 0,
    };
  }

  const points: ChartPoint[] = [];

  let omittedRows = 0;
  let missingValues = 0;

  const proportional = plan.kind === "pie" || plan.kind === "donut";

  for (const row of result.rows.slice(0, plan.limit)) {
    const rawX = row[0] ?? null;
    const rawValue = row[1] ?? null;

    const value = parseNumericValue(rawValue);

    const x = plan.kind === "scatter" ? parseNumericValue(rawX) : null;

    if (plan.kind === "scatter") {
      if (x === null || value === null) {
        omittedRows++;
        continue;
      }
    }

    if (proportional) {
      if (value === null) {
        omittedRows++;
        continue;
      }

      if (value < 0) {
        throw new Error(
          "Pie and donut charts require non-negative values. Choose a bar chart instead.",
        );
      }
    }

    if (value === null) {
      missingValues++;
    }

    points.push({
      label: rawX === null ? "(NULL)" : rawX === "" ? "(empty)" : rawX,
      x,
      value,
      rawX,
      rawValue,
    });
  }

  if (
    proportional &&
    points.length > 0 &&
    points.every((point) => point.value === 0)
  ) {
    throw new Error(
      "Pie and donut charts require at least one positive value.",
    );
  }

  return {
    points,
    kpi: null,
    limited: result.truncated || result.rows.length > plan.limit,
    omittedRows,
    missingValues,
  };
}
