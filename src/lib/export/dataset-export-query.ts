import type { Dataset } from "../analytics/dataset-import";

import { getDatasetTableName } from "../analytics/dataset-identity";

import { quoteSqlIdentifier, quoteSqlString } from "../analytics/sql-query";

import {
  DATASET_EXPORT_FORMATS,
  MAX_EXPORT_CELLS,
  isNumericExportType,
  type DatasetExportFormat,
} from "./export-format";

const FORMULA_PATTERN = String.raw`^[[:space:][:cntrl:]\p{Z}\x{FEFF}]*[-+=@＝＋－＠]|^[[:cntrl:]]`;

export function buildDatasetExportQuery(
  dataset: Dataset,
  format: DatasetExportFormat,
  temporaryFile: string,
): string {
  if (!DATASET_EXPORT_FORMATS.includes(format)) {
    throw new Error("Unsupported dataset export format.");
  }

  const expectedTable = getDatasetTableName(dataset.id);

  if (dataset.tableName !== expectedTable) {
    throw new Error("Invalid dataset export source.");
  }

  if (
    !Number.isSafeInteger(dataset.rowCount) ||
    dataset.rowCount < 0 ||
    dataset.columnCount < 1 ||
    dataset.columnCount !== dataset.columns.length
  ) {
    throw new Error("Invalid dataset metadata.");
  }

  const cells = dataset.rowCount * dataset.columnCount;

  if (!Number.isSafeInteger(cells) || cells > MAX_EXPORT_CELLS) {
    throw new Error(
      "Exports currently support datasets with up to 5 million cells.",
    );
  }

  if (
    !/^export_[a-f0-9]{32}\.(csv|json|parquet)$/.test(temporaryFile) ||
    !temporaryFile.endsWith(`.${format}`)
  ) {
    throw new Error("Invalid export file path.");
  }

  const table = quoteSqlIdentifier(dataset.tableName);

  const file = quoteSqlString(temporaryFile);

  if (format === "parquet") {
    return `
      COPY (SELECT * FROM ${table})
      TO ${file}
      (FORMAT PARQUET)
    `;
  }

  if (format === "json") {
    return `
      COPY (SELECT * FROM ${table})
      TO ${file}
      (FORMAT JSON, ARRAY true)
    `;
  }

  const projections = dataset.columns.map((column) => {
    const identifier = `src.${quoteSqlIdentifier(column.name)}`;

    if (isNumericExportType(column.type)) {
      return identifier;
    }

    const text = `CAST(${identifier} AS VARCHAR)`;

    return `
        CASE
          WHEN regexp_matches(
            ${text},
            ${quoteSqlString(FORMULA_PATTERN)}
          )
          THEN chr(39) || ${text}
          ELSE ${text}
        END
      `;
  });

  return `
    COPY (
      SELECT ${projections.join(",\n")}
      FROM ${table} AS src
    )
    TO ${file}
    (FORMAT CSV, HEADER false)
  `;
}
