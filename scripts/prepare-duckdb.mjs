import { copyFileSync, existsSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";

const source = resolve("node_modules/@duckdb/duckdb-wasm/dist");
const destination = resolve("public/duckdb");

const variant = ["base", "mvp", "eh"].find(
  (name) =>
    existsSync(resolve(source, `duckdb-${name}.wasm`)) &&
    existsSync(resolve(source, `duckdb-browser-${name}.worker.js`)),
);

if (!variant) {
  throw new Error("No supported DuckDB-Wasm bundle found.");
}

mkdirSync(destination, { recursive: true });

copyFileSync(
  resolve(source, `duckdb-${variant}.wasm`),
  resolve(destination, "engine.wasm"),
);

copyFileSync(
  resolve(source, `duckdb-browser-${variant}.worker.js`),
  resolve(destination, "engine.worker.js"),
);

console.log(`DuckDB assets prepared successfully (${variant}).`);
