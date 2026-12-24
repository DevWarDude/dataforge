import { getAnalyticsDatabase } from "./engine";

import { validateDatasetFile, type DatasetFileMetadata } from "./dataset-file";

import {
  getDatasetTableName,
  resolveDatasetIdentity,
  type DatasetIdentity,
} from "./dataset-identity";

export type DatasetColumn = {
  name: string;
  type: string;
  nullable: boolean;
};

export type Dataset = DatasetFileMetadata & {
  id: string;
  tableName: string;
  rowCount: number;
  columnCount: number;
  columns: DatasetColumn[];
  importedAt: string;
  derivedFrom?: string;
  sqlAlias?: string;
};

const readers = {
  csv: "read_csv_auto",
  json: "read_json_auto",
  parquet: "read_parquet",
} as const;

async function cleanup(action: () => Promise<unknown>) {
  try {
    await action();
  } catch (error) {
    console.warn("Dataset resource cleanup failed.", error);
  }
}

export async function importDataset(
  file: File,
  restoredIdentity?: DatasetIdentity,
): Promise<Dataset> {
  const metadata = validateDatasetFile(file);

  const identity = resolveDatasetIdentity(restoredIdentity);

  const tableName = getDatasetTableName(identity.id);

  const filePath = `${tableName}.${metadata.format}`;

  const database = await getAnalyticsDatabase();
  const connection = await database.connect();

  let registered = false;
  let tableCreated = false;

  try {
    const buffer = new Uint8Array(await file.arrayBuffer());

    await database.registerFileBuffer(filePath, buffer);

    registered = true;

    const reader = readers[metadata.format];

    await connection.query(`
      CREATE TABLE "${tableName}" AS
      SELECT * FROM ${reader}('${filePath}')
    `);

    tableCreated = true;

    const countResult = await connection.query(`
      SELECT COUNT(*) AS row_count
      FROM "${tableName}"
    `);

    const rawCount = countResult.getChild("row_count")?.get(0);

    if (rawCount == null) {
      throw new Error("Unable to determine dataset row count.");
    }

    const rowCount = Number(rawCount);

    if (!Number.isSafeInteger(rowCount) || rowCount < 0) {
      throw new Error("Invalid dataset row count.");
    }

    const schema = await connection.query(`
      DESCRIBE "${tableName}"
    `);

    const names = schema.getChild("column_name");
    const types = schema.getChild("column_type");
    const nullable = schema.getChild("null");

    if (!names || !types || !nullable) {
      throw new Error("Unable to determine dataset schema.");
    }

    const columns: DatasetColumn[] = [];

    for (let index = 0; index < schema.numRows; index++) {
      columns.push({
        name: String(names.get(index)),
        type: String(types.get(index)),
        nullable: nullable.get(index) === "YES",
      });
    }

    return {
      ...metadata,
      ...identity,
      tableName,
      rowCount,
      columnCount: columns.length,
      columns,
    };
  } catch (error) {
    if (tableCreated) {
      await cleanup(() =>
        connection.query(`DROP TABLE IF EXISTS "${tableName}"`),
      );
    }

    throw error;
  } finally {
    if (registered) {
      await cleanup(() => database.dropFile(filePath));
    }

    await cleanup(() => connection.close());
  }
}
