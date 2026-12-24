export type DatasetIdentity = {
  id: string;
  importedAt: string;
  derivedFrom?: string;
  sqlAlias?: string;
};

const UUID_PATTERN =
  /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;

export function getDatasetTableName(id: string): string {
  if (typeof id !== "string" || !UUID_PATTERN.test(id)) {
    throw new Error("Invalid dataset identity.");
  }

  return `dataset_${id.replaceAll("-", "")}`;
}

export function resolveDatasetIdentity(
  identity?: DatasetIdentity,
): DatasetIdentity {
  const resolved: DatasetIdentity = identity ?? {
    id: crypto.randomUUID(),
    importedAt: new Date().toISOString(),
  };

  getDatasetTableName(resolved.id);

  if (
    typeof resolved.importedAt !== "string" ||
    !Number.isFinite(Date.parse(resolved.importedAt)) ||
    new Date(resolved.importedAt).toISOString() !== resolved.importedAt
  ) {
    throw new Error("Invalid dataset import date.");
  }

  if (resolved.derivedFrom !== undefined) {
    getDatasetTableName(resolved.derivedFrom);

    if (resolved.derivedFrom === resolved.id) {
      throw new Error("A dataset cannot derive from itself.");
    }
  }

  if (
    resolved.sqlAlias !== undefined &&
    (typeof resolved.sqlAlias !== "string" ||
      resolved.sqlAlias.length > 80 ||
      !/^data_[a-z0-9_]+$/.test(resolved.sqlAlias))
  ) {
    throw new Error("Invalid saved SQL alias.");
  }

  return {
    sqlAlias: resolved.sqlAlias,
    id: resolved.id,
    importedAt: resolved.importedAt,
    derivedFrom: resolved.derivedFrom,
  };
}
