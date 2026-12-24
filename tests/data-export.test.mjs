import test from "node:test";
import assert from "node:assert/strict";

import {
  createExportFilename,
  createCsvHeader,
  encodeCsvField,
  protectSpreadsheetText,
  createQueryResultExport,
  validateExportSize,
  MAX_EXPORT_BYTES,
} from "../src/lib/export/export-format.ts";

import { buildDatasetExportQuery } from "../src/lib/export/dataset-export-query.ts";

const dataset = {
  id: "12345678-1234-4234-8234-123456789abc",
  name: "sales.csv",
  tableName: "dataset_12345678123442348234123456789abc",
  rowCount: 12,
  columnCount: 2,
  columns: [
    {
      name: "product",
      type: "VARCHAR",
      nullable: true,
    },
    {
      name: "amount",
      type: "BIGINT",
      nullable: true,
    },
  ],
};

const result = {
  columns: dataset.columns,
  rows: [
    ["Keyboard", "9007199254740993"],
    ["Mouse", null],
  ],
  truncated: true,
  cellCharacterLimit: 2048,
  durationMs: 10,
  elapsedMs: 20,
};

const exportFile = (format) => `export_${"a".repeat(32)}.${format}`;

test("creates filenames with the requested extension", () => {
  assert.equal(createExportFilename("sales.csv", "parquet"), "sales.parquet");
});

test("sanitizes unsafe and reserved filenames", () => {
  assert.equal(
    createExportFilename("report:2026.csv", "json"),
    "report_2026.json",
  );

  assert.equal(createExportFilename("CON.csv", "csv"), "_CON.csv");

  assert.equal(createExportFilename("", "csv"), "dataforge-export.csv");
});

test("escapes CSV quotes, commas and newlines", () => {
  assert.equal(
    encodeCsvField('hello,"world"\nnew line'),
    '"hello,""world""\nnew line"',
  );
});

test("mitigates spreadsheet formula injection", () => {
  for (const value of [
    "=1+1",
    "+SUM(A1:A2)",
    "-1+2",
    "@SUM(A1:A2)",
    "  =1+1",
    "\t=1+1",
    "＝1+1",
  ]) {
    assert.equal(protectSpreadsheetText(value), `'${value}`);
  }
});

test("preserves legitimate negative numeric values", () => {
  assert.equal(encodeCsvField("-125.50", true), '"-125.50"');

  assert.equal(encodeCsvField("-125.50"), '"\'-125.50"');
});

test("distinguishes null and empty CSV values", () => {
  assert.equal(encodeCsvField(null), "");
  assert.equal(encodeCsvField(""), '""');
});

test("protects CSV column headers", () => {
  assert.equal(
    createCsvHeader(["product", "=unsafe"]),
    '"product","\'=unsafe"\r\n',
  );
});

test("exports all returned query result rows to CSV", async () => {
  const artifact = createQueryResultExport(result, "csv");

  const content = await artifact.blob.text();

  assert.equal(artifact.filename, "dataforge-query-results.csv");

  assert.equal(
    content,
    '"product","amount"\r\n' +
      '"Keyboard","9007199254740993"\r\n' +
      '"Mouse",\r\n',
  );
});

test("preserves result metadata and precision in JSON", async () => {
  const artifact = createQueryResultExport(result, "json");

  const content = JSON.parse(await artifact.blob.text());

  assert.equal(content.truncated, true);
  assert.equal(content.rowCount, 2);
  assert.equal(content.cellCharacterLimit, 2048);
  assert.equal(content.rows[0][1], "9007199254740993");
  assert.equal(content.rows[1][1], null);
});

test("generates complete dataset JSON exports", () => {
  const sql = buildDatasetExportQuery(dataset, "json", exportFile("json"));

  assert.match(sql, /FORMAT JSON, ARRAY true/);
  assert.ok(!sql.includes("LIMIT"));
});

test("generates complete dataset Parquet exports", () => {
  const sql = buildDatasetExportQuery(
    dataset,
    "parquet",
    exportFile("parquet"),
  );

  assert.match(sql, /FORMAT PARQUET/);
  assert.ok(!sql.includes("LIMIT"));
});

test("applies spreadsheet protection in dataset CSV exports", () => {
  const sql = buildDatasetExportQuery(dataset, "csv", exportFile("csv"));

  assert.match(sql, /FORMAT CSV, HEADER false/);
  assert.match(sql, /regexp_matches/);
  assert.match(sql, /chr\(39\)/);
  assert.match(sql, /src\."amount"/);
});

test("rejects invalid tables, paths and formats", () => {
  assert.throws(
    () =>
      buildDatasetExportQuery(
        {
          ...dataset,
          tableName: "another_table",
        },
        "csv",
        exportFile("csv"),
      ),
    /Invalid dataset export source/,
  );

  assert.throws(
    () => buildDatasetExportQuery(dataset, "csv", "../unsafe.csv"),
    /Invalid export file path/,
  );

  assert.throws(
    () => buildDatasetExportQuery(dataset, "unsupported", exportFile("csv")),
    /Unsupported dataset export format/,
  );
});

test("enforces dataset and file size limits", () => {
  assert.throws(
    () =>
      buildDatasetExportQuery(
        {
          ...dataset,
          rowCount: 3_000_000,
        },
        "csv",
        exportFile("csv"),
      ),
    /5 million cells/,
  );

  assert.throws(
    () =>
      validateExportSize({
        size: MAX_EXPORT_BYTES + 1,
      }),
    /100 MiB/,
  );
});
