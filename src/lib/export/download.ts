import { validateExportSize, type ExportArtifact } from "./export-format";

export function downloadArtifact(artifact: ExportArtifact): void {
  validateExportSize(artifact.blob);

  const url = URL.createObjectURL(artifact.blob);

  const anchor = document.createElement("a");

  anchor.href = url;
  anchor.download = artifact.filename;
  anchor.style.display = "none";

  try {
    document.body.appendChild(anchor);
    anchor.click();
  } finally {
    anchor.remove();

    window.setTimeout(() => {
      URL.revokeObjectURL(url);
    }, 30_000);
  }
}
