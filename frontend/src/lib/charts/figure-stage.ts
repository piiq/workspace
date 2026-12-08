import { categoryText } from "./data";
import type { FigureAxes } from "./figure-axes";
import type { FigureData } from "./figure-data";
import type { FigureSeries } from "./figure-series";
import { font } from "./figure-style";

export function stageFigureData(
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
  const { fields, horizontal, paint, stroke, style, value, common, numbers } = series;
  const { layout } = axes;
  const data: Record<string, any>[] = [];
  const field = fields[0];
  if (field) {
    const s = style(field);
    const values = numbers(field);
    if (type === "funnel")
      data.push({
        ...common(field, 0),
        type: "funnel",
        orientation: horizontal ? "v" : "h",
        [horizontal ? "x" : "y"]: labels.map(categoryText),
        [horizontal ? "y" : "x"]: values,
        textinfo: s?.labels ? "value" : "none",
        textposition: "inside",
        connector: { visible: s?.dropoff, line: { color: paint(field, 0) } },
        marker: {
          color: paint(field, 0),
          line: { color: stroke(field, 0), width: s?.strokeWidth ?? 0 },
        },
      });
    else if (type === "coneFunnel")
      data.push({
        ...common(field, 0),
        type: "funnelarea",
        labels: categoryCoordinates,
        text: labels.map(categoryText),
        hovertext: labels.map(categoryText),
        hovertemplate: "%{hovertext}<br>%{value}<extra></extra>",
        values,
        sort: false,
        textinfo: s?.labels ? "label+value" : "label",
        marker: {
          colors: rows.map(
            (_, index) => options.palette[index % options.palette.length],
          ),
          line: { width: s?.strokeWidth ?? 0 },
        },
        textfont: font(s?.labelFont ?? options.axes.x.font),
      });
    else {
      const positive = values.map((value) => Math.max(0, value ?? 0));
      const sum = positive.reduce((a, b) => a + b, 0) || 1;
      let offset = 0;
      for (const [index, row] of rows.entries()) {
        const from = offset / sum;
        const to = (offset + positive[index]) / sum;
        offset += positive[index];
        const left = 1 - to;
        const right = to;
        data.push({
          ...common(field, 0),
          type: "scatter",
          mode: s?.stageLabels ? "lines+text" : "lines",
          x: [
            0.5 - from / 2,
            0.5 + from / 2,
            0.5 + to / 2,
            0.5 - to / 2,
            0.5 - from / 2,
          ],
          y: [from, from, to, to, from],
          fill: "toself",
          fillcolor: options.palette[index % options.palette.length],
          line: {
            color: options.palette[index % options.palette.length],
            width: 1,
          },
          text: s?.labels ? [String(values[index])] : undefined,
          name: categoryText(row[category]),
          showlegend: false,
          customdata: Array(5).fill({ row, index, field }),
        });
      }
      layout.xaxis = { visible: false, range: [0, 1] };
      layout.yaxis = { visible: false, range: [1, 0] };
    }
  }

  return data;
}
