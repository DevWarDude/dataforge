import test from "node:test";
import assert from "node:assert/strict";

import {
  compileChartQuery,
  createDefaultChartConfig,
  prepareChartData,
  isChartNumericType,
} from "../src/lib/analytics/chart-query.ts";

const binding = {
  tableName: "data_sales",
  dataset: {
    id: "sales-dataset",
    name: "sales.csv",
    columns: [
      { name: "product", type: "VARCHAR", nullable: true },
      { name: "amount", type: "BIGINT", nullable: true },
      { name: "quantity", type: "INTEGER", nullable: true },
      { name: "sale_date", type: "DATE", nullable: true },
    ],
  },
};

function compile(overrides = {}) {
  return compileChartQuery(binding, {
    ...createDefaultChartConfig(binding),
    ...overrides,
  });
}

function result(rows, truncated = false) {
  return { rows, truncated };
}

test("chooses a categorical dimension by default", () => {
  const config = createDefaultChartConfig(binding);

  assert.equal(config.kind, "bar");
  assert.equal(config.dimension, 0);
  assert.equal(config.aggregation, "count_rows");
});

test("recognizes supported numeric column types", () => {
  assert.equal(isChartNumericType("BIGINT"), true);
  assert.equal(isChartNumericType("DOUBLE"), true);
  assert.equal(isChartNumericType("DECIMAL(18,2)"), true);
  assert.equal(isChartNumericType("VARCHAR"), false);
  assert.equal(isChartNumericType("DATE"), false);
});

test("creates grouped bar chart queries", () => {
  const plan = compile();

  assert.match(plan.sql, /COUNT\(\*\)/);
  assert.match(plan.sql, /GROUP BY src\."product"/);
  assert.match(plan.sql, /ORDER BY 2 DESC NULLS LAST/);
  assert.match(plan.sql, /LIMIT 51;/);
});

test("supports numeric aggregation", () => {
  const plan = compile({
    aggregation: "sum",
    metric: 1,
  });

  assert.match(plan.sql, /SUM\(src\."amount"\)/);
  assert.equal(plan.metricLabel, "Sum of amount");
});

test("orders trend charts by their dimension", () => {
  for (const kind of ["line", "area"]) {
    const plan = compile({
      kind,
      dimension: 3,
    });

    assert.match(plan.sql, /GROUP BY src\."sale_date"/);
    assert.match(plan.sql, /ORDER BY 1 ASC NULLS LAST/);
  }
});

test("creates scatter plots from two numeric columns", () => {
  const plan = compile({
    kind: "scatter",
    dimension: 1,
    metric: 2,
    limit: 100,
  });

  assert.match(plan.sql, /src\."amount"/);
  assert.match(plan.sql, /src\."quantity"/);
  assert.match(plan.sql, /IS NOT NULL/);
  assert.ok(!plan.sql.includes("GROUP BY"));
  assert.match(plan.sql, /LIMIT 101;/);
});

test("creates KPI queries without grouping", () => {
  const plan = compile({ kind: "kpi" });

  assert.match(plan.sql, /COUNT\(\*\)/);
  assert.ok(!plan.sql.includes("GROUP BY"));
  assert.match(plan.sql, /LIMIT 1;/);
});

test("rejects invalid dataset references", () => {
  assert.throws(
    () => compile({ datasetId: "another-dataset" }),
    /Invalid chart dataset/,
  );
});

test("rejects non-numeric aggregation columns", () => {
  assert.throws(
    () =>
      compile({
        aggregation: "avg",
        metric: 0,
      }),
    /numeric column/,
  );
});

test("rejects identical scatter plot axes", () => {
  assert.throws(
    () =>
      compile({
        kind: "scatter",
        dimension: 1,
        metric: 1,
      }),
    /different columns/,
  );
});

test("enforces chart point limits", () => {
  assert.throws(
    () =>
      compile({
        kind: "pie",
        limit: 13,
      }),
    /Invalid chart point limit/,
  );

  assert.throws(
    () =>
      compile({
        kind: "scatter",
        dimension: 1,
        metric: 2,
        limit: 501,
      }),
    /Invalid chart point limit/,
  );
});

test("detects omitted result groups", () => {
  const plan = compile({ limit: 2 });

  const data = prepareChartData(
    plan,
    result([
      ["Keyboard", "69"],
      ["Mouse", "68"],
      ["Monitor", "68"],
    ]),
  );

  assert.equal(data.points.length, 2);
  assert.equal(data.limited, true);
  assert.equal(data.points[0].value, 69);
});

test("does not silently convert NULL into zero", () => {
  const data = prepareChartData(
    compile(),
    result([
      ["Keyboard", null],
      ["Mouse", "0"],
    ]),
  );

  assert.equal(data.points[0].value, null);
  assert.equal(data.points[1].value, 0);
  assert.equal(data.missingValues, 1);
});

test("preserves exact KPI display values", () => {
  const data = prepareChartData(
    compile({ kind: "kpi" }),
    result([["9007199254740993"]]),
  );

  assert.equal(data.kpi, "9007199254740993");
});

test("omits invalid scatter plot values", () => {
  const plan = compile({
    kind: "scatter",
    dimension: 1,
    metric: 2,
  });

  const data = prepareChartData(
    plan,
    result([
      ["10", "20"],
      ["NaN", "30"],
      ["40", "Infinity"],
    ]),
  );

  assert.equal(data.points.length, 1);
  assert.equal(data.omittedRows, 2);
  assert.equal(data.points[0].x, 10);
  assert.equal(data.points[0].value, 20);
});

test("rejects negative pie chart values", () => {
  assert.throws(
    () =>
      prepareChartData(
        compile({
          kind: "pie",
          limit: 10,
        }),
        result([
          ["Keyboard", "-10"],
          ["Mouse", "20"],
        ]),
      ),
    /non-negative values/,
  );
});

test("rejects all-zero donut charts", () => {
  assert.throws(
    () =>
      prepareChartData(
        compile({
          kind: "donut",
          limit: 10,
        }),
        result([
          ["Keyboard", "0"],
          ["Mouse", "0"],
        ]),
      ),
    /at least one positive value/,
  );
});
