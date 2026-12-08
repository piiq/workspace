import { categoryText } from "./data";
import type { FigureAxes } from "./figure-axes";
import type { FigureData } from "./figure-data";
import type { FigureSeries } from "./figure-series";
import { font } from "./figure-style";
import { hierarchyColors } from "./theme-colors";
import type { ChartModel } from "./types";

export function hierarchyFigureData(
  source: FigureData,
  series: FigureSeries,
  _axes: FigureAxes,
) {
  const { model, rows } = source;
  const { field: category, labels } = source.categories;
  const options = model.options!;
  const type = model.chartType;
  const { fields, style, value } = series;
  const data: Record<string, any>[] = [];
  const field = fields[0];
  const colorField = fields[1];
  const dims = model.categories ?? [category];
  const ids: string[] = [];
  const parents: string[] = [];
  const names: string[] = [];
  const values: number[] = [];
  const colors: (number | string)[] = [];
  const seen = new Map<string, number>();
  for (const row of rows) {
    let parent = "";
    for (const [depth, dimension] of dims.entries()) {
      const name = categoryText(row[dimension]);
      const id = `${parent}/${encodeURIComponent(name)}`;
      if (!seen.has(id)) {
        seen.set(id, ids.length);
        ids.push(id);
        parents.push(parent);
        names.push(name);
        values.push(0);
        colors.push(
          colorField
            ? (value(row, colorField) ?? 0)
            : options.palette[ids.length % options.palette.length],
        );
      }
      values[seen.get(id)!] += Math.max(0, value(row, field) ?? 1);
      parent = id;
    }
  }
  data.push({
    type,
    ids,
    parents,
    labels: names,
    values,
    branchvalues: "total",
    sort: false,
    textinfo: style(field)?.labels ? "label" : "none",
    textfont: font(style(field)?.labelFont ?? options.axes.x.font),
    marker: {
      colors,
      colorscale: [
        [0, hierarchyColors.heatmap[0]],
        [0.5, hierarchyColors.heatmap[1]],
        [1, hierarchyColors.heatmap[2]],
      ],
      reversescale: options.gradientLegend.reverse,
      showscale: !!colorField && options.gradientLegend.enabled,
      colorbar: colorbar(model),
    },
    pathbar: { visible: false },
    tiling: { pad: 1, packing: "squarify" },
    leaf: { opacity: 1 },
    hovertemplate: "%{label}<br>%{value}<extra></extra>",
  });

  return data;
}

export function heatmapFigureData(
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
  const { fields, title, style, value } = series;
  const { layout, categoryLabel } = axes;
  const data: Record<string, any>[] = [];
  const categories = categoryCoordinates;
  const z = rows.map((row) => fields.map((field) => value(row, field)));
  data.push({
    type: "heatmap",
    x: fields.map(title),
    y: categories,
    z,
    colorscale: [
      [0, hierarchyColors.heatmap[0]],
      [0.5, hierarchyColors.heatmap[1]],
      [1, hierarchyColors.heatmap[2]],
    ],
    reversescale: options.gradientLegend.reverse,
    showscale: options.gradientLegend.enabled,
    colorbar: colorbar(model),
    xgap: 1,
    ygap: 1,
    texttemplate: style(fields[0])?.labels ? "%{z}" : undefined,
    textfont: font(style(fields[0])?.labelFont ?? options.axes.x.font),
    hoverongaps: false,
    customdata: rows.map((row, index) =>
      fields.map((field) => ({ row, index, field })),
    ),
  });
  Object.assign(layout.yaxis, {
    type: "category",
    categoryorder: "array",
    categoryarray: categories,
    tickmode: "array",
    tickvals: categories,
    ticktext: labels.map((value, index) => categoryLabel(value, index)),
    autorange: false,
    range: options.axes.y.reverse
      ? [-0.5, rows.length - 0.5]
      : [rows.length - 0.5, -0.5],
  });

  return data;
}

function colorbar(model: ChartModel) {
  const legend = model.options!.gradientLegend;
  const vertical = ["left", "right"].includes(legend.position);
  return {
    orientation: vertical ? "v" : "h",
    thickness: legend.thickness,
    lenmode: "pixels",
    len: legend.length,
    tickfont: font(legend.font),
    outlinewidth: 0,
    x: legend.position === "left" ? -0.1 : legend.position === "right" ? 1.02 : 0.5,
    y: legend.position === "top" ? 1.1 : legend.position === "bottom" ? -0.15 : 0.5,
    xanchor: vertical ? "left" : "center",
    yanchor: vertical ? "middle" : "top",
    reversescale: legend.reverse,
  };
}
