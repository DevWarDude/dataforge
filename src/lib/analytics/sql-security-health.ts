import { importDataset, type Dataset } from "./dataset-import";

import { getAnalyticsDatabase } from "./engine";
import { executeSql } from "./sql-execution";

import {
  getSqlDatasetBindings,
  quoteSqlIdentifier,
  SQL_MAX_ROWS,
} from "./sql-query";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) {
    throw new Error(message);
  }
}

async function expectDenied(
  action: () => Promise<unknown>,
  pattern: RegExp,
  label: string,
) {
  try {
    await action();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);

    assert(pattern.test(message), `${label}: unexpected error: ${message}`);

    return;
  }

  throw new Error(`${label}: operation was not rejected.`);
}

export async function checkSqlSecurity() {
  const checks: string[] = [];

  let dataset: Dataset | undefined;

  try {
    const basic = await executeSql("SELECT 42 AS answer, NULL AS missing", []);

    assert(
      basic.rows[0]?.[0] === "42" && basic.rows[0]?.[1] === null,
      "Basic SQL execution failed.",
    );

    checks.push("Basic SQL execution and NULL handling");

    dataset = await importDataset(
      new File(
        ["id,product,amount\n" + "1,Keyboard,100\n" + "2,Mouse,50\n"],
        "sql-probe.csv",
        { type: "text/csv" },
      ),
    );

    const [binding] = getSqlDatasetBindings([dataset]);

    const table = quoteSqlIdentifier(binding.tableName);

    const aggregate = await executeSql(
      `
        WITH totals AS (
          SELECT SUM(amount) AS total
          FROM ${table}
        )
        SELECT total FROM totals
      `,
      [dataset],
    );

    assert(aggregate.rows[0]?.[0] === "150", "Dataset aggregation failed.");

    checks.push("Dataset snapshots and CTE aggregation");

    const joined = await executeSql(
      `
        SELECT a.product, b.amount
        FROM ${table} a
        JOIN ${table} b ON a.id = b.id
        ORDER BY a.id
      `,
      [dataset],
    );

    assert(
      joined.rows.length === 2 &&
        joined.rows[0]?.[0] === "Keyboard" &&
        joined.rows[1]?.[1] === "50",
      "SQL join verification failed.",
    );

    checks.push("SQL joins and sorting");

    const limited = await executeSql("SELECT * FROM range(2000)", []);

    assert(
      limited.rows.length === SQL_MAX_ROWS && limited.truncated,
      "Result limiting failed.",
    );

    checks.push("Bounded query results");

    await expectDenied(
      () => executeSql("SELECT 1; SELECT 2;", []),
      /single.*select|single.*statement/i,
      "Multiple statements",
    );

    checks.push("Multiple statements blocked");

    await expectDenied(
      () => executeSql(`DROP TABLE ${table}`, dataset ? [dataset] : []),
      /single.*select|single.*statement/i,
      "Table modification",
    );

    checks.push("Dataset modification blocked");

    await expectDenied(
      () =>
        executeSql(
          `
          SELECT *
          FROM read_csv_auto('https://example.invalid/probe.csv')
        `,
          [],
        ),
      /permission|external access|file system.*disabled/i,
      "External access",
    );

    checks.push("External file access blocked");

    const settings = await executeSql(
      `
        SELECT
          current_setting('enable_external_access'),
          current_setting('lock_configuration'),
          current_setting('autoload_known_extensions')
      `,
      [],
    );

    assert(
      settings.rows[0]?.[0] === "false" &&
        settings.rows[0]?.[1] === "true" &&
        settings.rows[0]?.[2] === "false",
      "SQL security settings are not enforced.",
    );

    checks.push("Security configuration enforced");

    const controller = new AbortController();

    controller.abort();

    await expectDenied(
      () => executeSql("SELECT 42", [], controller.signal),
      /cancelled/i,
      "Query cancellation",
    );

    checks.push("Cancellation signal handled");

    const database = await getAnalyticsDatabase();
    const connection = await database.connect();

    try {
      const original = await connection.query(`
        SELECT COUNT(*) AS row_count
        FROM ${quoteSqlIdentifier(dataset.tableName)}
      `);

      assert(
        Number(original.getChild("row_count")?.get(0)) === 2,
        "Original dataset was modified.",
      );
    } finally {
      await connection.close();
    }

    checks.push("Original dataset integrity");

    return checks;
  } finally {
    if (dataset) {
      const database = await getAnalyticsDatabase();
      const connection = await database.connect();

      try {
        await connection.query(`
          DROP TABLE IF EXISTS
          ${quoteSqlIdentifier(dataset.tableName)}
        `);
      } finally {
        await connection.close();
      }
    }
  }
}
