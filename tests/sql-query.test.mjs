import test from "node:test";
import assert from "node:assert/strict";

import {
  buildBoundedSql,
  getSqlDatasetBindings,
  quoteSqlIdentifier,
  quoteSqlString,
  SQL_MAX_LENGTH,
  SQL_MAX_ROWS,
} from "../src/lib/analytics/sql-query.ts";

function dataset(name) {
  return {
    name,
  };
}

test("generates readable dataset table names", () => {
  const bindings = getSqlDatasetBindings([
    dataset("sales.csv"),
    dataset("Customer Orders.json"),
  ]);

  assert.deepEqual(
    bindings.map((binding) => binding.tableName),
    ["data_sales", "data_customer_orders"],
  );
});

test("resolves duplicate dataset names", () => {
  const bindings = getSqlDatasetBindings([
    dataset("sales.csv"),
    dataset("Sales.json"),
    dataset("sales.parquet"),
  ]);

  assert.deepEqual(
    bindings.map((binding) => binding.tableName),
    ["data_sales", "data_sales_2", "data_sales_3"],
  );
});

test("resolves existing numbered aliases", () => {
  const bindings = getSqlDatasetBindings([
    dataset("sales.csv"),
    dataset("sales_2.csv"),
    dataset("sales.json"),
  ]);

  assert.deepEqual(
    bindings.map((binding) => binding.tableName),
    ["data_sales", "data_sales_2", "data_sales_3"],
  );
});

test("normalizes accented characters", () => {
  const [binding] = getSqlDatasetBindings([dataset("Résumé Data.csv")]);

  assert.equal(binding.tableName, "data_resume_data");
});

test("uses a fallback name for unsupported characters", () => {
  const [binding] = getSqlDatasetBindings([dataset("!!!.csv")]);

  assert.equal(binding.tableName, "data_dataset");
});

test("dataset aliases contain only safe characters", () => {
  const [binding] = getSqlDatasetBindings([
    dataset('sales"; DROP TABLE users; --.csv'),
  ]);

  assert.match(binding.tableName, /^[a-z][a-z0-9_]*$/);
});

test("quotes SQL identifiers correctly", () => {
  assert.equal(quoteSqlIdentifier('some"column'), '"some""column"');
});

test("escapes SQL string literals", () => {
  assert.equal(quoteSqlString("O'Reilly"), "'O''Reilly'");
});

test("rejects NUL characters in identifiers", () => {
  assert.throws(
    () => quoteSqlIdentifier("bad\0name"),
    /Invalid SQL identifier/,
  );
});

test("rejects empty queries", () => {
  assert.throws(() => buildBoundedSql("   "), /Enter a SQL query/);
});

test("rejects oversized queries", () => {
  assert.throws(
    () => buildBoundedSql("a".repeat(SQL_MAX_LENGTH + 1)),
    /cannot exceed/,
  );
});

test("rejects NUL characters in queries", () => {
  assert.throws(() => buildBoundedSql("SELECT 1\0"), /Invalid SQL string/);
});

test("applies the maximum result row limit", () => {
  const sql = buildBoundedSql("SELECT 42");

  assert.ok(sql.includes("query('SELECT 42')"));
  assert.ok(sql.includes(`LIMIT ${SQL_MAX_ROWS + 1}`));
});

test("keeps SQL quotes inside the query argument", () => {
  const sql = buildBoundedSql("SELECT 'hello; world'");

  assert.ok(sql.includes("query('SELECT ''hello; world''')"));
});

test("escapes attempted outer statement breakout", () => {
  const input = "SELECT 1'); DROP TABLE example; --";

  const sql = buildBoundedSql(input);

  assert.ok(sql.includes(`query(${quoteSqlString(input)})`));
});
