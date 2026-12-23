import { getAnalyticsDatabase } from "./engine";
import type { Dataset } from "./dataset-import";

export const DEFAULT_PAGE_SIZE = 100;
export const MAX_PAGE_SIZE = 500;
export const MAX_SEARCH_LENGTH = 200;

export type DatasetCell = string | null;

export type DatasetSort = {
  columnIndex: number;
  direction: "asc" | "desc";
};

export type DatasetPageOptions = {
  offset?: number;
  limit?: number;
  sort?: DatasetSort;
  search?: string;
};

export type DatasetPage = {
  rows: DatasetCell[][];
  offset: number;
  limit: number;
  totalRows: number;
  hasMore: boolean;
};

type DatasetSource = Pick<Dataset, "tableName" | "columns">;

function quoteIdentifier(value: string): string {
  if (!value || value.includes("\0")) {
    throw new Error("Invalid SQL identifier.");
  }

  return `"${value.replace(/"/g, '""')}"`;
}

export function buildDatasetPageQuery(
  dataset: DatasetSource,
  options: DatasetPageOptions = {},
) {
  const {
    offset = 0,
    limit = DEFAULT_PAGE_SIZE,
    sort,
    search: rawSearch,
  } = options;

  if (!Number.isSafeInteger(offset) || offset < 0) {
    throw new Error("Invalid dataset offset.");
  }

  if (!Number.isSafeInteger(limit) || limit < 1 || limit > MAX_PAGE_SIZE) {
    throw new Error("Invalid dataset page size.");
  }

  if (!/^dataset_[0-9a-f]{32}$/.test(dataset.tableName)) {
    throw new Error("Invalid dataset table name.");
  }

  if (dataset.columns.length === 0) {
    throw new Error("Dataset has no columns.");
  }

  if (
    rawSearch !== undefined &&
    (typeof rawSearch !== "string" ||
      rawSearch.length > MAX_SEARCH_LENGTH ||
      rawSearch.includes("\0"))
  ) {
    throw new Error("Invalid dataset search.");
  }

  const search = rawSearch?.trim() ?? "";

  const source = `${quoteIdentifier(dataset.tableName)} AS data_source`;

  const parameters = search ? dataset.columns.map(() => search) : [];

  const where = search
    ? `WHERE (${dataset.columns
        .map(
          (column) =>
            `contains(
              lower(CAST(data_source.${quoteIdentifier(column.name)} AS VARCHAR)),
              lower(CAST(? AS VARCHAR))
            )`,
        )
        .join(" OR ")})`
    : "";

  let orderBy = "";

  if (sort !== undefined) {
    if (
      !sort ||
      !Number.isSafeInteger(sort.columnIndex) ||
      sort.columnIndex < 0 ||
      sort.columnIndex >= dataset.columns.length
    ) {
      throw new Error("Invalid sort column.");
    }

    if (sort.direction !== "asc" && sort.direction !== "desc") {
      throw new Error("Invalid sort direction.");
    }

    const column = dataset.columns[sort.columnIndex];
    const direction = sort.direction === "asc" ? "ASC" : "DESC";

    orderBy = `ORDER BY data_source.${quoteIdentifier(column.name)} ${direction} NULLS LAST, row_number() OVER () ASC`;
  }

  const projection = dataset.columns
    .map(
      (column, index) =>
        `CAST(data_source.${quoteIdentifier(column.name)} AS VARCHAR) AS "column_${index}"`,
    )
    .join(",\n");

  const sql = `
    SELECT
      ${projection}
    FROM ${source}
    ${where}
    ${orderBy}
    LIMIT ${limit}
    OFFSET ${offset}
  `;

  const countSql = search
    ? `
      SELECT COUNT(*) AS row_count
      FROM ${source}
      ${where}
    `
    : null;

  return {
    sql,
    countSql,
    parameters,
    offset,
    limit,
  };
}

export async function getDatasetPage(
  dataset: Dataset,
  options: DatasetPageOptions = {},
): Promise<DatasetPage> {
  const { sql, countSql, parameters, offset, limit } = buildDatasetPageQuery(
    dataset,
    options,
  );

  const database = await getAnalyticsDatabase();
  const connection = await database.connect();

  async function execute(query: string) {
    if (parameters.length === 0) {
      return connection.query(query);
    }

    const statement = await connection.prepare(query);

    try {
      return await statement.query(...parameters);
    } finally {
      await statement.close();
    }
  }

  try {
    let totalRows = dataset.rowCount;

    if (countSql) {
      const countResult = await execute(countSql);

      const rawCount = countResult.getChild("row_count")?.get(0);

      if (rawCount == null) {
        throw new Error("Unable to count matching records.");
      }

      totalRows = Number(rawCount);

      if (!Number.isSafeInteger(totalRows) || totalRows < 0) {
        throw new Error("Invalid matching record count.");
      }
    }

    const result = await execute(sql);

    const vectors = dataset.columns.map((_, index) => {
      const vector = result.getChild(`column_${index}`);

      if (!vector) {
        throw new Error("Unable to retrieve dataset column.");
      }

      return vector;
    });

    const rows: DatasetCell[][] = Array.from(
      { length: result.numRows },
      (_, rowIndex) =>
        vectors.map((vector) => {
          const value = vector.get(rowIndex);
          return value == null ? null : String(value);
        }),
    );

    return {
      rows,
      offset,
      limit,
      totalRows,
      hasMore: offset + rows.length < totalRows,
    };
  } finally {
    await connection.close();
  }
}
