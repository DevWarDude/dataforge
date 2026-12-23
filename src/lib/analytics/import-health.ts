import { getAnalyticsDatabase } from "./engine";
import { importDataset } from "./dataset-import";

async function verifyImport(file: File) {
  const dataset = await importDataset(file);

  const database = await getAnalyticsDatabase();
  const connection = await database.connect();

  try {
    if (dataset.rowCount !== 2) {
      throw new Error(`${file.name}: unexpected row count.`);
    }

    if (dataset.columnCount !== 2) {
      throw new Error(`${file.name}: unexpected column count.`);
    }

    const result = await connection.query(`
      SELECT product
      FROM "${dataset.tableName}"
      ORDER BY id
    `);

    if (result.getChild("product")?.get(0) !== "Keyboard") {
      throw new Error(`${file.name}: unexpected imported value.`);
    }

    return {
      format: dataset.format,
      rows: dataset.rowCount,
      columns: dataset.columnCount,
    };
  } finally {
    try {
      await connection.query(`
        DROP TABLE IF EXISTS "${dataset.tableName}"
      `);
    } finally {
      await connection.close();
    }
  }
}

async function createParquetFixture(): Promise<File> {
  const database = await getAnalyticsDatabase();
  const connection = await database.connect();

  const path = `fixture_${crypto.randomUUID()}.parquet`;
  let created = false;

  try {
    await connection.query(`
      COPY (
        SELECT *
        FROM (
          VALUES
            (1, 'Keyboard'),
            (2, 'Mouse')
        ) AS products(id, product)
      )
      TO '${path}' (FORMAT PARQUET)
    `);

    created = true;

    const bytes = await database.copyFileToBuffer(path);

    return new File([new Uint8Array(bytes)], "products.parquet");
  } finally {
    try {
      if (created) {
        await database.dropFile(path);
      }
    } finally {
      await connection.close();
    }
  }
}

export async function checkDatasetImport() {
  const csv = new File(["id,product\n1,Keyboard\n2,Mouse\n"], "products.csv", {
    type: "text/csv",
  });

  const json = new File(
    [
      JSON.stringify([
        { id: 1, product: "Keyboard" },
        { id: 2, product: "Mouse" },
      ]),
    ],
    "products.json",
    { type: "application/json" },
  );

  const csvResult = await verifyImport(csv);
  const jsonResult = await verifyImport(json);

  const parquet = await createParquetFixture();
  const parquetResult = await verifyImport(parquet);

  return [csvResult, jsonResult, parquetResult];
}
