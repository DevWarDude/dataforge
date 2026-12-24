import test from "node:test";
import assert from "node:assert/strict";

import { getChartExportNotes } from "../src/lib/export/chart-png.ts";

const plan = {
  kind: "bar",
  limit: 10,
};

const data = {
  limited: false,
  omittedRows: 0,
  missingValues: 0,
};

test("does not add warnings to complete charts", () => {
  assert.deepEqual(getChartExportNotes(plan, data), []);
});

test("includes grouped chart result limits", () => {
  assert.deepEqual(
    getChartExportNotes(plan, {
      ...data,
      limited: true,
    }),
    ["Limited to 10 groups."],
  );
});

test("discloses limited scatter plot subsets", () => {
  const notes = getChartExportNotes(
    {
      ...plan,
      kind: "scatter",
    },
    {
      ...data,
      limited: true,
    },
  );

  assert.match(notes[0], /not a representative sample/);
});

test("preserves proportional chart and missing data warnings", () => {
  const notes = getChartExportNotes(
    {
      ...plan,
      kind: "donut",
    },
    {
      ...data,
      limited: true,
      omittedRows: 2,
      missingValues: 3,
    },
  );

  assert.ok(notes.includes("Proportions represent displayed categories only."));

  assert.ok(notes.includes("Unplottable points omitted: 2."));

  assert.ok(notes.includes("Missing or non-finite values: 3."));
});
