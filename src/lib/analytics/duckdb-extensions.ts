import type { AsyncDuckDBConnection } from "@duckdb/duckdb-wasm";
import { quoteSqlString } from "./sql-query";

export async function loadTrustedExtensions(
  connection: AsyncDuckDBConnection,
): Promise<void> {
  const repository = new URL("/duckdb-extensions", window.location.origin).href;

  await connection.query("SET autoinstall_known_extensions = false");

  await connection.query("SET autoload_known_extensions = false");

  await connection.query("SET allow_community_extensions = false");

  await connection.query(
    `SET custom_extension_repository = ${quoteSqlString(repository)}`,
  );

  await connection.query("LOAD parquet");
  await connection.query("LOAD json");
}
