import { getAnalyticsDatabase } from "./engine";
import { importDataset } from "./dataset-import";
import { getDatasetPage } from "./dataset-query";

async function verifyImport(file: File) {
  const dataset = await importDataset(file);

  const database = await getAnalyticsDatabase();
  const connection = await database.connect();

  try {
    const firstPage = await getDatasetPage(dataset, {
      offset: 0,
      limit: 1,
    });

    const secondPage = await getDatasetPage(dataset, {
      offset: 1,
      limit: 1,
    });

    const emptyPage = await getDatasetPage(dataset, {
      offset: 2,
      limit: 1,
    });

    if (
      firstPage.rows.length !== 1 ||
      firstPage.rows[0]?.[0] !== "1" ||
      firstPage.rows[0]?.[1] !== "Keyboard" ||
      !firstPage.hasMore
    ) {
      throw new Error("First dataset page verification failed.");
    }

    if (
      secondPage.rows.length !== 1 ||
      secondPage.rows[0]?.[0] !== "2" ||
      secondPage.rows[0]?.[1] !== "Mouse" ||
      secondPage.hasMore
    ) {
      throw new Error("Second dataset page verification failed.");
    }

    if (emptyPage.rows.length !== 0 || emptyPage.hasMore) {
      throw new Error("Empty dataset page verification failed.");
    }

    const sortedPage = await getDatasetPage(dataset, {
      limit: 1,
      sort: {
        columnIndex: 0,
        direction: "desc",
      },
    });

    if (
      sortedPage.rows.length !== 1 ||
      sortedPage.rows[0]?.[0] !== "2" ||
      sortedPage.rows[0]?.[1] !== "Mouse"
    ) {
      throw new Error("Dataset sorting verification failed.");
    }

    const searchPage = await getDatasetPage(dataset, {
      search: "KEY",
    });

    if (
      searchPage.totalRows !== 1 ||
      searchPage.rows.length !== 1 ||
      searchPage.rows[0]?.[1] !== "Keyboard" ||
      searchPage.hasMore
    ) {
      throw new Error("Dataset search verification failed.");
    }

    const missingPage = await getDatasetPage(dataset, {
      search: "nonexistent-product",
    });

    if (
      missingPage.totalRows !== 0 ||
      missingPage.rows.length !== 0 ||
      missingPage.hasMore
    ) {
      throw new Error("Empty search verification failed.");
    }

    const combinedPage = await getDatasetPage(dataset, {
      search: "e",
      limit: 1,
      sort: {
        columnIndex: 0,
        direction: "desc",
      },
    });

    if (
      combinedPage.totalRows !== 2 ||
      combinedPage.rows[0]?.[1] !== "Mouse" ||
      !combinedPage.hasMore
    ) {
      throw new Error("Search and sorting verification failed.");
    }

    const literalPage = await getDatasetPage(dataset, {
      search: "' OR 1=1 --",
    });

    if (literalPage.totalRows !== 0) {
      throw new Error("Parameterized search verification failed.");
    }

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
