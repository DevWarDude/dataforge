import assert from "node:assert/strict";
import test from "node:test";

import {
  createWorkspaceStore,
  selectActiveDataset,
} from "../src/stores/workspace-store.ts";

function createDataset(id, name = "sales.csv") {
  return {
    id,
    name,
    format: "csv",
    sizeBytes: 1024,
    tableName: `dataset_${id}`,
    rowCount: 100,
    columnCount: 1,
    columns: [
      {
        name: "id",
        type: "INTEGER",
        nullable: false,
      },
    ],
    importedAt: "2026-12-23T00:00:00.000Z",
  };
}

test("initializes an empty workspace", () => {
  const store = createWorkspaceStore();

  assert.deepEqual(store.getState().datasets, []);
  assert.equal(store.getState().selectedDatasetId, null);
  assert.equal(selectActiveDataset(store.getState()), null);
});

test("adds and automatically selects a dataset", () => {
  const store = createWorkspaceStore();
  const dataset = createDataset("first");

  store.getState().addDataset(dataset);

  assert.equal(store.getState().datasets.length, 1);
  assert.equal(store.getState().selectedDatasetId, "first");
  assert.deepEqual(selectActiveDataset(store.getState()), dataset);
});

test("supports datasets with identical filenames", () => {
  const store = createWorkspaceStore();

  store.getState().addDataset(createDataset("first"));
  store.getState().addDataset(createDataset("second"));

  assert.equal(store.getState().datasets.length, 2);
  assert.equal(store.getState().selectedDatasetId, "second");
});

test("prevents duplicate dataset IDs", () => {
  const store = createWorkspaceStore();

  store.getState().addDataset(createDataset("first"));
  store.getState().addDataset(createDataset("first"));

  assert.equal(store.getState().datasets.length, 1);
});

test("switches between existing datasets", () => {
  const store = createWorkspaceStore();

  store.getState().addDataset(createDataset("first"));
  store.getState().addDataset(createDataset("second"));

  store.getState().selectDataset("first");

  assert.equal(store.getState().selectedDatasetId, "first");
  assert.equal(selectActiveDataset(store.getState())?.id, "first");
});

test("rejects selection of unknown datasets", () => {
  const store = createWorkspaceStore();

  store.getState().addDataset(createDataset("first"));
  store.getState().selectDataset("unknown");

  assert.equal(store.getState().selectedDatasetId, "first");
});
