import { categoryText } from "./data";
import type { FigureAxes } from "./figure-axes";
import type { FigureData } from "./figure-data";
import type { FigureSeries } from "./figure-series";
import { chartAxisText, niceNumericDomain } from "./layout";

export function scatterFigureData(
  source: FigureData,
  series: FigureSeries,
  axes: FigureAxes,
) {
  const { model, rows } = source;
  const { labels } = source.categories;
  const options = model.options!;
  const type = model.chartType;
  const { fields, style, value, common, numbers } = series;
  const { layout, reserveAxis } = axes;
  const data: Record<string, any>[] = [];
  const paired = model.paired !== false;
  const stride = type === "bubble" ? 3 : 2;
  const definitions: { x: string; y: string; size?: string }[] = [];
  if (paired) {
    for (
      let index = 0;
      index + (type === "bubble" ? 2 : 1) < fields.length;
      index += stride
    )
      definitions.push({
        x: fields[index],
        y: fields[index + 1],
        size: type === "bubble" ? fields[index + 2] : undefined,
      });
  } else {
    for (
      let index = 1;
      index + (type === "bubble" ? 1 : 0) < fields.length;
      index += type === "bubble" ? 2 : 1
    )
      definitions.push({
        x: fields[0],
        y: fields[index],
        size: type === "bubble" ? fields[index + 1] : undefined,
      });
  }
  for (const [index, definition] of definitions.entries()) {
    const { x, y, size } = definition;
    const s = style(y);
    const sizes = size ? rows.map((row) => value(row, size) ?? 0) : undefined;
    const minSize = Math.min(...(sizes ?? [0]));
    const maxSize = Math.max(...(sizes ?? [1]));
    data.push({
      ...common(y, index),
      type: "scatter",
      mode: "markers",
      x: numbers(x),
      y: numbers(y),
      text: s?.labels ? labels.map(categoryText) : undefined,
      customdata: rows.map((row, index) => ({
        row,
        index,
        field: y,
        xField: x,
        sizeField: size,
      })),
      marker: {
        ...common(y, index).marker,
        size: sizes
          ? sizes.map(
              (value) =>
                (s?.markerSize ?? 7) +
                ((value - minSize) / (maxSize - minSize || 1)) *
                  ((s?.markerMaxSize ?? 30) - (s?.markerSize ?? 7)),
            )
          : (s?.markerSize ?? 7),
      },
      xaxis: "x",
      yaxis: "y",
    });
  }
  for (const direction of ["x", "y"] as const) {
    const settings = options.axes[direction];
    const target = layout[`${direction}axis`];
    const domain = niceNumericDomain(
      definitions.flatMap(
        (definition) =>
          rows
            .map((row) => value(row, definition[direction]))
            .filter((item) => item !== null) as number[],
      ),
      false,
      5,
      settings.min,
      settings.max,
    );
    Object.assign(target, {
      autorange: false,
      automargin: false,
      range: settings.reverse ? [domain.max, domain.min] : [domain.min, domain.max],
      tickmode: "array",
      tickvals: domain.ticks,
      ticktext: domain.ticks.map((value) => chartAxisText(value, settings)),
    });
    reserveAxis(
      direction,
      settings,
      domain.ticks.map((value) => chartAxisText(value, settings)),
      target,
    );
  }

  return data;
}
