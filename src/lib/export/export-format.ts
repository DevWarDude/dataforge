import type { SqlExecutionResult } from "../analytics/sql-execution";

export const DATASET_EXPORT_FORMATS = ["csv", "json", "parquet"] as const;

export type DatasetExportFormat = (typeof DATASET_EXPORT_FORMATS)[number];

export type ResultExportFormat = "csv" | "json";

export type ExportFormat = DatasetExportFormat | "png";

export type ExportArtifact = {
  filename: string;
  blob: Blob;
};

export const MAX_EXPORT_BYTES = 100 * 1024 * 1024;
export const MAX_EXPORT_CELLS = 5_000_000;

export const EXPORT_MIME_TYPES: Record<ExportFormat, string> = {
  csv: "text/csv;charset=utf-8",
  json: "application/json;charset=utf-8",
  parquet: "application/vnd.apache.parquet",
  png: "image/png",
};

export function createExportFilename(
  name: string,
  format: ExportFormat,
): string {
  if (!["csv", "json", "parquet", "png"].includes(format)) {
    throw new Error("Unsupported export format.");
  }

  const base = name
    .normalize("NFKC")
    .replace(/\.(csv|json|parquet|png)$/i, "")
    .replace(/[<>:"/\\|?*\u0000-\u001f\u007f]/g, "_")
    .replace(/[\u202a-\u202e\u2066-\u2069]/g, "")
    .trim()
    .replace(/^[. ]+|[. ]+$/g, "")
    .slice(0, 100)
    .replace(/[. ]+$/g, "");

  const safeBase = base || "dataforge-export";

  const reserved = /^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(?:\.|$)/i;

  return `${reserved.test(safeBase) ? `_${safeBase}` : safeBase}.${format}`;
}

export function isNumericExportType(type: string): boolean {
  return /^(U?(TINYINT|SMALLINT|INTEGER|BIGINT|HUGEINT)|FLOAT|DOUBLE|REAL|DECIMAL)\b/i.test(
    type,
  );
}

export function protectSpreadsheetText(value: string): string {
  const dangerous =
    /^[\s\u0000-\u001f\u007f]*[-+=@＝＋－＠]|^[\u0000-\u001f\u007f]/u;

  return dangerous.test(value) ? `'${value}` : value;
}

export function encodeCsvField(value: string | null, numeric = false): string {
  if (value === null) {
    return "";
  }

  const validNumber = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i;

  const safeValue =
    numeric && validNumber.test(value) ? value : protectSpreadsheetText(value);

  return `"${safeValue.replaceAll('"', '""')}"`;
}

export function createCsvHeader(columns: readonly string[]): string {
  return columns.map((column) => encodeCsvField(column)).join(",") + "\r\n";
}

export function validateExportSize(blob: Blob): void {
  if (blob.size > MAX_EXPORT_BYTES) {
    throw new Error("The export exceeds the 100 MiB file size limit.");
  }
}

export function createQueryResultExport(
  result: SqlExecutionResult,
  format: ResultExportFormat,
  name = "dataforge-query-results",
): ExportArtifact {
  if (format !== "csv" && format !== "json") {
    throw new Error("Unsupported query result format.");
  }

  let content: string;

  if (format === "csv") {
    const header = createCsvHeader(result.columns.map((column) => column.name));

    const numericColumns = result.columns.map((column) =>
      isNumericExportType(column.type),
    );

    const rows = result.rows.map((row) =>
      row
        .map((value, index) => encodeCsvField(value, numericColumns[index]))
        .join(","),
    );

    content = header + (rows.length > 0 ? `${rows.join("\r\n")}\r\n` : "");
  } else {
    content = JSON.stringify(
      {
        columns: result.columns,
        rows: result.rows,
        rowCount: result.rows.length,
        truncated: result.truncated,
        cellCharacterLimit: result.cellCharacterLimit,
        valueRepresentation: "display strings or null",
      },
      null,
      2,
    );
  }

  const blob = new Blob([content], {
    type: EXPORT_MIME_TYPES[format],
  });

  validateExportSize(blob);

  return {
    filename: createExportFilename(name, format),
    blob,
  };
}
