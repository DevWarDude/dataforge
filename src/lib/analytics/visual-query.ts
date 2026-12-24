import {
  quoteSqlIdentifier,
  quoteSqlString,
  SQL_MAX_COLUMNS,
  SQL_MAX_LENGTH,
  SQL_MAX_ROWS,
  type SqlDatasetBinding,
} from "./sql-query";

export const MAX_VISUAL_FILTERS = 20;
export const MAX_VISUAL_AGGREGATES = 20;
export const MAX_FILTER_LENGTH = 1_000;

export type FilterOperator =
  | "eq"
  | "neq"
  | "gt"
  | "gte"
  | "lt"
  | "lte"
  | "contains"
  | "not_contains"
  | "is_null"
  | "is_not_null";

export type VisualFilter = {
  columnIndex: number;
  operator: FilterOperator;
  value: string;
};

export type AggregateFunction = "count" | "sum" | "avg" | "min" | "max";

export type VisualAggregate =
  | { kind: "count_rows" }
  | {
      kind: AggregateFunction;
      columnIndex: number;
    };

export type VisualQuery = {
  mode: "records" | "summary";
  columns: number[];
  filters: VisualFilter[];
  aggregates: VisualAggregate[];
  sort?: {
    outputIndex: number;
    direction: "asc" | "desc";
  };
  limit: number;
};

export type VisualQueryOutput = {
  name: string;
};

export type CompiledVisualQuery = {
  sql: string;
  outputs: VisualQueryOutput[];
};

export function createDefaultVisualQuery(
  binding: SqlDatasetBinding,
): VisualQuery {
  return {
    mode: "records",
    columns: binding.dataset.columns
      .slice(0, SQL_MAX_COLUMNS)
      .map((_, index) => index),
    filters: [],
    aggregates: [],
    limit: 100,
  };
}

