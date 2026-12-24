import { loadTrustedExtensions } from "./duckdb-extensions";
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

    await database.open({
      path: ":memory:",
      allowUnsignedExtensions: false,
    });

    const connection = await database.connect();

    try {
      await loadTrustedExtensions(connection);

      const settings = [
        "SET autoinstall_known_extensions = false",
        "SET autoload_known_extensions = false",
        "SET allow_community_extensions = false",
        "SET allowed_configs = []",
        "SET lock_configuration = true",
      ];

      for (const setting of settings) {
        await connection.query(setting);
      }

      const requiredSettings = [
        ["autoinstall_known_extensions", false],
        ["autoload_known_extensions", false],
        ["allow_community_extensions", false],
        ["allow_unsigned_extensions", false],
        ["lock_configuration", true],
      ] as const;

      for (const [name, expected] of requiredSettings) {
        const result = await connection.query(
          `SELECT current_setting('${name}') AS value`,
        );

        const actual = result.getChild("value")?.get(0);

        if (actual !== expected) {
          throw new Error(
            `Unable to enforce analytics security setting: ${name}`,
          );
        }
      }
    } finally {
      await connection.close();
    }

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
