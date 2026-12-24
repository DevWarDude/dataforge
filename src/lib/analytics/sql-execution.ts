import { loadTrustedExtensions } from "./duckdb-extensions";
import type { AsyncDuckDBConnection } from "@duckdb/duckdb-wasm";

import { getAnalyticsDatabase } from "./engine";

import type { Dataset, DatasetColumn } from "./dataset-import";

import type { DatasetCell } from "./dataset-query";

import {
  buildBoundedSql,
  getSqlDatasetBindings,
  quoteSqlIdentifier,
  quoteSqlString,
  SQL_MAX_COLUMNS,
  SQL_MAX_ROWS,
  SQL_TIMEOUT_MS,
} from "./sql-query";

const MAX_DATASETS = 20;
const MAX_SOURCE_BYTES = 100 * 1024 * 1024;
const MAX_SOURCE_CELLS = 5_000_000;
const MAX_SNAPSHOT_BYTES = 100 * 1024 * 1024;

const MAX_CELL_CHARACTERS = 2_048;
const RESULT_CHARACTER_BUDGET = 8_000_000;

export type SqlExecutionResult = {
  columns: DatasetColumn[];
  rows: DatasetCell[][];
  durationMs: number;
  elapsedMs: number;
  truncated: boolean;
  cellCharacterLimit: number;
};

async function cleanup(action: () => Promise<unknown>) {
  try {
    await action();
  } catch (error) {
    console.warn("SQL resource cleanup failed.", error);
  }
}

function validateDatasetBudget(datasets: readonly Dataset[]) {
  if (datasets.length > MAX_DATASETS) {
    throw new Error(`SQL execution supports up to ${MAX_DATASETS} datasets.`);
  }

  let totalBytes = 0;
  let totalCells = 0;

  for (const dataset of datasets) {
    if (!/^dataset_[a-f0-9]{32}$/.test(dataset.tableName)) {
      throw new Error("Invalid dataset table identifier.");
    }

    totalBytes += dataset.sizeBytes;
    totalCells += dataset.rowCount * dataset.columnCount;
  }

  if (!Number.isSafeInteger(totalBytes) || totalBytes > MAX_SOURCE_BYTES) {
    throw new Error("SQL execution supports up to 100 MiB of imported files.");
  }

  if (!Number.isSafeInteger(totalCells) || totalCells > MAX_SOURCE_CELLS) {
    throw new Error(
      "The selected datasets exceed the SQL execution cell limit.",
    );
  }
}

async function createDatasetSnapshot(
  dataset: Dataset,
  signal: AbortSignal,
): Promise<Uint8Array> {
  signal.throwIfAborted();

  const database = await getAnalyticsDatabase();

  signal.throwIfAborted();

  const connection = await database.connect();

  const fileName = `sql_snapshot_${crypto.randomUUID().replaceAll("-", "")}.parquet`;

  try {
    signal.throwIfAborted();

    await connection.query(`
      COPY ${quoteSqlIdentifier(dataset.tableName)}
      TO ${quoteSqlString(fileName)}
      (FORMAT PARQUET)
    `);

    signal.throwIfAborted();

    return await database.copyFileToBuffer(fileName);
  } finally {
    await cleanup(() => database.dropFile(fileName));
    await cleanup(() => connection.close());
  }
}

async function readSchema(
  connection: AsyncDuckDBConnection,
  tableName: string,
): Promise<DatasetColumn[]> {
  const schema = await connection.query(`
    DESCRIBE ${quoteSqlIdentifier(tableName)}
  `);

  const names = schema.getChild("column_name");
  const types = schema.getChild("column_type");
  const nullable = schema.getChild("null");

  if (!names || !types || !nullable) {
    throw new Error("Unable to retrieve SQL result schema.");
  }

  return Array.from({ length: schema.numRows }, (_, index) => ({
    name: String(names.get(index)),
    type: String(types.get(index)),
    nullable: nullable.get(index) === "YES",
  }));
}

function verifySnapshotSchema(dataset: Dataset, actual: DatasetColumn[]) {
  const matches =
    actual.length === dataset.columns.length &&
    actual.every(
      (column, index) =>
        column.name === dataset.columns[index].name &&
        column.type === dataset.columns[index].type,
    );

  if (!matches) {
    throw new Error(
      `The SQL snapshot could not preserve the schema of "${dataset.name}".`,
    );
  }
}

async function restrictDatabase(connection: AsyncDuckDBConnection) {
  const restrictions = [
    "SET autoinstall_known_extensions = false",
    "SET autoload_known_extensions = false",
    "SET allow_community_extensions = false",
    "SET allowed_directories = []",
    "SET allowed_paths = []",
    "SET allowed_configs = []",
    "SET enable_external_access = false",
    "SET lock_configuration = true",
  ];

  for (const restriction of restrictions) {
    await connection.query(restriction);
  }

  const expectedSettings = [
    ["autoinstall_known_extensions", false],
    ["autoload_known_extensions", false],
    ["allow_community_extensions", false],
    ["allow_unsigned_extensions", false],
    ["enable_external_access", false],
    ["lock_configuration", true],
  ] as const;

  for (const [setting, expected] of expectedSettings) {
    const result = await connection.query(`
      SELECT current_setting('${setting}') AS value
    `);

    if (result.getChild("value")?.get(0) !== expected) {
      throw new Error(`Unable to enforce SQL security setting: ${setting}.`);
    }
  }
}

