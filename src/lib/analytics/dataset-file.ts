export class DatasetFileValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DatasetFileValidationError";
  }
}

export const MAX_DATASET_FILE_SIZE_BYTES = 50 * 1024 * 1024;

export type DatasetFormat = "csv" | "json" | "parquet";

export type DatasetFileMetadata = {
  name: string;
  format: DatasetFormat;
  sizeBytes: number;
};

export function validateDatasetFile(
  file: Pick<File, "name" | "size">,
): DatasetFileMetadata {
  const extensionIndex = file.name.lastIndexOf(".");

  const extension =
    extensionIndex > 0 ? file.name.slice(extensionIndex + 1).toLowerCase() : "";

  if (extension !== "csv" && extension !== "json" && extension !== "parquet") {
    throw new DatasetFileValidationError(
      "Unsupported file format. Choose a CSV, JSON or Parquet file.",
    );
  }

  if (file.size === 0) {
    throw new DatasetFileValidationError("The selected file is empty.");
  }

  if (file.size > MAX_DATASET_FILE_SIZE_BYTES) {
    throw new DatasetFileValidationError(
      "The selected file exceeds the 50 MiB limit.",
    );
  }

  return {
    name: file.name,
    format: extension,
    sizeBytes: file.size,
  };
}
