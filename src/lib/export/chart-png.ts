import type { ChartData, ChartQueryPlan } from "../analytics/chart-query";

import { CHART_COLORS } from "../analytics/chart-colors";

import {
  createExportFilename,
  validateExportSize,
  type ExportArtifact,
} from "./export-format";

type ChartExportRequest = {
  root: HTMLElement;
  title: string;
  sourceName: string;
  plan: ChartQueryPlan;
  data: ChartData;
};

const SVG_STYLE_PROPERTIES = [
  "color",
  "fill",
  "fill-opacity",
  "fill-rule",
  "stroke",
  "stroke-width",
  "stroke-opacity",
  "stroke-dasharray",
  "stroke-dashoffset",
  "stroke-linecap",
  "stroke-linejoin",
  "opacity",
  "font-family",
  "font-size",
  "font-weight",
  "font-style",
  "letter-spacing",
  "text-anchor",
  "dominant-baseline",
  "visibility",
  "display",
] as const;

export function getChartExportNotes(
  plan: ChartQueryPlan,
  data: ChartData,
): string[] {
  const notes: string[] = [];

  if (data.limited) {
    notes.push(
      plan.kind === "scatter"
        ? "Limited subset ordered by X; not a representative sample."
        : `Limited to ${plan.limit} groups.`,
    );
  }

  if (
    (plan.kind === "pie" || plan.kind === "donut") &&
    (data.limited || data.omittedRows > 0)
  ) {
    notes.push("Proportions represent displayed categories only.");
  }

  if (data.omittedRows > 0) {
    notes.push(`Unplottable points omitted: ${data.omittedRows}.`);
  }

  if (data.missingValues > 0) {
    notes.push(`Missing or non-finite values: ${data.missingValues}.`);
  }

  return notes;
}

function fitText(
  context: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string {
  if (context.measureText(text).width <= maxWidth) {
    return text;
  }

  const characters = Array.from(text);

  let low = 0;
  let high = characters.length;

  while (low < high) {
    const middle = Math.ceil((low + high) / 2);

    const candidate = `${characters.slice(0, middle).join("")}…`;

    if (context.measureText(candidate).width <= maxWidth) {
      low = middle;
    } else {
      high = middle - 1;
    }
  }

  return `${characters.slice(0, low).join("")}…`;
}

function serializeChartSvg(
  source: SVGSVGElement,
  width: number,
  height: number,
): Blob {
  if (
    source.querySelector("image, foreignObject, use, script, style, [href]")
  ) {
    throw new Error("The chart contains unsupported SVG resources.");
  }

  const clone = source.cloneNode(true) as SVGSVGElement;

  const originals = [source, ...source.querySelectorAll<SVGElement>("*")];

  const copies = [clone, ...clone.querySelectorAll<SVGElement>("*")];

  for (let index = 0; index < originals.length; index++) {
    const computed = getComputedStyle(originals[index]);
    const copy = copies[index];

    for (const property of SVG_STYLE_PROPERTIES) {
      const value = computed.getPropertyValue(property);

      if (value && !/url\s*\(/i.test(value)) {
        copy.style.setProperty(property, value);
      }
    }
  }

  clone.setAttribute("width", String(width));
  clone.setAttribute("height", String(height));

  clone.style.width = `${width}px`;
  clone.style.height = `${height}px`;

  if (!clone.hasAttribute("viewBox")) {
    clone.setAttribute("viewBox", `0 0 ${width} ${height}`);
  }

  const content = new XMLSerializer().serializeToString(clone);

  return new Blob([content], {
    type: "image/svg+xml;charset=utf-8",
  });
}

async function drawChartSvg(
  context: CanvasRenderingContext2D,
  source: SVGSVGElement,
  sourceWidth: number,
  sourceHeight: number,
  x: number,
  y: number,
  width: number,
  height: number,
): Promise<void> {
  const blob = serializeChartSvg(source, sourceWidth, sourceHeight);

  const url = URL.createObjectURL(blob);

  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new Image();

      element.onload = () => resolve(element);

      element.onerror = () =>
        reject(new Error("Unable to render the chart image."));

      element.src = url;
    });

    context.drawImage(image, x, y, width, height);
  } finally {
    URL.revokeObjectURL(url);
  }
}

function canvasToPng(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) {
        resolve(blob);
      } else {
        reject(new Error("Unable to generate PNG image."));
      }
    }, "image/png");
  });
}