export function compileVisualQuery(
  binding: SqlDatasetBinding,
  query: VisualQuery,
): CompiledVisualQuery {
  if (!/^data_[a-z0-9_]+$/.test(binding.tableName)) {
    throw new Error("Invalid dataset table name.");
  }

  if (query.mode !== "records" && query.mode !== "summary") {
    throw new Error("Invalid query mode.");
  }

  if (
    !Number.isInteger(query.limit) ||
    query.limit < 1 ||
    query.limit > SQL_MAX_ROWS
  ) {
    throw new Error(`Row limit must be between 1 and ${SQL_MAX_ROWS}.`);
  }

  if (query.filters.length > MAX_VISUAL_FILTERS) {
    throw new Error("Too many filters.");
  }

  if (query.aggregates.length > MAX_VISUAL_AGGREGATES) {
    throw new Error("Too many aggregations.");
  }

  function getColumn(index: number) {
    if (
      !Number.isInteger(index) ||
      index < 0 ||
      index >= binding.dataset.columns.length
    ) {
      throw new Error("Invalid column selection.");
    }

    return binding.dataset.columns[index];
  }

  function columnReference(index: number) {
    return `src.${quoteSqlIdentifier(getColumn(index).name)}`;
  }

  const selectedColumns = [...new Set(query.columns)];

  if (selectedColumns.length !== query.columns.length) {
    throw new Error("Duplicate column selection.");
  }

  const expressions: string[] = [];
  const outputs: VisualQueryOutput[] = [];
  const usedNames = new Set<string>();

  function addOutput(expression: string, preferredName: string) {
    let name = preferredName;
    let suffix = 2;

    while (usedNames.has(name.toLowerCase())) {
      name = `${preferredName}_${suffix++}`;
    }

    usedNames.add(name.toLowerCase());

    expressions.push(`${expression} AS ${quoteSqlIdentifier(name)}`);

    outputs.push({ name });
  }

  for (const index of selectedColumns) {
    addOutput(columnReference(index), getColumn(index).name);
  }

  if (query.mode === "records") {
    if (selectedColumns.length === 0) {
      throw new Error("Select at least one column.");
    }

    if (query.aggregates.length > 0) {
      throw new Error("Aggregations require summary mode.");
    }
  }

  if (query.mode === "summary") {
    if (query.aggregates.length === 0) {
      throw new Error("Add at least one aggregation.");
    }

    for (const aggregate of query.aggregates) {
      if (aggregate.kind === "count_rows") {
        addOutput("COUNT(*)", "count_rows");
        continue;
      }

      const column = getColumn(aggregate.columnIndex);

      const reference = columnReference(aggregate.columnIndex);

      let expression: string;

      switch (aggregate.kind) {
        case "count":
          expression = `COUNT(${reference})`;
          break;

        case "sum":
          expression = `SUM(${reference})`;
          break;

        case "avg":
          expression = `AVG(${reference})`;
          break;

        case "min":
          expression = `MIN(${reference})`;
          break;

        case "max":
          expression = `MAX(${reference})`;
          break;

        default:
          throw new Error("Invalid aggregation function.");
      }

      addOutput(expression, `${aggregate.kind}_${column.name}`);
    }
  }

  if (outputs.length > SQL_MAX_COLUMNS) {
    throw new Error(
      `Queries cannot return more than ${SQL_MAX_COLUMNS} columns.`,
    );
  }

  const conditions = query.filters.map((filter) => {
    const reference = columnReference(filter.columnIndex);

    if (filter.operator === "is_null") {
      return `${reference} IS NULL`;
    }

    if (filter.operator === "is_not_null") {
      return `${reference} IS NOT NULL`;
    }

    if (
      typeof filter.value !== "string" ||
      filter.value.length > MAX_FILTER_LENGTH
    ) {
      throw new Error("Invalid filter value.");
    }

    const value = quoteSqlString(filter.value);

    const typedValue = `cast_to_type(${value}, ${reference})`;

    switch (filter.operator) {
      case "eq":
        return `${reference} = ${typedValue}`;

      case "neq":
        return `${reference} <> ${typedValue}`;

      case "gt":
        return `${reference} > ${typedValue}`;

      case "gte":
        return `${reference} >= ${typedValue}`;

      case "lt":
        return `${reference} < ${typedValue}`;

      case "lte":
        return `${reference} <= ${typedValue}`;

      case "contains":
        return `contains(lower(CAST(${reference} AS VARCHAR)), lower(${value}))`;

      case "not_contains":
        return `NOT contains(lower(CAST(${reference} AS VARCHAR)), lower(${value}))`;

      default:
        throw new Error("Invalid filter operator.");
    }
  });

  const clauses = [
    `SELECT\n  ${expressions.join(",\n  ")}`,
    `FROM ${quoteSqlIdentifier(binding.tableName)} AS src`,
  ];

  if (conditions.length > 0) {
    clauses.push(`WHERE\n  ${conditions.join("\n  AND ")}`);
  }

  if (query.mode === "summary" && selectedColumns.length > 0) {
    clauses.push(`GROUP BY ${selectedColumns.map(columnReference).join(", ")}`);
  }

  if (query.sort) {
    const { outputIndex, direction } = query.sort;

    if (
      !Number.isInteger(outputIndex) ||
      outputIndex < 0 ||
      outputIndex >= outputs.length
    ) {
      throw new Error("Invalid sorting column.");
    }

    if (direction !== "asc" && direction !== "desc") {
      throw new Error("Invalid sorting direction.");
    }

    clauses.push(
      `ORDER BY ${outputIndex + 1} ${direction.toUpperCase()} NULLS LAST`,
    );
  }

  clauses.push(`LIMIT ${query.limit}`);

  const sql = `${clauses.join("\n")};`;

  if (sql.length > SQL_MAX_LENGTH) {
    throw new Error("The generated SQL exceeds the query size limit.");
  }

  return {
    sql,
    outputs,
  };
}
