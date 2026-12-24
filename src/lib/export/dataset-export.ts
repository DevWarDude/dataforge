import type { Dataset } from "../analytics/dataset-import";

import { getAnalyticsDatabase } from "../analytics/engine";
import { withDatasetMutation } from "../persistence/workspace-session";

import {
  createCsvHeader,
  createExportFilename,
  validateExportSize,
  EXPORT_MIME_TYPES,
  type DatasetExportFormat,
  type ExportArtifact,
} from "./export-format";

import { buildDatasetExportQuery } from "./dataset-export-query";

let exportRunning = false;

async function cleanup(operation: () => Promise<unknown>) {
  try {
    await operation();
  } catch (error) {
    console.warn("Export resource cleanup failed.", error);
  }
}

async function generateDatasetExport(
  dataset: Dataset,
  format: DatasetExportFormat,
): Promise<ExportArtifact> {
  const temporaryFile =
    `export_${crypto.randomUUID().replaceAll("-", "")}.${format}`;

  const sql = buildDatasetExportQuery(
    dataset,
    format,
    temporaryFile,
  );

  const database = await getAnalyticsDatabase();
  const connection = await database.connect();

  try {
    await connection.query(sql);

    const buffer = await database.copyFileToBuffer(
      temporaryFile,
    );

    const parts: BlobPart[] = [];

    if (format === "csv") {
      parts.push(
        createCsvHeader(
          dataset.columns.map((column) => column.name),
        ),
      );
    }

    parts.push(new Uint8Array(buffer).buffer);

    const blob = new Blob(parts, {
      type: EXPORT_MIME_TYPES[format],
    });

    validateExportSize(blob);

    return {
      filename: createExportFilename(dataset.name, format),
      blob,
    };
  } finally {
    await cleanup(() => database.dropFile(temporaryFile));
    await cleanup(() => connection.close());
  }
}

export async function exportDataset(
  dataset: Dataset,
  format: DatasetExportFormat,
): Promise<ExportArtifact> {
  if (exportRunning) {
    throw new Error("Another dataset export is already running.");
  }

  exportRunning = true;

  try {
    return await withDatasetMutation(() =>
      generateDatasetExport(dataset, format),
    );
  } finally {
    exportRunning = false;
  }
}
