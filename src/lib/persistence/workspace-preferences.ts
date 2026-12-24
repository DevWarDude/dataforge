import { z } from "zod";

import {
  CHART_TYPES,
  CHART_AGGREGATIONS,
  MAX_DASHBOARD_CHARTS,
} from "../analytics/chart-query";

import {
  MAX_FILTER_LENGTH,
  MAX_VISUAL_AGGREGATES,
  MAX_VISUAL_FILTERS,
} from "../analytics/visual-query";

import {
  TRANSFORMATION_TYPES,
  MAX_FILL_LENGTH,
} from "../analytics/data-transformation";

export const workspaceViewSchema = z.enum([
  "data",
  "sql",
  "builder",
  "transformation",
  "dashboard",
]);

export const stringPreferenceSchema = z.string();
export const booleanPreferenceSchema = z.boolean();

const index = z.number().int().nonnegative();

export const visualQuerySchema = z.object({
  mode: z.enum(["records", "summary"]),

  columns: z.array(index).max(200),

  filters: z
    .array(
      z.object({
        columnIndex: index,

        operator: z.enum([
          "eq",
          "neq",
          "gt",
          "gte",
          "lt",
          "lte",
          "contains",
          "not_contains",
          "is_null",
          "is_not_null",
        ]),

        value: z.string().max(MAX_FILTER_LENGTH),
      }),
    )
    .max(MAX_VISUAL_FILTERS),

  aggregates: z
    .array(
      z.union([
        z.object({
          kind: z.literal("count_rows"),
        }),

        z.object({
          kind: z.enum(["count", "sum", "avg", "min", "max"]),
          columnIndex: index,
        }),
      ]),
    )
    .max(MAX_VISUAL_AGGREGATES),

  sort: z
    .object({
      outputIndex: index,
      direction: z.enum(["asc", "desc"]),
    })
    .optional(),

  limit: z.number().int().min(1).max(1000),
});

export const transformationRulesSchema = z.array(
  z.object({
    columnIndex: index,
    name: z.string(),
    targetType: z.enum(TRANSFORMATION_TYPES),
    trimWhitespace: z.boolean(),
    nullHandling: z.enum(["keep", "drop", "fill"]),
    fillValue: z.string().max(MAX_FILL_LENGTH),
    included: z.boolean(),
  }),
);

const chartConfigSchema = z.object({
  datasetId: z.string(),
  title: z.string().max(100),
  kind: z.enum(CHART_TYPES),
  dimension: z.number().int().min(-1),
  metric: z.number().int().min(-1),
  aggregation: z.enum(CHART_AGGREGATIONS),
  limit: z.number().int().min(1).max(500),
});

const chartPlanSchema = z.object({
  sql: z.string(),
  kind: z.enum(CHART_TYPES),
  limit: z.number().int().min(1).max(500),
  dimensionLabel: z.string(),
  metricLabel: z.string(),
});

const chartDataSchema = z.object({
  points: z
    .array(
      z.object({
        label: z.string(),
        x: z.number().nullable(),
        value: z.number().nullable(),
        rawX: z.string().nullable(),
        rawValue: z.string().nullable(),
      }),
    )
    .max(500),

  kpi: z.string().nullable(),
  limited: z.boolean(),
  omittedRows: index,
  missingValues: index,
});

export const dashboardSchema = z
  .array(
    z.object({
      id: z.string(),
      config: chartConfigSchema,
      plan: chartPlanSchema,
      data: chartDataSchema,
      sourceName: z.string(),
      durationMs: z.number().nonnegative(),
    }),
  )
  .max(MAX_DASHBOARD_CHARTS);
