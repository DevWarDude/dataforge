import assert from "node:assert/strict";
import test from "node:test";

import {
  validateDatasetFile,
  MAX_DATASET_FILE_SIZE_BYTES,
} from "../src/lib/analytics/dataset-file.ts";

test("accepts CSV files", () => {
  assert.deepEqual(validateDatasetFile({ name: "sales.csv", size: 1024 }), {
    name: "sales.csv",
    format: "csv",
    sizeBytes: 1024,
  });
});

test("accepts JSON files", () => {
  assert.equal(
    validateDatasetFile({ name: "sales.json", size: 1024 }).format,
    "json",
  );
});

test("accepts Parquet files", () => {
  assert.equal(
    validateDatasetFile({ name: "sales.parquet", size: 1024 }).format,
    "parquet",
  );
});

test("accepts uppercase extensions", () => {
  assert.equal(
    validateDatasetFile({ name: "SALES.CSV", size: 1024 }).format,
    "csv",
  );
});

test("rejects unsupported formats", () => {
  assert.throws(
    () => validateDatasetFile({ name: "document.pdf", size: 1024 }),
    /Unsupported file format/,
  );
});

test("rejects empty files", () => {
  assert.throws(
    () => validateDatasetFile({ name: "sales.csv", size: 0 }),
    /empty/,
  );
});

test("rejects oversized files", () => {
  assert.throws(
    () =>
      validateDatasetFile({
        name: "sales.csv",
        size: MAX_DATASET_FILE_SIZE_BYTES + 1,
      }),
    /exceeds/,
  );
});

test("accepts files at the size limit", () => {
  assert.equal(
    validateDatasetFile({
      name: "sales.csv",
      size: MAX_DATASET_FILE_SIZE_BYTES,
    }).sizeBytes,
    MAX_DATASET_FILE_SIZE_BYTES,
  );
});
