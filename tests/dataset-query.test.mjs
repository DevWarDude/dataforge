import assert from "node:assert/strict";
import test from "node:test";

import {
  buildDatasetPageQuery,
  DEFAULT_PAGE_SIZE,
  MAX_PAGE_SIZE,
} from "../src/lib/analytics/dataset-query.ts";

const dataset = {
  tableName: `dataset_${"a".repeat(32)}`,
  columns: [
    { name: "id", type: "INTEGER", nullable: false },
    { name: "product", type: "VARCHAR", nullable: true },
  ],
};

test("uses default pagination", () => {
  const result = buildDatasetPageQuery(dataset);

  assert.equal(result.offset, 0);
  assert.equal(result.limit, DEFAULT_PAGE_SIZE);
  assert.ok(result.sql.includes("LIMIT 100"));
  assert.ok(result.sql.includes("OFFSET 0"));
});

test("supports custom pagination", () => {
  const result = buildDatasetPageQuery(dataset, {
    offset: 200,
    limit: 50,
  });

  assert.equal(result.offset, 200);
  assert.equal(result.limit, 50);
  assert.ok(result.sql.includes("LIMIT 50"));
  assert.ok(result.sql.includes("OFFSET 200"));
});

test("rejects invalid offsets", () => {
  for (const offset of [-1, 1.5, NaN, Infinity, "0; DROP TABLE x"]) {
    assert.throws(
      () => buildDatasetPageQuery(dataset, { offset }),
      /Invalid dataset offset/,
    );
  }
});

test("rejects invalid page sizes", () => {
  for (const limit of [0, -1, 1.5, NaN, MAX_PAGE_SIZE + 1]) {
    assert.throws(
      () => buildDatasetPageQuery(dataset, { limit }),
      /Invalid dataset page size/,
    );
  }

  assert.equal(
    buildDatasetPageQuery(dataset, {
      limit: MAX_PAGE_SIZE,
    }).limit,
    MAX_PAGE_SIZE,
  );
});

test("rejects invalid table names", () => {
  assert.throws(
    () =>
      buildDatasetPageQuery({
        ...dataset,
        tableName: 'sales"; DROP TABLE sales; --',
      }),
    /Invalid dataset table name/,
  );
});

test("escapes special characters in column names", () => {
  const result = buildDatasetPageQuery({
    ...dataset,
    columns: [
      {
        name: 'customer "name"',
        type: "VARCHAR",
        nullable: true,
      },
    ],
  });

  assert.ok(
    result.sql.includes(
      'CAST(data_source."customer ""name""" AS VARCHAR) AS "column_0"',
    ),
  );
});

test("rejects datasets without columns", () => {
  assert.throws(
    () => buildDatasetPageQuery({ ...dataset, columns: [] }),
    /Dataset has no columns/,
  );
});

test("supports ascending sorting", () => {
  const result = buildDatasetPageQuery(dataset, {
    sort: {
      columnIndex: 0,
      direction: "asc",
    },
  });

  assert.ok(result.sql.includes('ORDER BY data_source."id" ASC NULLS LAST'));
});

test("supports descending sorting", () => {
  const result = buildDatasetPageQuery(dataset, {
    sort: {
      columnIndex: 1,
      direction: "desc",
    },
  });

  assert.ok(
    result.sql.includes('ORDER BY data_source."product" DESC NULLS LAST'),
  );
});

test("rejects invalid sort columns", () => {
  for (const columnIndex of [-1, 2, 1.5, NaN, "0"]) {
    assert.throws(
      () =>
        buildDatasetPageQuery(dataset, {
          sort: {
            columnIndex,
            direction: "asc",
          },
        }),
      /Invalid sort column/,
    );
  }
});

test("rejects invalid sort directions", () => {
  for (const direction of ["invalid", "ASC", "DESC; DROP TABLE x"]) {
    assert.throws(
      () =>
        buildDatasetPageQuery(dataset, {
          sort: {
            columnIndex: 0,
            direction,
          },
        }),
      /Invalid sort direction/,
    );
  }
});

test("applies sorting before pagination", () => {
  const result = buildDatasetPageQuery(dataset, {
    offset: 100,
    limit: 50,
    sort: {
      columnIndex: 0,
      direction: "desc",
    },
  });

  assert.ok(result.sql.indexOf("ORDER BY") < result.sql.indexOf("LIMIT"));

  assert.ok(result.sql.includes("row_number() OVER () ASC"));

  assert.ok(result.sql.includes("LIMIT 50"));
  assert.ok(result.sql.includes("OFFSET 100"));
});

test("ignores empty search terms", () => {
  const result = buildDatasetPageQuery(dataset, {
    search: "   ",
  });

  assert.equal(result.countSql, null);
  assert.deepEqual(result.parameters, []);
  assert.ok(!result.sql.includes("WHERE"));
});

test("builds parameterized search across columns", () => {
  const result = buildDatasetPageQuery(dataset, {
    search: "  Keyboard  ",
  });

  assert.deepEqual(result.parameters, ["Keyboard", "Keyboard"]);

  assert.ok(result.sql.includes("WHERE"));
  assert.ok(result.sql.includes("contains("));
  assert.ok(result.countSql.includes("COUNT(*)"));
  assert.ok(!result.sql.includes("Keyboard"));
});

test("keeps search values separate from SQL", () => {
  const search = "' OR 1=1 --";

  const result = buildDatasetPageQuery(dataset, {
    search,
  });

  assert.ok(!result.sql.includes(search));
  assert.ok(!result.countSql.includes(search));
  assert.deepEqual(result.parameters, [search, search]);
});

test("rejects invalid search values", () => {
  for (const search of [42, null, "a".repeat(201), "\0"]) {
    assert.throws(
      () => buildDatasetPageQuery(dataset, { search }),
      /Invalid dataset search/,
    );
  }
});

test("combines search, sorting and pagination", () => {
  const result = buildDatasetPageQuery(dataset, {
    search: "Mouse",
    offset: 100,
    limit: 50,
    sort: {
      columnIndex: 0,
      direction: "desc",
    },
  });

  assert.ok(result.sql.indexOf("WHERE") < result.sql.indexOf("ORDER BY"));

  assert.ok(result.sql.indexOf("ORDER BY") < result.sql.indexOf("LIMIT"));

  assert.ok(result.sql.includes("LIMIT 50"));
  assert.ok(result.sql.includes("OFFSET 100"));
});
