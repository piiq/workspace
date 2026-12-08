import { categoryText } from "./data";
import type { FigureAxes } from "./figure-axes";
import type { FigureData } from "./figure-data";
import type { FigureSeries } from "./figure-series";

export function pieFigureData(
  source: FigureData,
  series: FigureSeries,
  _axes: FigureAxes,
) {
  const { model, rows } = source;
  const { labels, coordinates: categoryCoordinates } = source.categories;
  const options = model.options!;
  const type = model.chartType;
  const { fields, title, style, value, common } = series;
  const data: Record<string, any>[] = [];
  for (const [fieldIndex, field] of (type === "pie"
    ? fields.slice(0, 1)
    : fields
  ).entries()) {
    const s = style(field);
    const values = rows.map((row, index) =>
      options.hiddenItems.includes(`${field}:${index}`)
        ? 0
        : Math.max(0, value(row, field) ?? 0),
    );
    const gap = fields.length > 1 ? fieldIndex / (fields.length * 2) : 0;
    data.push({
      ...common(field, fieldIndex),
      type: "pie",
      labels: categoryCoordinates,
      text: labels.map(categoryText),
      hovertext: labels.map(categoryText),
      hovertemplate: "%{hovertext}<br>%{value}<extra></extra>",
      values,
      sort: false,
      direction: "clockwise",
      rotation: 0,
      hole: type === "donut" ? (s?.innerRadius ?? 0.7) : 0,
      marker: {
        colors: rows.map((_, index) => options.palette[index % options.palette.length]),
        line: { color: options.background, width: s?.sectorSpacing ?? 0 },
      },
      textinfo: s?.sectorLabels ? "value" : s?.calloutLabels ? "text" : "none",
      textposition: s?.sectorLabels ? "inside" : "outside",
      domain: { x: [gap, 1 - gap], y: [gap, 1 - gap] },
      showlegend: options.legend.enabled,
      ...(type === "donut" && fields.length > 1
        ? { title: { text: title(field), position: "top center" } }
        : {}),
    });
  }

  return data;
}
