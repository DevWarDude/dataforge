import test from "node:test";
import assert from "node:assert/strict";

import {
  allocateSqlAlias,
  getSqlDatasetBindings,
} from "../src/lib/analytics/sql-query.ts";

import { createPreferenceWriter } from "../src/lib/persistence/preference-writer.ts";

test("preserves saved aliases after removing another dataset", () => {
  const remaining = {
    name: "sales.csv",
    sqlAlias: "data_sales_2",
  };

  const [binding] = getSqlDatasetBindings([remaining]);

  assert.equal(binding.tableName, "data_sales_2");
});

test("does not reuse reserved aliases", () => {
  const reserved = new Set(["data_sales", "data_sales_2"]);

  assert.equal(allocateSqlAlias("sales.csv", reserved), "data_sales_3");
});

test("rejects conflicting saved aliases", () => {
  assert.throws(
    () =>
      getSqlDatasetBindings([
        { name: "a.csv", sqlAlias: "data_sales" },
        { name: "b.csv", sqlAlias: "data_sales" },
      ]),
    /duplicate saved SQL alias/,
  );
});

test("serializes writes and coalesces pending changes", async () => {
  const writes = [];

  let release;

  const gate = new Promise((resolve) => {
    release = resolve;
  });

  const writer = createPreferenceWriter(
    () => {},
    async (key, value) => {
      writes.push([key, value]);

      if (value === "first") {
        await gate;
      }
    },
  );

  writer.enqueue("sqlDraft", "first");
  writer.enqueue("sqlDraft", "second");
  writer.enqueue("sqlDraft", "third");

  release();

  assert.equal(await writer.flush(), true);

  assert.deepEqual(writes, [
    ["sqlDraft", "first"],
    ["sqlDraft", "third"],
  ]);

  assert.equal(writer.isDirty(), false);
});

test("retains failed writes for retry", async () => {
  let fail = true;

  const writes = [];

  const writer = createPreferenceWriter(
    () => {},
    async (key, value) => {
      if (fail) {
        throw new Error("Storage unavailable");
      }

      writes.push([key, value]);
    },
  );

  writer.enqueue("sqlDraft", "SELECT 42");

  assert.equal(await writer.flush(), false);
  assert.equal(writer.isDirty(), true);

  fail = false;

  assert.equal(await writer.flush(), true);

  assert.deepEqual(writes, [["sqlDraft", "SELECT 42"]]);
});

test("supports pausing automatic preference writes", async () => {
  const writes = [];

  const writer = createPreferenceWriter(
    () => {},
    async (key, value) => {
      writes.push([key, value]);
    },
  );

  writer.pause();
  writer.enqueue("activeView", "dashboard");

  assert.equal(writes.length, 0);

  await writer.flush();

  assert.deepEqual(writes, [["activeView", "dashboard"]]);
});