export async function executeSql(
  sql: string,
  datasets: readonly Dataset[],
  signal?: AbortSignal,
): Promise<SqlExecutionResult> {
  const boundedSql = buildBoundedSql(sql);

  validateDatasetBudget(datasets);

  const startedAt = performance.now();
  const controller = new AbortController();

  let worker: Worker | undefined;

  const cancel = () => {
    controller.abort(
      new DOMException("SQL execution cancelled.", "AbortError"),
    );
  };

  if (signal?.aborted) {
    cancel();
  } else {
    signal?.addEventListener("abort", cancel, {
      once: true,
    });
  }

  const timeout = window.setTimeout(() => {
    controller.abort(
      new DOMException(
        "SQL execution exceeded the 30-second time limit.",
        "TimeoutError",
      ),
    );
  }, SQL_TIMEOUT_MS);

  const interrupted = new Promise<never>((_, reject) => {
    if (controller.signal.aborted) {
      reject(controller.signal.reason);
      return;
    }

    controller.signal.addEventListener(
      "abort",
      () => reject(controller.signal.reason),
      { once: true },
    );
  });

  // Prevent an unhandled rejection if execution is
  // cancelled before its first asynchronous operation.
  void interrupted.catch(() => undefined);

  function wait<T>(operation: () => Promise<T>): Promise<T> {
    controller.signal.throwIfAborted();

    return Promise.race([operation(), interrupted]);
  }

  try {
    const duckdb = await wait(() => import("@duckdb/duckdb-wasm"));

    worker = new Worker("/duckdb/engine.worker.js");

    worker.addEventListener("error", () => {
      controller.abort(new Error("The SQL worker stopped unexpectedly."));
    });

    const database = new duckdb.AsyncDuckDB(new duckdb.ConsoleLogger(), worker);

    await wait(() => database.instantiate("/duckdb/engine.wasm"));

    await wait(() =>
      database.open({
        path: ":memory:",
        allowUnsignedExtensions: false,
      }),
    );

    const connection = await wait(() => database.connect());

    await wait(() => connection.query("SET memory_limit = '256MB'"));

    await wait(() => connection.query("SET threads = 1"));

    await wait(() => loadTrustedExtensions(connection));

    await wait(() => connection.query("SET temp_directory = ''"));

    await wait(() =>
      connection.query("SET allow_community_extensions = false"),
    );

    const bindings = getSqlDatasetBindings(datasets);

    let snapshotBytes = 0;

    for (const binding of bindings) {
      const buffer = await wait(() =>
        createDatasetSnapshot(binding.dataset, controller.signal),
      );

      snapshotBytes += buffer.byteLength;

      if (snapshotBytes > MAX_SNAPSHOT_BYTES) {
        throw new Error("Dataset snapshots exceed the 100 MiB SQL limit.");
      }

      const fileName = `${binding.tableName}.parquet`;

      await wait(() => database.registerFileBuffer(fileName, buffer));

      await wait(() =>
        connection.query(`
          CREATE TABLE ${quoteSqlIdentifier(binding.tableName)}
          AS SELECT *
          FROM read_parquet(${quoteSqlString(fileName)})
        `),
      );

      const schema = await wait(() =>
        readSchema(connection, binding.tableName),
      );

      verifySnapshotSchema(binding.dataset, schema);

      await wait(() => database.dropFile(fileName));
    }

    // Fail closed: never execute user SQL unless all
    // security restrictions have been applied.
    await wait(() => restrictDatabase(connection));

    const resultTable = "__dataforge_sql_result";

    const queryStartedAt = performance.now();

    await wait(() =>
      connection.query(`
        CREATE TEMP TABLE ${quoteSqlIdentifier(resultTable)}
        AS ${boundedSql}
      `),
    );

    const durationMs = performance.now() - queryStartedAt;

    const columns = await wait(() => readSchema(connection, resultTable));

    if (columns.length > SQL_MAX_COLUMNS) {
      throw new Error(
        `SQL results cannot exceed ${SQL_MAX_COLUMNS} columns. Select fewer columns.`,
      );
    }

    const countResult = await wait(() =>
      connection.query(`
        SELECT COUNT(*) AS row_count
        FROM ${quoteSqlIdentifier(resultTable)}
      `),
    );

    const count = Number(countResult.getChild("row_count")?.get(0));

    if (!Number.isSafeInteger(count) || count < 0) {
      throw new Error("Invalid SQL result row count.");
    }

    const returnedRows = Math.min(count, SQL_MAX_ROWS);

    const cellCharacterLimit = Math.min(
      MAX_CELL_CHARACTERS,
      Math.max(
        1,
        Math.floor(
          RESULT_CHARACTER_BUDGET / Math.max(1, returnedRows * columns.length),
        ) - 1,
      ),
    );

    const projection = columns
      .map((column, index) => {
        const identifier = quoteSqlIdentifier(column.name);

        const value = `CAST(${identifier} AS VARCHAR)`;

        return `
          CASE
            WHEN length(${value}) > ${cellCharacterLimit}
            THEN left(${value}, ${cellCharacterLimit}) || '…'
            ELSE ${value}
          END AS "column_${index}"
        `;
      })
      .join(", ");

    const result = await wait(() =>
      connection.query(`
        SELECT ${projection}
        FROM ${quoteSqlIdentifier(resultTable)}
        LIMIT ${SQL_MAX_ROWS}
      `),
    );

    const vectors = columns.map((_, index) => {
      const vector = result.getChild(`column_${index}`);

      if (!vector) {
        throw new Error("Unable to retrieve SQL result column.");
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

    controller.signal.throwIfAborted();

    return {
      columns,
      rows,
      durationMs,
      elapsedMs: performance.now() - startedAt,
      truncated: count > SQL_MAX_ROWS,
      cellCharacterLimit,
    };
  } finally {
    window.clearTimeout(timeout);
    signal?.removeEventListener("abort", cancel);

    // Only terminate the isolated SQL worker.
    // The primary analytics worker remains untouched.
    worker?.terminate();
  }
}
