import type { AsyncDuckDB } from "@duckdb/duckdb-wasm";

let initialization: Promise<AsyncDuckDB> | undefined;

async function initializeDatabase(): Promise<AsyncDuckDB> {
  if (typeof window === "undefined") {
    throw new Error("The analytics engine requires a browser.");
  }

  const duckdb = await import("@duckdb/duckdb-wasm");

  const worker = new Worker("/duckdb/engine.worker.js");

  try {
    const database = new duckdb.AsyncDuckDB(new duckdb.ConsoleLogger(), worker);

    await database.instantiate("/duckdb/engine.wasm");

    return database;
  } catch (error) {
    worker.terminate();
    throw error;
  }
}

export function getAnalyticsDatabase(): Promise<AsyncDuckDB> {
  if (!initialization) {
    initialization = initializeDatabase().catch((error) => {
      initialization = undefined;
      throw error;
    });
  }

  return initialization;
}
