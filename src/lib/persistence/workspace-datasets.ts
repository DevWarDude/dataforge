import { withDatasetMutation } from "./workspace-session";
import { importDataset, type Dataset } from "../analytics/dataset-import";

import {
  getDatasetTableName,
  resolveDatasetIdentity,
} from "../analytics/dataset-identity";

import { getAnalyticsDatabase } from "../analytics/engine";

import {
  listSavedDatasets,
  loadSavedDatasetFile,
  saveWorkspaceDataset,
} from "./workspace-storage";

export type DatasetRestoreFailure = {
  id: string;
  name: string;
  message: string;
};

export type WorkspaceRestoreResult = {
  datasets: Dataset[];
  failures: DatasetRestoreFailure[];
};

let restoration: Promise<WorkspaceRestoreResult> | undefined;

export async function discardDatasetTable(dataset: Dataset): Promise<void> {
  const tableName = getDatasetTableName(dataset.id);

  if (tableName !== dataset.tableName) {
    throw new Error("Invalid dataset table identity.");
  }

  const database = await getAnalyticsDatabase();
  const connection = await database.connect();

  try {
    await connection.query(`
      DROP TABLE IF EXISTS "${tableName}"
    `);
  } finally {
    await connection.close();
  }
}

async function cleanupDataset(dataset: Dataset) {
  try {
    await discardDatasetTable(dataset);
  } catch (error) {
    console.warn("Dataset cleanup failed.", error);
  }
}

async function persistImportedDataset(
  file: File,
  derivedFrom?: string,
): Promise<Dataset> {
  const identity =
    derivedFrom === undefined
      ? undefined
      : resolveDatasetIdentity({
          id: crypto.randomUUID(),
          importedAt: new Date().toISOString(),
          derivedFrom,
        });

  const dataset = await importDataset(file, identity);

  try {
    return await saveWorkspaceDataset(dataset, file);
  } catch (error) {
    await cleanupDataset(dataset);

    if (error instanceof DOMException && error.name === "QuotaExceededError") {
      throw new WorkspaceStorageError(
        "Browser storage is full. Free some local workspace storage before importing another dataset.",
      );
    }

    throw new WorkspaceStorageError(
      `Unable to save the dataset locally: ${
        error instanceof Error ? error.message : "Unknown storage error."
      }`,
    );
  }
}

function verifyRestoredDataset(expected: Dataset, actual: Dataset) {
  const schemaMatches =
    expected.columns.length === actual.columns.length &&
    expected.columns.every((column, index) => {
      const restored = actual.columns[index];

      return column.name === restored.name && column.type === restored.type;
    });

  if (
    expected.id !== actual.id ||
    expected.tableName !== actual.tableName ||
    expected.sqlAlias !== actual.sqlAlias ||
    expected.name !== actual.name ||
    expected.format !== actual.format ||
    expected.sizeBytes !== actual.sizeBytes ||
    expected.rowCount !== actual.rowCount ||
    expected.columnCount !== actual.columnCount ||
    !schemaMatches
  ) {
    throw new Error("The restored dataset does not match its saved metadata.");
  }
}

async function restoreAllDatasets(): Promise<WorkspaceRestoreResult> {
  const records = await listSavedDatasets();

  const datasets: Dataset[] = [];
  const failures: DatasetRestoreFailure[] = [];

  for (const record of records) {
    let restored: Dataset | undefined;

    try {
      const metadata = record.dataset;

      if (!metadata || record.id !== metadata.id) {
        throw new Error("Invalid saved dataset metadata.");
      }

      const identity = resolveDatasetIdentity(metadata);

      if (metadata.tableName !== getDatasetTableName(identity.id)) {
        throw new Error("Invalid saved dataset table identity.");
      }

      const blob = await loadSavedDatasetFile(metadata.id);

      if (!blob || blob.size !== metadata.sizeBytes) {
        throw new Error("The saved dataset file is missing or invalid.");
      }

      const file = new File([blob], metadata.name, {
        type: blob.type,
      });

      restored = await importDataset(file, identity);

      verifyRestoredDataset(metadata, restored);

      datasets.push(restored);
    } catch (error) {
      if (restored) {
        await cleanupDataset(restored);
      }

      failures.push({
        id: record.id,
        name: record.dataset?.name ?? "Unknown dataset",
        message:
          error instanceof Error
            ? error.message
            : "Dataset restoration failed.",
      });
    }
  }

  return {
    datasets,
    failures,
  };
}

export function restoreWorkspaceDatasets(): Promise<WorkspaceRestoreResult> {
  if (!restoration) {
    restoration = restoreAllDatasets().catch((error) => {
      restoration = undefined;
      throw error;
    });
  }

  return restoration;
}

export class WorkspaceStorageError extends Error {}

export function importWorkspaceDataset(
  file: File,
  derivedFrom?: string,
): Promise<Dataset> {
  return withDatasetMutation(() => persistImportedDataset(file, derivedFrom));
}
