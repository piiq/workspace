import { categoryValue } from "./data";
import type { FigureAxes } from "./figure-axes";
import type { FigureData } from "./figure-data";
import type { FigureSeries } from "./figure-series";
import { alpha } from "./figure-style";

export function cartesianFigureData(
  source: FigureData,
  series: FigureSeries,
  axes: FigureAxes,
) {
  const { model, rows } = source;
  const {
    field: category,
    labels,
    coordinates: categoryCoordinates,
  } = source.categories;
  const options = model.options!;
  const type = model.chartType;
  const {
    fields,
    horizontal,
    stacked,
    resolvedType,
    isBarType,
    paint,
    stroke,
    style,
    common,
    numbers,
    labelText,
  } = series;
  const { layout, categoryAxis } = axes;
  const data: Record<string, any>[] = [];
  for (const [index, field] of fields.entries()) {
    const s = style(field);
    const seriesType = resolvedType(index, field);
    const values = numbers(field);
    const bar = seriesType === "bar" || seriesType.toLowerCase().includes("column");
    const area = seriesType.toLowerCase().includes("area");
    const trace = {
      ...common(field, index),
      type: bar ? "bar" : "scatter",
      orientation: horizontal ? "h" : "v",
      [horizontal ? "y" : "x"]:
        categoryAxis.type === "category"
          ? categoryCoordinates
          : labels.map((item) =>
              categoryAxis.type === "date"
                ? new Date(item as string | number | Date).toISOString()
                : categoryValue(item),
            ),
      [horizontal ? "x" : "y"]: values,
      text: labelText(field, values),
      ...(bar
        ? {
            marker: {
              color:
                options.distinctBars && fields.length === 1
                  ? rows.map(
                      (_, rowIndex) =>
                        options.palette[rowIndex % options.palette.length],
                    )
                  : alpha(paint(field, index), s?.fillOpacity ?? 1),
              line: {
                color: alpha(stroke(field, index), s?.strokeOpacity ?? 1),
                width: s?.strokeWidth ?? 0,
              },
            },
            offsetgroup: stacked ? "" : String(index),
          }
        : {
            mode: s?.markers ? "lines+markers" : "lines",
            connectgaps: false,
            fill: area
              ? stacked ||
                seriesType === "stackedArea" ||
                seriesType === "normalizedArea"
                ? "tonexty"
                : "tozeroy"
              : "none",
            fillcolor: alpha(paint(field, index), s?.fillOpacity ?? 0.8),
            ...(stacked ||
            seriesType === "stackedArea" ||
            seriesType === "normalizedArea"
              ? {
                  stackgroup: "series",
                  groupnorm: undefined,
                }
              : {}),
            line: {
              ...common(field, index).line,
              color: s?.stroke ?? (area ? stroke(field, index) : paint(field, index)),
            },
          }),
    };
    if (bar && layout.meta?.barWidth !== undefined)
      Object.assign(trace, {
        width: layout.meta.barWidth,
        offset:
          layout.meta.barOffset +
          (stacked
            ? 0
            : fields
                .slice(0, index)
                .filter((field, index) => isBarType(resolvedType(index, field)))
                .length) *
            layout.meta.barStep,
      });
    data.push(trace);
  }

  return data;
}
