import type { Dataset } from "./dataset-import";

export const SQL_MAX_LENGTH = 50_000;
export const SQL_MAX_ROWS = 1_000;
export const SQL_MAX_COLUMNS = 200;
export const SQL_TIMEOUT_MS = 30_000;

export type SqlDatasetBinding = {
  dataset: Dataset;
  tableName: string;
};

export function quoteSqlIdentifier(value: string): string {
  if (value.includes("\0")) {
    throw new Error("Invalid SQL identifier.");
  }

  return `"${value.replaceAll('"', '""')}"`;
}

export function quoteSqlString(value: string): string {
  if (value.includes("\0")) {
    throw new Error("Invalid SQL string.");
  }

  return `'${value.replaceAll("'", "''")}'`;
}

export function allocateSqlAlias(
  name: string,
  reserved: ReadonlySet<string>,
): string {
  const normalized = name
    .replace(/\.[^.]+$/, "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 48);

  const base = `data_${normalized || "dataset"}`;

  let alias = base;
  let suffix = 2;

  while (reserved.has(alias)) {
    alias = `${base}_${suffix++}`;
  }

  return alias;
}

export function getSqlDatasetBindings(
  datasets: readonly Dataset[],
): SqlDatasetBinding[] {
  const usedNames = new Set<string>();

  for (const dataset of datasets) {
    if (dataset.sqlAlias === undefined) continue;

    if (
      !/^data_[a-z0-9_]+$/.test(dataset.sqlAlias) ||
      usedNames.has(dataset.sqlAlias)
    ) {
      throw new Error("Invalid or duplicate saved SQL alias.");
    }

    usedNames.add(dataset.sqlAlias);
  }

  return datasets.map((dataset) => {
    const tableName =
      dataset.sqlAlias ?? allocateSqlAlias(dataset.name, usedNames);

    usedNames.add(tableName);

    return { dataset, tableName };
  });
}

export function buildBoundedSql(sql: string): string {
  if (typeof sql !== "string" || !sql.trim()) {
    throw new Error("Enter a SQL query.");
  }

  if (sql.length > SQL_MAX_LENGTH) {
    throw new Error(
      `SQL queries cannot exceed ${SQL_MAX_LENGTH.toLocaleString()} characters.`,
    );
  }

  return `
    SELECT *
    FROM query(${quoteSqlString(sql)})
    LIMIT ${SQL_MAX_ROWS + 1}
  `;
}
