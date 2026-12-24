"use client";

import {
  Area,
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import type { ChartData, ChartQueryPlan } from "@/lib/analytics/chart-query";

const COLORS = [
  "#6366f1",
  "#0d9488",
  "#d97706",
  "#8b5cf6",
  "#0284c7",
  "#e11d48",
  "#65a30d",
  "#9333ea",
  "#0891b2",
  "#ea580c",
  "#db2777",
  "#64748b",
];

const AXIS_TICK = {
  fill: "var(--muted-foreground)",
  fontSize: 11,
};

const TOOLTIP_STYLE = {
  backgroundColor: "var(--card)",
  color: "var(--foreground)",
  border: "1px solid var(--border)",
  borderRadius: 8,
  fontSize: 12,
};

const compactNumber = new Intl.NumberFormat("en-NG", {
  notation: "compact",
  maximumFractionDigits: 2,
});

function shortenLabel(value: unknown) {
  const text = String(value);

  return text.length > 15 ? `${text.slice(0, 14)}…` : text;
}

export function ChartVisualization({
  title,
  plan,
  data,
}: {
  title: string;
  plan: ChartQueryPlan;
  data: ChartData;
}) {
  if (plan.kind === "kpi") {
    return (
      <div className="flex min-h-64 flex-col justify-center gap-3 p-6">
        <p className="text-xs font-medium text-muted-foreground">
          {plan.metricLabel}
        </p>

        <p
          title={data.kpi ?? "NULL"}
          className="break-all font-mono text-3xl font-semibold tracking-tight sm:text-4xl"
        >
          {data.kpi ?? "—"}
        </p>

        <p className="text-xs text-muted-foreground">
          {data.kpi === null
            ? "No available numeric result"
            : "Calculated across the source dataset"}
        </p>
      </div>
    );
  }

  if (
    data.points.length === 0 ||
    data.points.every((point) => point.value === null)
  ) {
    return (
      <div
        role="status"
        className="grid min-h-64 place-items-center p-6 text-center text-sm text-muted-foreground"
      >
        No plottable data is available for this chart.
      </div>
    );
  }

  const proportional = plan.kind === "pie" || plan.kind === "donut";

  if (proportional) {
    const points = data.points.map((point, index) => ({
      ...point,
      fill: COLORS[index % COLORS.length],
    }));

    return (
      <div className="min-w-0 space-y-3 p-4">
        <div className="h-56 min-w-0">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart title={title} accessibilityLayer>
              <Pie
                data={points}
                dataKey="value"
                nameKey="label"
                cx="50%"
                cy="50%"
                outerRadius="86%"
                innerRadius={plan.kind === "donut" ? "58%" : 0}
                paddingAngle={2}
                stroke="var(--card)"
                strokeWidth={2}
                isAnimationActive={false}
              />

              <Tooltip
                contentStyle={TOOLTIP_STYLE}
                itemStyle={{
                  color: "var(--foreground)",
                }}
              />
            </PieChart>
          </ResponsiveContainer>
        </div>

        <div className="grid grid-cols-2 gap-x-4 gap-y-2">
          {points.map((point, index) => (
            <div
              key={index}
              className="flex min-w-0 items-center gap-2 text-xs"
            >
              <span
                aria-hidden="true"
                className="size-2.5 shrink-0 rounded-sm"
                style={{ backgroundColor: point.fill }}
              />

              <span
                title={point.label}
                className="min-w-0 flex-1 truncate text-muted-foreground"
              >
                {point.label}
              </span>

              <span className="font-mono">
                {compactNumber.format(point.value ?? 0)}
              </span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (plan.kind === "scatter") {
    return (
      <div className="min-w-0 p-4">
        <div className="h-64 min-w-0">
          <ResponsiveContainer width="100%" height="100%">
            <ScatterChart
              title={title}
              accessibilityLayer
              margin={{
                top: 12,
                right: 12,
                bottom: 8,
                left: 0,
              }}
            >
              <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" />

              <XAxis
                type="number"
                dataKey="x"
                name={plan.dimensionLabel}
                domain={["auto", "auto"]}
                tick={AXIS_TICK}
                tickFormatter={(value) => compactNumber.format(Number(value))}
              />

              <YAxis
                type="number"
                dataKey="value"
                name={plan.metricLabel}
                domain={["auto", "auto"]}
                tick={AXIS_TICK}
                width={60}
                tickFormatter={(value) => compactNumber.format(Number(value))}
              />

              <Tooltip
                contentStyle={TOOLTIP_STYLE}
                itemStyle={{
                  color: "var(--foreground)",
                }}
              />

              <Scatter
                data={data.points}
                name={plan.metricLabel}
                fill="var(--primary)"
                fillOpacity={0.75}
                isAnimationActive={false}
              />
            </ScatterChart>
          </ResponsiveContainer>
        </div>

        <p className="text-center text-[11px] text-muted-foreground">
          X: {plan.dimensionLabel} · Y: {plan.metricLabel}
        </p>
      </div>
    );
  }

  return (
    <div className="min-w-0 p-4">
      <div className="h-64 min-w-0">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart
            data={data.points}
            title={title}
            accessibilityLayer
            margin={{
              top: 12,
              right: 12,
              bottom: 8,
              left: 0,
            }}
          >
            <CartesianGrid
              vertical={false}
              stroke="var(--border)"
              strokeDasharray="3 3"
            />

            <XAxis
              dataKey="label"
              tick={AXIS_TICK}
              tickFormatter={shortenLabel}
              minTickGap={18}
              axisLine={false}
              tickLine={false}
            />

            <YAxis
              tick={AXIS_TICK}
              width={60}
              axisLine={false}
              tickLine={false}
              tickFormatter={(value) => compactNumber.format(Number(value))}
            />

            <ReferenceLine y={0} stroke="var(--border)" />

            <Tooltip
              contentStyle={TOOLTIP_STYLE}
              itemStyle={{
                color: "var(--foreground)",
              }}
            />

            {plan.kind === "bar" && (
              <Bar
                dataKey="value"
                name={plan.metricLabel}
                fill="var(--primary)"
                maxBarSize={56}
                radius={[4, 4, 0, 0]}
                isAnimationActive={false}
              />
            )}

            {plan.kind === "line" && (
              <Line
                type="linear"
                dataKey="value"
                name={plan.metricLabel}
                stroke="var(--primary)"
                strokeWidth={2}
                dot={data.points.length <= 20}
                connectNulls={false}
                isAnimationActive={false}
              />
            )}

            {plan.kind === "area" && (
              <Area
                type="linear"
                dataKey="value"
                name={plan.metricLabel}
                stroke="var(--primary)"
                strokeWidth={2}
                fill="var(--primary)"
                fillOpacity={0.12}
                connectNulls={false}
                isAnimationActive={false}
              />
            )}
          </ComposedChart>
        </ResponsiveContainer>
      </div>

      <p className="text-center text-[11px] text-muted-foreground">
        {plan.metricLabel} by {plan.dimensionLabel}
      </p>
    </div>
  );
}
