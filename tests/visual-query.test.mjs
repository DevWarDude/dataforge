import test from "node:test";
import assert from "node:assert/strict";

import {
  compileVisualQuery,
  createDefaultVisualQuery,
} from "../src/lib/analytics/visual-query.ts";

const binding = {
  tableName: "data_sales",
  dataset: {
    name: "sales.csv",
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
      {
        name: "quantity",
        type: "INTEGER",
        nullable: true,
      },
    ],
  },
};

function compile(overrides = {}) {
  return compileVisualQuery(binding, {
    ...createDefaultVisualQuery(binding),
    ...overrides,
  });
}

test("creates a default records query", () => {
  const result = compile();

  assert.equal(result.outputs.length, 3);
  assert.match(result.sql, /FROM "data_sales"/);
  assert.match(result.sql, /LIMIT 100;/);
});

test("selects only requested columns", () => {
  const result = compile({ columns: [0] });

  assert.deepEqual(result.outputs, [{ name: "product" }]);

  assert.ok(!result.sql.includes('"amount"'));
});

test("generates typed numeric filters", () => {
  const { sql } = compile({
    filters: [
      {
        columnIndex: 1,
        operator: "gte",
        value: "100",
      },
    ],
  });

  assert.ok(sql.includes(`src."amount" >= cast_to_type('100', src."amount")`));
});

test("generates case-insensitive text filters", () => {
  const { sql } = compile({
    filters: [
      {
        columnIndex: 0,
        operator: "contains",
        value: "keyboard",
      },
    ],
  });

  assert.match(sql, /contains\(lower/);
  assert.match(sql, /'keyboard'/);
});

test("escapes potentially unsafe filter values", () => {
  const { sql } = compile({
    filters: [
      {
        columnIndex: 0,
        operator: "eq",
        value: "'; DROP TABLE sales; --",
      },
    ],
  });

  assert.ok(sql.includes("'''; DROP TABLE sales; --'"));
});

test("supports NULL filters without value casting", () => {
  const { sql } = compile({
    filters: [
      {
        columnIndex: 1,
        operator: "is_null",
        value: "",
      },
    ],
  });

  assert.match(sql, /"amount" IS NULL/);
  assert.ok(!sql.includes("cast_to_type"));
});

test("combines multiple filters with AND", () => {
  const { sql } = compile({
    filters: [
      {
        columnIndex: 1,
        operator: "gt",
        value: "100",
      },
      {
        columnIndex: 2,
        operator: "lt",
        value: "10",
      },
    ],
  });

  assert.match(sql, /\n  AND /);
});

test("creates grouped summary queries", () => {
  const result = compile({
    mode: "summary",
    columns: [0],
    aggregates: [{ kind: "count_rows" }, { kind: "sum", columnIndex: 1 }],
  });

  assert.match(result.sql, /COUNT\(\*\)/);
  assert.match(result.sql, /SUM\(src\."amount"\)/);
  assert.match(result.sql, /GROUP BY src\."product"/);

  assert.deepEqual(
    result.outputs.map((item) => item.name),
    ["product", "count_rows", "sum_amount"],
  );
});

test("creates global aggregations without grouping", () => {
  const { sql } = compile({
    mode: "summary",
    columns: [],
    aggregates: [{ kind: "count_rows" }],
  });

  assert.match(sql, /COUNT\(\*\)/);
  assert.ok(!sql.includes("GROUP BY"));
});

test("generates unique aggregation aliases", () => {
  const result = compile({
    mode: "summary",
    columns: [],
    aggregates: [{ kind: "count_rows" }, { kind: "count_rows" }],
  });

  assert.deepEqual(
    result.outputs.map((item) => item.name),
    ["count_rows", "count_rows_2"],
  );
});

test("sorts by output column position", () => {
  const { sql } = compile({
    sort: {
      outputIndex: 1,
      direction: "desc",
    },
  });

  assert.match(sql, /ORDER BY 2 DESC NULLS LAST/);
});

test("rejects invalid column selections", () => {
  assert.throws(() => compile({ columns: [99] }), /Invalid column selection/);
});

test("rejects duplicate column selections", () => {
  assert.throws(
    () => compile({ columns: [0, 0] }),
    /Duplicate column selection/,
  );
});

test("rejects empty records selections", () => {
  assert.throws(() => compile({ columns: [] }), /Select at least one column/);
});

test("rejects summaries without aggregations", () => {
  assert.throws(
    () => compile({ mode: "summary" }),
    /Add at least one aggregation/,
  );
});

test("rejects aggregations in records mode", () => {
  assert.throws(
    () =>
      compile({
        aggregates: [{ kind: "count_rows" }],
      }),
    /Aggregations require summary mode/,
  );
});

test("rejects invalid filter operators", () => {
  assert.throws(
    () =>
      compile({
        filters: [
          {
            columnIndex: 0,
            operator: "invalid",
            value: "test",
          },
        ],
      }),
    /Invalid filter operator/,
  );
});

test("rejects invalid sort positions", () => {
  assert.throws(
    () =>
      compile({
        sort: {
          outputIndex: 20,
          direction: "asc",
        },
      }),
    /Invalid sorting column/,
  );
});

test("rejects unsafe sorting directions", () => {
  assert.throws(
    () =>
      compile({
        sort: {
          outputIndex: 0,
          direction: "invalid",
        },
      }),
    /Invalid sorting direction/,
  );
});

test("rejects excessive or invalid row limits", () => {
  for (const limit of [0, -1, 1.5, 1001]) {
    assert.throws(() => compile({ limit }), /Row limit must be between/);
  }
});

test("rejects unsafe table identifiers", () => {
  assert.throws(
    () =>
      compileVisualQuery(
        {
          ...binding,
          tableName: "data_sales; DROP TABLE sales",
        },
        createDefaultVisualQuery(binding),
      ),
    /Invalid dataset table name/,
  );
});
