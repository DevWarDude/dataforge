import type { Dataset } from "../analytics/dataset-import";
import { allocateSqlAlias } from "../analytics/sql-query";

import {
  getDatasetTableName,
  resolveDatasetIdentity,
} from "../analytics/dataset-identity";

const DATABASE_NAME = "dataforge-workspace";
const DATABASE_VERSION = 1;

const DATASETS = "datasets";
const FILES = "files";
const PREFERENCES = "preferences";

export type WorkspacePreferenceKey =
  | "selectedDatasetId"
  | "activeView"
  | "sqlDraft"
  | "visualQuery"
  | "transformationDraft"
  | "transformationSourceId"
  | "dashboard"
  | `visualQuery:${string}`
  | `transformRules:${string}`
  | `transformName:${string}`
  | `transformDeduplicate:${string}`;

export type WorkspacePreferences = Partial<
  Record<WorkspacePreferenceKey, unknown>
>;

export type SavedDatasetRecord = {
  id: string;
  dataset: Dataset;
};

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("Local workspace storage is unavailable."));
      return;
    }

    const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);

    let blocked = false;

    request.onupgradeneeded = () => {
      const database = request.result;

      if (!database.objectStoreNames.contains(DATASETS)) {
        const datasets = database.createObjectStore(DATASETS, {
          keyPath: "sequence",
          autoIncrement: true,
        });

        datasets.createIndex("id", "id", {
          unique: true,
        });
      }

      if (!database.objectStoreNames.contains(FILES)) {
        database.createObjectStore(FILES);
      }

      if (!database.objectStoreNames.contains(PREFERENCES)) {
        database.createObjectStore(PREFERENCES);
      }
    };

    request.onblocked = () => {
      blocked = true;

      reject(
        new Error(
          "Workspace storage is blocked by another DataForge tab. Close the other tabs and retry.",
        ),
      );
    };

    request.onerror = () => {
      reject(request.error ?? new Error("Unable to open workspace storage."));
    };

    request.onsuccess = () => {
      const database = request.result;

      if (blocked) {
        database.close();
        return;
      }

      database.onversionchange = () => {
        database.close();
      };

      resolve(database);
    };
  });
}

async function withDatabase<T>(
  operation: (database: IDBDatabase) => Promise<T>,
): Promise<T> {
  const database = await openDatabase();

  try {
    return await operation(database);
  } finally {
    database.close();
  }
}

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => {
      resolve(request.result);
    };

    request.onerror = () => {
      reject(request.error ?? new Error("Workspace storage request failed."));
    };
  });
}

function transactionComplete(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();

    transaction.onabort = () => {
      reject(
        transaction.error ??
          new Error("Workspace storage transaction was aborted."),
      );
    };
  });
}

async function writeTransaction(
  database: IDBDatabase,
  stores: string[],
  write: (transaction: IDBTransaction) => void,
): Promise<void> {
  const transaction = database.transaction(stores, "readwrite");

  const completed = transactionComplete(transaction);

  try {
    write(transaction);
  } catch (error) {
    try {
      transaction.abort();
    } catch {
      // The transaction may already be inactive.
    }

    await completed.catch(() => undefined);

    throw error;
  }

  await completed;
}

export async function saveWorkspaceDataset(
  dataset: Dataset,
  file: File,
): Promise<Dataset> {
  resolveDatasetIdentity(dataset);

  if (
    dataset.tableName !== getDatasetTableName(dataset.id) ||
    dataset.sizeBytes !== file.size
  ) {
    throw new Error("Dataset metadata does not match its source file.");
  }

  let saved: Dataset | undefined;
  let failure: unknown;

  try {
    await withDatabase((database) =>
      writeTransaction(
        database,
        [DATASETS, FILES, PREFERENCES],
        (transaction) => {
          const preferences = transaction.objectStore(PREFERENCES);
          const request = preferences.get("reservedSqlAliases");

          request.onsuccess = () => {
            try {
              const existing: unknown = request.result;

              if (
                existing !== undefined &&
                (!Array.isArray(existing) ||
                  !existing.every(
                    (alias) =>
                      typeof alias === "string" &&
                      /^data_[a-z0-9_]+$/.test(alias),
                  ))
              ) {
                throw new Error("Invalid SQL alias registry.");
              }

              const reserved = new Set<string>(
                Array.isArray(existing) ? existing : [],
              );

              const sqlAlias = allocateSqlAlias(dataset.name, reserved);

              reserved.add(sqlAlias);

              saved = {
                ...dataset,
                sqlAlias,
              };

              transaction.objectStore(DATASETS).add({
                id: saved.id,
                dataset: saved,
              });

              transaction.objectStore(FILES).add(file, saved.id);

              preferences.put([...reserved], "reservedSqlAliases");
            } catch (error) {
              failure = error;
              transaction.abort();
            }
          };
        },
      ),
    );
  } catch (error) {
    throw failure ?? error;
  }

  if (!saved) {
    throw new Error("Dataset storage did not complete.");
  }

  return saved;
}

