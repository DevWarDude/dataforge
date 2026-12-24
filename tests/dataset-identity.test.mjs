import test from "node:test";
import assert from "node:assert/strict";

import {
  getDatasetTableName,
  resolveDatasetIdentity,
} from "../src/lib/analytics/dataset-identity.ts";

const ID = "12345678-1234-4234-8234-123456789abc";

const SOURCE_ID = "abcdef12-1234-4234-8234-123456789abc";

const IMPORTED_AT = "2026-12-24T00:00:00.000Z";

test("generates a new dataset identity", () => {
  const identity = resolveDatasetIdentity();

  assert.match(identity.id, /^[a-f0-9-]{36}$/);

  assert.ok(Number.isFinite(Date.parse(identity.importedAt)));
});

test("preserves restored dataset identities", () => {
  const identity = resolveDatasetIdentity({
    id: ID,
    importedAt: IMPORTED_AT,
  });

  assert.equal(identity.id, ID);
  assert.equal(identity.importedAt, IMPORTED_AT);
});

test("generates stable internal table names", () => {
  assert.equal(
    getDatasetTableName(ID),
    "dataset_12345678123442348234123456789abc",
  );
});

test("rejects unsafe dataset identifiers", () => {
  for (const id of ["", "invalid", 'dataset"; DROP TABLE sales;']) {
    assert.throws(() => getDatasetTableName(id), /Invalid dataset identity/);
  }
});

test("rejects invalid import dates", () => {
  assert.throws(
    () =>
      resolveDatasetIdentity({
        id: ID,
        importedAt: "invalid",
      }),
    /Invalid dataset import date/,
  );
});

test("preserves transformation provenance", () => {
  const identity = resolveDatasetIdentity({
    id: ID,
    importedAt: IMPORTED_AT,
    derivedFrom: SOURCE_ID,
  });

  assert.equal(identity.derivedFrom, SOURCE_ID);
});

test("rejects self-referencing provenance", () => {
  assert.throws(
    () =>
      resolveDatasetIdentity({
        id: ID,
        importedAt: IMPORTED_AT,
        derivedFrom: ID,
      }),
    /cannot derive from itself/,
  );
});

test("rejects invalid source identities", () => {
  assert.throws(
    () =>
      resolveDatasetIdentity({
        id: ID,
        importedAt: IMPORTED_AT,
        derivedFrom: "invalid-source",
      }),
    /Invalid dataset identity/,
  );
});