export async function createChartPngExport({
  root,
  title,
  sourceName,
  plan,
  data,
}: ChartExportRequest): Promise<ExportArtifact> {
  const kpi = plan.kind === "kpi";

  const proportional = plan.kind === "pie" || plan.kind === "donut";

  const hasPlottableData =
    !kpi && data.points.some((point) => point.value !== null);

  const svg = hasPlottableData
    ? root.querySelector<SVGSVGElement>("svg.recharts-surface")
    : null;

  if (hasPlottableData && !svg) {
    throw new Error(
      "The chart is not ready. Open the dashboard and try again.",
    );
  }

  const rect = svg?.getBoundingClientRect();

  const sourceWidth = Math.ceil(rect?.width ?? 0);
  const sourceHeight = Math.ceil(rect?.height ?? 0);

  if (svg && (sourceWidth < 100 || sourceHeight < 100)) {
    throw new Error("The chart must be visible before exporting.");
  }

  const padding = 24;
  const headerHeight = 84;

  const width = Math.max(560, Math.min(1280, sourceWidth + padding * 2));

  const innerWidth = width - padding * 2;

  const scale = svg
    ? Math.min(innerWidth / sourceWidth, 520 / sourceHeight)
    : 1;

  const chartWidth = svg ? Math.round(sourceWidth * scale) : innerWidth;

  const chartHeight = svg ? Math.round(sourceHeight * scale) : 132;

  const legend = proportional ? data.points : [];

  const legendRows = Math.ceil(legend.length / 2);
  const notes = getChartExportNotes(plan, data);

  const height =
    headerHeight +
    chartHeight +
    14 +
    (kpi ? 0 : 26) +
    legendRows * 24 +
    notes.length * 20 +
    38;

  const canvas = document.createElement("canvas");

  // Export at twice the logical display resolution.
  canvas.width = width * 2;
  canvas.height = height * 2;

  const context = canvas.getContext("2d");

  if (!context) {
    throw new Error("Canvas rendering is unavailable.");
  }

  context.scale(2, 2);
  context.textBaseline = "top";

  const theme = getComputedStyle(root);

  const mutedElement = root.querySelector(".text-muted-foreground");

  const foreground = theme.color;

  const muted = mutedElement
    ? getComputedStyle(mutedElement).color
    : foreground;

  const background =
    theme.backgroundColor === "rgba(0, 0, 0, 0)"
      ? document.documentElement.classList.contains("dark")
        ? "#111827"
        : "#ffffff"
      : theme.backgroundColor;

  context.fillStyle = background;
  context.fillRect(0, 0, width, height);

  context.fillStyle = foreground;
  context.font = "600 22px system-ui, sans-serif";

  context.fillText(fitText(context, title, innerWidth), padding, 18);

  context.font = "12px system-ui, sans-serif";
  context.fillStyle = muted;

  context.fillText(
    fitText(context, `Source: ${sourceName}`, innerWidth),
    padding,
    48,
  );

  context.save();
  context.globalAlpha = 0.18;
  context.strokeStyle = foreground;

  context.beginPath();
  context.moveTo(padding, 70);
  context.lineTo(width - padding, 70);
  context.stroke();

  context.restore();

  if (svg) {
    await drawChartSvg(
      context,
      svg,
      sourceWidth,
      sourceHeight,
      Math.round((width - chartWidth) / 2),
      headerHeight,
      chartWidth,
      chartHeight,
    );
  } else if (kpi) {
    context.fillStyle = muted;
    context.font = "500 14px system-ui, sans-serif";

    context.fillText(
      fitText(context, plan.metricLabel, innerWidth),
      padding,
      headerHeight + 12,
    );

    context.fillStyle = foreground;
    context.font = "600 42px monospace";

    context.fillText(data.kpi ?? "—", padding, headerHeight + 42, innerWidth);
  } else {
    context.fillStyle = muted;
    context.font = "14px system-ui, sans-serif";

    context.fillText(
      "No plottable data is available.",
      padding,
      headerHeight + 45,
    );
  }

  let y = headerHeight + chartHeight + 14;

  context.fillStyle = muted;
  context.font = "12px system-ui, sans-serif";

  if (!kpi) {
    const caption =
      plan.kind === "scatter"
        ? `X: ${plan.dimensionLabel} · Y: ${plan.metricLabel}`
        : `${plan.metricLabel} by ${plan.dimensionLabel}`;

    context.fillText(fitText(context, caption, innerWidth), padding, y);

    y += 26;
  }

  const legendColumnWidth = innerWidth / 2;

  for (let index = 0; index < legend.length; index++) {
    const point = legend[index];

    const x = padding + (index % 2) * legendColumnWidth;

    const rowY = y + Math.floor(index / 2) * 24;

    context.fillStyle = CHART_COLORS[index % CHART_COLORS.length];

    context.fillRect(x, rowY + 2, 10, 10);

    context.fillStyle = foreground;

    context.fillText(
      fitText(
        context,
        `${point.label}: ${point.rawValue ?? "NULL"}`,
        legendColumnWidth - 24,
      ),
      x + 17,
      rowY,
    );
  }

  y += legendRows * 24;

  context.fillStyle = muted;
  context.font = "11px system-ui, sans-serif";

  for (const note of notes) {
    context.fillText(fitText(context, note, innerWidth), padding, y);

    y += 20;
  }

  context.fillText("DataForge · Local analytics", padding, height - 24);

  const blob = await canvasToPng(canvas);

  validateExportSize(blob);

  return {
    filename: createExportFilename(title, "png"),
    blob,
  };
}