export async function listSavedDatasets(): Promise<SavedDatasetRecord[]> {
  return withDatabase(async (database) => {
    const transaction = database.transaction(DATASETS, "readonly");

    const completed = transactionComplete(transaction);

    const [records] = await Promise.all([
      requestResult(transaction.objectStore(DATASETS).getAll()),
      completed,
    ]);

    return records as SavedDatasetRecord[];
  });
}

export async function loadSavedDatasetFile(id: string): Promise<Blob | null> {
  getDatasetTableName(id);

  return withDatabase(async (database) => {
    const transaction = database.transaction(FILES, "readonly");

    const completed = transactionComplete(transaction);

    const [file] = await Promise.all([
      requestResult(transaction.objectStore(FILES).get(id)),
      completed,
    ]);

    if (file === undefined) return null;

    if (!(file instanceof Blob)) {
      throw new Error("Stored dataset file is invalid.");
    }

    return file;
  });
}

export async function deleteSavedDataset(id: string): Promise<void> {
  getDatasetTableName(id);

  await withDatabase((database) =>
    writeTransaction(
      database,
      [DATASETS, FILES, PREFERENCES],
      (transaction) => {
        const datasets = transaction.objectStore(DATASETS);
        const preferences = transaction.objectStore(PREFERENCES);

        const request = datasets.index("id").getKey(id);

        request.onsuccess = () => {
          if (request.result !== undefined) {
            datasets.delete(request.result);
          }
        };

        transaction.objectStore(FILES).delete(id);

        for (const key of [
          `visualQuery:${id}`,
          `transformRules:${id}`,
          `transformName:${id}`,
          `transformDeduplicate:${id}`,
        ]) {
          preferences.delete(key);
        }

        for (const key of ["selectedDatasetId", "transformationSourceId"]) {
          const selection = preferences.get(key);

          selection.onsuccess = () => {
            if (selection.result === id) {
              preferences.delete(key);
            }
          };
        }

        const dashboard = preferences.get("dashboard");

        dashboard.onsuccess = () => {
          const charts: unknown = dashboard.result;

          if (Array.isArray(charts)) {
            preferences.put(
              charts.filter((chart) => chart?.config?.datasetId !== id),
              "dashboard",
            );
          }
        };

        // Keep the reserved SQL alias to prevent reuse.
      },
    ),
  );
}

export async function saveWorkspacePreference(
  key: WorkspacePreferenceKey,
  value: unknown,
): Promise<void> {
  await withDatabase((database) =>
    writeTransaction(database, [PREFERENCES], (transaction) => {
      transaction.objectStore(PREFERENCES).put(value, key);
    }),
  );
}

export async function readWorkspacePreference(
  key: WorkspacePreferenceKey,
): Promise<unknown> {
  return withDatabase(async (database) => {
    const transaction = database.transaction(PREFERENCES, "readonly");

    const completed = transactionComplete(transaction);

    const [value] = await Promise.all([
      requestResult(transaction.objectStore(PREFERENCES).get(key)),
      completed,
    ]);

    return value;
  });
}

export async function clearWorkspaceStorage(): Promise<void> {
  await withDatabase((database) =>
    writeTransaction(
      database,
      [DATASETS, FILES, PREFERENCES],
      (transaction) => {
        transaction.objectStore(DATASETS).clear();
        transaction.objectStore(FILES).clear();
        transaction.objectStore(PREFERENCES).clear();
      },
    ),
  );
}

export async function readAllWorkspacePreferences(): Promise<WorkspacePreferences> {
  return withDatabase(async (database) => {
    const transaction = database.transaction(PREFERENCES, "readonly");

    const completed = transactionComplete(transaction);
    const store = transaction.objectStore(PREFERENCES);

    const [keys, values] = await Promise.all([
      requestResult(store.getAllKeys()),
      requestResult(store.getAll()),
      completed,
    ]);

    return Object.fromEntries(
      keys.flatMap((key, index) =>
        typeof key === "string" && key !== "reservedSqlAliases"
          ? [[key, values[index]]]
          : [],
      ),
    ) as WorkspacePreferences;
  });
}
