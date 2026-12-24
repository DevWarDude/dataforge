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

export function getSqlDatasetBindings(
  datasets: readonly Dataset[],
): SqlDatasetBinding[] {
  const usedNames = new Set<string>();

  return datasets.map((dataset) => {
    const normalized = dataset.name
      .replace(/\.[^.]+$/, "")
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9_]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, 48);

    const base = `data_${normalized || "dataset"}`;

    let tableName = base;
    let suffix = 2;

    while (usedNames.has(tableName)) {
      tableName = `${base}_${suffix++}`;
    }

    usedNames.add(tableName);

    return {
      dataset,
      tableName,
    };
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
