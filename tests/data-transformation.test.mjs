import test from "node:test";
import assert from "node:assert/strict";

import {
  compileTransformation,
  createDefaultTransformation,
  normalizeDerivedDatasetName,
  suggestDerivedDatasetName,
} from "../src/lib/analytics/data-transformation.ts";

const dataset = {
  id: "source-dataset",
  name: "sales.csv",
  tableName: `dataset_${"a".repeat(32)}`,
  columns: [
    { name: "product", type: "VARCHAR", nullable: true },
    { name: "amount", type: "BIGINT", nullable: true },
    { name: "quantity", type: "INTEGER", nullable: true },
  ],
};

function compile(overrides = {}) {
  return compileTransformation(dataset, {
    ...createDefaultTransformation(dataset),
    ...overrides,
  });
}

function column(index, overrides = {}) {
  return {
    ...createDefaultTransformation(dataset).columns[index],
    ...overrides,
  };
}

test("creates a default transformation", () => {
  const sql = compile();

  assert.match(sql, /src\."product" AS "product"/);
  assert.match(sql, /src\."amount" AS "amount"/);
  assert.match(sql, /src\."quantity" AS "quantity"/);
});

test("supports selecting and renaming columns", () => {
  const sql = compile({
    columns: [column(0, { name: "product_name" })],
  });

  assert.match(sql, /AS "product_name"/);
  assert.ok(!sql.includes('"amount"'));
});

test("supports strict type conversion", () => {
  const sql = compile({
    columns: [column(1, { targetType: "DOUBLE" })],
  });

  assert.match(sql, /CAST\(src\."amount" AS DOUBLE\)/);
});

test("trims text whitespace", () => {
  const sql = compile({
    columns: [column(0, { trimWhitespace: true })],
  });

  assert.match(sql, /trim\(src\."product"\)/);
});

test("supports trimming converted text", () => {
  const sql = compile({
    columns: [
      column(1, {
        targetType: "VARCHAR",
        trimWhitespace: true,
      }),
    ],
  });

  assert.match(sql, /trim\(CAST\(src\."amount" AS VARCHAR\)\)/);
});

test("fills NULL values using the column type", () => {
  const sql = compile({
    columns: [
      column(1, {
        nullHandling: "fill",
        fillValue: "0",
      }),
    ],
  });

  assert.ok(
    sql.includes(`COALESCE(src."amount", cast_to_type('0', src."amount"))`),
  );
});

test("drops rows containing NULL in selected columns", () => {
  const sql = compile({
    columns: [
      column(0, {
        name: "product_name",
        nullHandling: "drop",
      }),
    ],
  });

  assert.match(sql, /cleaned\."product_name" IS NOT NULL/);
});

test("removes duplicate transformed rows", () => {
  const sql = compile({
    deduplicate: true,
  });

  assert.match(sql, /^SELECT DISTINCT cleaned\.\*/);
});

test("combines multiple NULL removal conditions", () => {
  const sql = compile({
    columns: [
      column(0, { nullHandling: "drop" }),
      column(1, { nullHandling: "drop" }),
    ],
  });

  assert.match(sql, /\n  AND /);
});

test("escapes renamed identifiers and replacement values", () => {
  const sql = compile({
    columns: [
      column(0, {
        name: 'customer"name',
        nullHandling: "fill",
        fillValue: "O'Reilly",
      }),
    ],
  });

  assert.ok(sql.includes('"customer""name"'));
  assert.ok(sql.includes("'O''Reilly'"));
});

test("rejects empty column selections", () => {
  assert.throws(() => compile({ columns: [] }), /Keep at least one column/);
});

test("rejects duplicate source column selections", () => {
  assert.throws(
    () =>
      compile({
        columns: [column(0), column(0)],
      }),
    /Duplicate source column/,
  );
});

test("rejects duplicate output names", () => {
  assert.throws(
    () =>
      compile({
        columns: [column(0, { name: "total" }), column(1, { name: "TOTAL" })],
      }),
    /Duplicate output column name/,
  );
});

test("rejects invalid source column indexes", () => {
  assert.throws(
    () =>
      compile({
        columns: [column(0, { columnIndex: 99 })],
      }),
    /Invalid source column/,
  );
});

test("rejects unsupported SQL type expressions", () => {
  assert.throws(
    () =>
      compile({
        columns: [
          column(0, {
            targetType: "VARCHAR); DROP TABLE sales;",
          }),
        ],
      }),
    /Unsupported column type/,
  );
});

test("rejects trimming non-text columns", () => {
  assert.throws(
    () =>
      compile({
        columns: [column(1, { trimWhitespace: true })],
      }),
    /Whitespace removal requires a text column/,
  );
});

test("rejects invalid NULL handling options", () => {
  assert.throws(
    () =>
      compile({
        columns: [column(0, { nullHandling: "invalid" })],
      }),
    /Invalid NULL handling/,
  );
});

test("rejects unsafe source table identifiers", () => {
  assert.throws(
    () =>
      compileTransformation(
        {
          ...dataset,
          tableName: "sales; DROP TABLE sales",
        },
        createDefaultTransformation(dataset),
      ),
    /Invalid source dataset table/,
  );
});

test("rejects excessive replacement values", () => {
  assert.throws(
    () =>
      compile({
        columns: [
          column(0, {
            nullHandling: "fill",
            fillValue: "a".repeat(1001),
          }),
        ],
      }),
    /Invalid replacement value/,
  );
});

test("suggests and validates derived dataset names", () => {
  assert.equal(suggestDerivedDatasetName(dataset), "sales_cleaned.parquet");

  assert.equal(
    normalizeDerivedDatasetName("cleaned_sales"),
    "cleaned_sales.parquet",
  );

  assert.equal(
    normalizeDerivedDatasetName("cleaned.PARQUET"),
    "cleaned.parquet",
  );

  assert.throws(
    () => normalizeDerivedDatasetName("../sales"),
    /Enter a valid dataset name/,
  );

  assert.throws(
    () => normalizeDerivedDatasetName(" "),
    /Enter a valid dataset name/,
  );
});
