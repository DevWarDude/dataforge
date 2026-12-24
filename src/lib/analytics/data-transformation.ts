import type { Dataset } from "./dataset-import";

import {
  quoteSqlIdentifier,
  quoteSqlString,
  SQL_MAX_COLUMNS,
} from "./sql-query";

export const MAX_TRANSFORMATION_COLUMNS = SQL_MAX_COLUMNS;
export const MAX_FILL_LENGTH = 1_000;
export const MAX_COLUMN_NAME_LENGTH = 128;

export const TRANSFORMATION_TYPES = [
  "keep",
  "VARCHAR",
  "BIGINT",
  "DOUBLE",
  "DECIMAL(18,2)",
  "BOOLEAN",
  "DATE",
  "TIMESTAMP",
] as const;

export type TransformationType = (typeof TRANSFORMATION_TYPES)[number];

export type NullHandling = "keep" | "drop" | "fill";

export type ColumnTransformation = {
  columnIndex: number;
  name: string;
  targetType: TransformationType;
  trimWhitespace: boolean;
  nullHandling: NullHandling;
  fillValue: string;
};

export type TransformationPlan = {
  columns: ColumnTransformation[];
  deduplicate: boolean;
};

export function createDefaultTransformation(
  dataset: Dataset,
): TransformationPlan {
  return {
    columns: dataset.columns.map((column, index) => ({
      columnIndex: index,
      name: column.name,
      targetType: "keep",
      trimWhitespace: false,
      nullHandling: "keep",
      fillValue: "",
    })),
    deduplicate: false,
  };
}

export function isTextTransformation(
  sourceType: string,
  targetType: TransformationType,
): boolean {
  return (
    targetType === "VARCHAR" ||
    (targetType === "keep" && sourceType.toUpperCase() === "VARCHAR")
  );
}

export function suggestDerivedDatasetName(source: Dataset): string {
  const base = source.name
    .replace(/\.[^.]+$/, "")
    .replace(/[/\\\u0000-\u001f\u007f]/g, "_")
    .trim()
    .slice(0, 80);

  return `${base || "dataset"}_cleaned.parquet`;
}

export function normalizeDerivedDatasetName(input: string): string {
  if (typeof input !== "string") {
    throw new Error("Invalid dataset name.");
  }

  const base = input
    .trim()
    .replace(/\.parquet$/i, "")
    .trim();

  if (!base || base.length > 100 || /[/\\\u0000-\u001f\u007f]/.test(base)) {
    throw new Error("Enter a valid dataset name of up to 100 characters.");
  }

  return `${base}.parquet`;
}

export function compileTransformation(
  dataset: Dataset,
  plan: TransformationPlan,
): string {
  if (!/^dataset_[a-f0-9]{32}$/.test(dataset.tableName)) {
    throw new Error("Invalid source dataset table.");
  }

  if (plan.columns.length === 0) {
    throw new Error("Keep at least one column.");
  }

  if (plan.columns.length > MAX_TRANSFORMATION_COLUMNS) {
    throw new Error(`Keep no more than ${MAX_TRANSFORMATION_COLUMNS} columns.`);
  }

  if (typeof plan.deduplicate !== "boolean") {
    throw new Error("Invalid duplicate removal setting.");
  }

  const usedIndexes = new Set<number>();
  const usedNames = new Set<string>();

  const projections: string[] = [];
  const conditions: string[] = [];

  for (const rule of plan.columns) {
    if (
      !Number.isInteger(rule.columnIndex) ||
      rule.columnIndex < 0 ||
      rule.columnIndex >= dataset.columns.length
    ) {
      throw new Error("Invalid source column.");
    }

    if (usedIndexes.has(rule.columnIndex)) {
      throw new Error("Duplicate source column selection.");
    }

    usedIndexes.add(rule.columnIndex);

    const sourceColumn = dataset.columns[rule.columnIndex];

    if (typeof rule.name !== "string") {
      throw new Error("Invalid column name.");
    }

    const name =
      rule.name === sourceColumn.name ? sourceColumn.name : rule.name.trim();

    if (
      !name.trim() ||
      name.includes("\0") ||
      (name !== sourceColumn.name && name.length > MAX_COLUMN_NAME_LENGTH)
    ) {
      throw new Error("Invalid column name.");
    }

    const normalizedName = name.toLowerCase();

    if (usedNames.has(normalizedName)) {
      throw new Error(`Duplicate output column name: ${name}.`);
    }

    usedNames.add(normalizedName);

    if (!TRANSFORMATION_TYPES.includes(rule.targetType)) {
      throw new Error("Unsupported column type.");
    }

    let expression = `src.${quoteSqlIdentifier(sourceColumn.name)}`;

    if (rule.targetType !== "keep") {
      expression = `CAST(${expression} AS ${rule.targetType})`;
    }

    if (typeof rule.trimWhitespace !== "boolean") {
      throw new Error("Invalid whitespace setting.");
    }

    if (rule.trimWhitespace) {
      if (!isTextTransformation(sourceColumn.type, rule.targetType)) {
        throw new Error(`Whitespace removal requires a text column: ${name}.`);
      }

      expression = `trim(${expression})`;
    }

    switch (rule.nullHandling) {
      case "keep":
        break;

      case "fill": {
        if (
          typeof rule.fillValue !== "string" ||
          rule.fillValue.length > MAX_FILL_LENGTH
        ) {
          throw new Error("Invalid replacement value.");
        }

        const value = quoteSqlString(rule.fillValue);

        expression = `COALESCE(${expression}, cast_to_type(${value}, ${expression}))`;

        break;
      }

      case "drop":
        conditions.push(`cleaned.${quoteSqlIdentifier(name)} IS NOT NULL`);
        break;

      default:
        throw new Error("Invalid NULL handling option.");
    }

    projections.push(`${expression} AS ${quoteSqlIdentifier(name)}`);
  }

  const distinct = plan.deduplicate ? "DISTINCT " : "";

  const clauses = [
    `SELECT ${distinct}cleaned.*`,
    "FROM (",
    `  SELECT\n    ${projections.join(",\n    ")}`,
    `  FROM ${quoteSqlIdentifier(dataset.tableName)} AS src`,
    ") AS cleaned",
  ];

  if (conditions.length > 0) {
    clauses.push(`WHERE ${conditions.join("\n  AND ")}`);
  }

  const sql = clauses.join("\n");

  if (sql.length > 200_000) {
    throw new Error("The transformation configuration is too large.");
  }

  return sql;
}
