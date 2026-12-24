import type { AsyncDuckDBConnection } from "@duckdb/duckdb-wasm";

import { getAnalyticsDatabase } from "./engine";

import type { Dataset } from "./dataset-import";
import { importWorkspaceDataset } from "../persistence/workspace-datasets";
import { withDatasetMutation } from "../persistence/workspace-session";

import {
  compileTransformation,
  normalizeDerivedDatasetName,
  type TransformationPlan,
} from "./data-transformation";

import { quoteSqlString } from "./sql-query";

const MAX_SOURCE_CELLS = 5_000_000;
const MAX_DERIVED_BYTES = 50 * 1024 * 1024;

async function cleanup(action: () => Promise<unknown>) {
  try {
    await action();
  } catch (error) {
    console.warn("Transformation resource cleanup failed.", error);
  }
}

async function readSchemaSignature(
  connection: AsyncDuckDBConnection,
  sql: string,
): Promise<string> {
  const result = await connection.query(`DESCRIBE ${sql}`);

  const names = result.getChild("column_name");
  const types = result.getChild("column_type");

  if (!names || !types) {
    throw new Error("Unable to verify the transformed schema.");
  }

  return JSON.stringify(
    Array.from({ length: result.numRows }, (_, index) => ({
      name: String(names.get(index)),
      type: String(types.get(index)),
    })),
  );
}

async function buildDerivedDataset(
  source: Dataset,
  plan: TransformationPlan,
  name: string,
): Promise<Dataset> {
  const outputName = normalizeDerivedDatasetName(name);

  const sourceCells = source.rowCount * source.columnCount;

  if (
    !Number.isSafeInteger(sourceCells) ||
    sourceCells < 0 ||
    sourceCells > MAX_SOURCE_CELLS
  ) {
    throw new Error(
      "Transformations currently support datasets with up to 5 million cells.",
    );
  }

  const sql = compileTransformation(source, plan);

  const database = await getAnalyticsDatabase();
  const connection = await database.connect();

  const temporaryFile = `transformation_${crypto.randomUUID().replaceAll("-", "")}.parquet`;

  const fileLiteral = quoteSqlString(temporaryFile);

  let buffer: Uint8Array;

  try {
    const expectedSchema = await readSchemaSignature(connection, sql);

    await connection.query(`
      COPY (
        ${sql}
      )
      TO ${fileLiteral}
      (FORMAT PARQUET)
    `);

    const actualSchema = await readSchemaSignature(
      connection,
      `SELECT * FROM read_parquet(${fileLiteral})`,
    );

    if (actualSchema !== expectedSchema) {
      throw new Error(
        "The transformed dataset could not preserve its column types in Parquet.",
      );
    }

    buffer = await database.copyFileToBuffer(temporaryFile);

    if (buffer.byteLength === 0 || buffer.byteLength > MAX_DERIVED_BYTES) {
      throw new Error(
        "The transformed dataset must be smaller than or equal to 50 MiB.",
      );
    }
  } finally {
    await cleanup(() => database.dropFile(temporaryFile));

    await cleanup(() => connection.close());
  }

  const file = new File([new Uint8Array(buffer).buffer], outputName, {
    type: "application/vnd.apache.parquet",
  });

  return importWorkspaceDataset(file, source.id);
}

export function createDerivedDataset(
  source: Dataset,
  plan: TransformationPlan,
  name: string,
): Promise<Dataset> {
  return withDatasetMutation(() => buildDerivedDataset(source, plan, name));
}
