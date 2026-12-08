import { categoryText } from "./data";
import type { FigureAxes } from "./figure-axes";
import type { FigureData } from "./figure-data";
import type { FigureSeries } from "./figure-series";
import { alpha, font } from "./figure-style";

export function polarFigureData(
  source: FigureData,
  series: FigureSeries,
  axes: FigureAxes,
) {
  const { model, rows } = source;
  const { labels } = source.categories;
  const options = model.options!;
  const type = model.chartType;
  const { fields, stacked, paint, stroke, style, value, common, numbers } = series;
  const { layout } = axes;
  const data: Record<string, any>[] = [];
  const theta = labels.map((_, index) => (index / labels.length) * 360);
  layout.polar = {
    gridshape: options.polarShape === "circle" ? "circular" : "linear",
    bgcolor: layout.plot_bgcolor,
    angularaxis: {
      type: "linear",
      tickmode: "array",
      tickvals: theta,
      ticktext: labels.map(categoryText),
      tickfont: font(options.axes.x.font),
      gridcolor: layout.xaxis.gridcolor,
      showgrid: options.axes.x.grid,
      direction: "clockwise",
      rotation: 90,
    },
    radialaxis: {
      tickfont: font(options.axes.y.font),
      gridcolor: layout.yaxis.gridcolor,
      showgrid: true,
      range:
        options.axes.y.min !== undefined || options.axes.y.max !== undefined
          ? [options.axes.y.min, options.axes.y.max]
          : undefined,
      angle: 90,
    },
    hole: options.polarInnerRadius,
  };
  if (type === "radialBar") {
    layout.polar.angularaxis = {
      ...layout.polar.angularaxis,
      type: "linear",
      rotation: 90,
      direction: "clockwise",
    };
    layout.polar.radialaxis = {
      ...layout.polar.radialaxis,
      type: "linear",
      showticklabels: false,
    };
    const maximum = Math.max(
      1,
      ...rows.map((row) =>
        fields.reduce((sum, field) => sum + Math.abs(value(row, field) ?? 0), 0),
      ),
    );
    for (const [index, field] of fields.entries())
      for (const [rowIndex, row] of rows.entries()) {
        const raw = value(row, field);
        if (raw === null) continue;
        const start = stacked
          ? fields.slice(0, index).reduce((sum, key) => sum + (value(row, key) ?? 0), 0)
          : 0;
        const inner =
          options.polarInnerRadius +
          ((rowIndex + (stacked ? 0 : index / fields.length)) / rows.length) *
            (1 - options.polarInnerRadius);
        const outer =
          inner +
          ((1 - options.polarInnerRadius) / rows.length) *
            (stacked ? 1 : 1 / fields.length) *
            0.8;
        const angles = Array.from(
          {
            length: Math.max(3, Math.ceil((Math.abs(raw) / maximum) * 180)),
          },
          (_, point) =>
            ((start +
              (raw * point) /
                (Math.max(3, Math.ceil((Math.abs(raw) / maximum) * 180)) - 1)) /
              maximum) *
            360,
        );
        data.push({
          ...common(field, index),
          type: "scatterpolar",
          theta: [...angles, ...angles.toReversed()],
          r: [...angles.map(() => outer), ...angles.map(() => inner)],
          mode: "lines",
          fill: "toself",
          fillcolor: paint(field, index),
          line: {
            color: stroke(field, index),
            width: style(field)?.strokeWidth ?? 0,
          },
          showlegend: rowIndex === 0,
          hoveron: "fills",
          customdata: angles.map(() => ({ row, index: rowIndex, field })),
        });
      }
  } else
    for (const [index, field] of fields.entries()) {
      const s = style(field);
      const radar = type === "radarLine" || type === "radarArea";
      const values = numbers(field);
      data.push({
        ...common(field, index),
        type: radar ? "scatterpolar" : "barpolar",
        theta: radar ? [...theta, theta[0]] : theta,
        r: radar ? [...values, values[0]] : values,
        mode: s?.markers ? "lines+markers" : "lines",
        fill: type === "radarArea" ? "toself" : "none",
        fillcolor: alpha(paint(field, index), s?.fillOpacity ?? 0.7),
        marker: {
          ...common(field, index).marker,
          color: paint(field, index),
        },
        ...(radar
          ? {}
          : {
              width: (360 / Math.max(1, theta.length)) * (1 - 0.2),
              offsetgroup: String(index),
              base: stacked
                ? rows.map((row) =>
                    fields
                      .slice(0, index)
                      .reduce((sum, key) => sum + (value(row, key) ?? 0), 0),
                  )
                : 0,
            }),
        text: s?.labels ? values : undefined,
      });
    }

  return data;
}
