import { alpha, finite, font, markerSymbol } from "./figure-style";
import { columnLabel } from "./model";
import type { ChartColumn, ChartModel, ChartRow, SeriesOptions } from "./types";

export function prepareFigureSeries(
  model: ChartModel,
  rows: ChartRow[],
  columns: ChartColumn[],
) {
  const options = model.options!;
  const type = model.chartType;
  const fields = model.series ?? [];
  const seriesAxis = new Map<string, string>();
  const resolvedType = (index: number, field = fields[index]) =>
    model.seriesChartTypes?.find((item) => item.colId === field)?.chartType ??
    options.series[field]?.type ??
    (type === "columnLineCombo"
      ? index < Math.ceil(fields.length / 2)
        ? "bar"
        : "line"
      : type === "areaColumnCombo"
        ? index < Math.ceil(fields.length / 2)
          ? "stackedArea"
          : "bar"
        : type === "customCombo"
          ? "line"
          : type.includes("Column") || type.includes("Bar")
            ? "bar"
            : type.toLowerCase().includes("area")
              ? "area"
              : "line");
  const isBarType = (value: string) =>
    value === "bar" || value.toLowerCase().includes("column");

  const horizontal = options.direction === "horizontal";
  const normalized = options.grouping === "normalized";
  const stacked = options.grouping !== "grouped";
  const title = (field: string) =>
    (fields.length === 1 ? model.seriesContext : undefined) ??
    columnLabel(columns, field);
  const paint = (field: string, index: number) =>
    options.series[field]?.fill ?? options.palette[index % options.palette.length];
  const stroke = (field: string, index: number) =>
    options.series[field]?.stroke ??
    options.strokes[index % options.strokes.length] ??
    paint(field, index);
  const style = (field: string) => options.series[field];
  const value = (row: ChartRow, field: string) => finite(row[field]);
  const common = (field: string, index: number) => {
    const s = style(field);
    return {
      name: (s as SeriesOptions & { name?: string })?.name ?? title(field),
      visible: s?.visible === false ? "legendonly" : true,
      customdata: rows.map((row, index) => ({ row, index, field })),
      hoverinfo: "none",
      marker: {
        color: alpha(paint(field, index), s?.fillOpacity ?? 1),
        line: {
          color: alpha(stroke(field, index), s?.strokeOpacity ?? 1),
          width: s?.markerStrokeWidth ?? 1,
        },
        symbol: markerSymbol(s?.markerShape ?? "circle"),
        size: s?.markerSize ?? 7,
      },
      line: {
        color: alpha(s?.stroke ?? paint(field, index), s?.strokeOpacity ?? 1),
        width: s?.strokeWidth ?? 2,
        dash:
          s?.lineDashLength === undefined
            ? (s?.lineDash ?? "solid")
            : `${s.lineDashLength}px,${s.lineDashLength}px`,
        shape: s?.lineTension ? "spline" : "linear",
        smoothing: s?.lineTension ?? 0,
      },
      opacity: 1,
      textfont: s ? font(s.labelFont) : undefined,
      textposition: "none",
      cliponaxis: true,
      ...(seriesAxis.has(field)
        ? { yaxis: seriesAxis.get(field) }
        : s?.secondaryAxis
          ? horizontal
            ? { xaxis: "x2" }
            : { yaxis: "y2" }
          : {}),
    };
  };
  const totals = rows.map((row) =>
    fields.reduce((sum, field) => sum + Math.max(0, Number(row[field]) || 0), 0),
  );
  const negativeTotals = rows.map((row) =>
    fields.reduce((sum, field) => sum + Math.max(0, -(Number(row[field]) || 0)), 0),
  );
  const normalizationTotals = rows.map((row, index) => {
    if (!["normalizedLine", "normalizedArea"].includes(type))
      return Math.max(totals[index], negativeTotals[index]) || 1;
    let sum = 0;
    return (
      Math.max(
        ...(type === "normalizedArea"
          ? fields.map((field) => Math.abs(value(row, field) ?? 0))
          : []),
        ...fields.map((field) => Math.abs((sum += value(row, field) ?? 0))),
      ) || 1
    );
  });
  const numbers = (field: string) =>
    rows.map((row, index) => {
      const raw = value(row, field);
      return raw === null
        ? null
        : normalized
          ? (raw / normalizationTotals[index]) * 100
          : raw;
    });
  const labelText = (field: string, values: (number | null)[]) =>
    style(field)?.labels
      ? values.map((value) =>
          value == null
            ? ""
            : value.toLocaleString("en-US", { maximumFractionDigits: 2 }),
        )
      : undefined;
  return {
    fields,
    horizontal,
    normalized,
    stacked,
    resolvedType,
    isBarType,
    title,
    paint,
    stroke,
    style,
    value,
    common,
    numbers,
    labelText,
    axisAssignments: seriesAxis,
  };
}
export type FigureSeries = ReturnType<typeof prepareFigureSeries>;
