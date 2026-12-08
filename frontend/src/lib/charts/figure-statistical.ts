import { categoryText, categoryValue, statistics } from "./data";
import type { FigureAxes } from "./figure-axes";
import type { FigureData } from "./figure-data";
import type { FigureSeries } from "./figure-series";
import { alpha, finite } from "./figure-style";
import { chartAxisText, niceNumericDomain } from "./layout";
import { chartPalette, seriesColors } from "./theme-colors";

export function resolveHistogramBins(source: unknown[], requestedCount = 0) {
  const values = source.map(finite).filter((value) => value !== null) as number[];
  if (!values.length) return [];
  const low = Math.min(...values);
  const high = Math.max(...values);
  const count = requestedCount || 10;
  const approximate = (high - low) / count || 1;
  const power = 10 ** Math.floor(Math.log10(approximate));
  const step =
    [1, 2, 5, 10].reduce(
      (best, factor) =>
        Math.abs(Math.ceil((high - low) / (factor * power)) - count) <
        Math.abs(Math.ceil((high - low) / (best * power)) - count)
          ? factor
          : best,
      1,
    ) * power;
  const start = requestedCount
    ? Math.floor(Math.floor(low) / power) * power
    : (Math.ceil(low / step) - 1) * step;
  const size = requestedCount ? (high - Math.floor(low)) / count || 1 : step;
  const length =
    requestedCount || Math.round((Math.floor(high / step) * step - start) / step) + 1;
  let precision = 10;
  let magnitude = size;
  while (magnitude > 0 && magnitude < 1) {
    precision *= 10;
    magnitude *= 10;
  }
  const bins = Array.from({ length }, (_, index) => ({
    min: requestedCount
      ? Math.round((start + index * size) * precision) / precision
      : start + index * size,
    max: requestedCount
      ? Math.round((start + (index + 1) * size) * precision) / precision
      : start + (index + 1) * size,
    count: 0,
  }));
  bins[bins.length - 1].max = Math.max(bins[bins.length - 1].max, high);
  for (const value of values) {
    const bin = bins.find(
      (bin, index) =>
        value >= bin.min &&
        (value < bin.max || (index === bins.length - 1 && value <= bin.max)),
    );
    if (bin) bin.count++;
  }
  return bins;
}

export function histogramFigureData(
  source: FigureData,
  series: FigureSeries,
  axes: FigureAxes,
) {
  const { model } = source;
  const { labels } = source.categories;
  const options = model.options!;
  const type = model.chartType;
  const { fields, paint, stroke, style, value, common, numbers } = series;
  const { layout, reserveAxis } = axes;
  const data: Record<string, any>[] = [];
  const field = fields[0];
  if (field) {
    const bins = resolveHistogramBins(numbers(field), options.histogramBins);
    const occupied = bins.filter((bin) => bin.count);
    for (const direction of ["x", "y"] as const) {
      const settings = options.axes[direction];
      const target = layout[`${direction}axis`];
      const domain = niceNumericDomain(
        direction === "x"
          ? bins.flatMap((bin) => [bin.min, bin.max])
          : occupied.map((bin) => bin.count),
        true,
        5,
        settings.min,
        settings.max,
      );
      Object.assign(target, {
        type: "linear",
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
    data.push({
      ...common(field, 0),
      type: "bar",
      x: occupied.map((bin) => (bin.min + bin.max) / 2),
      y: occupied.map((bin) => bin.count),
      width: occupied.map((bin) => bin.max - bin.min),
      text: style(field)?.labels ? occupied.map((bin) => String(bin.count)) : undefined,
      meta: { workspaceHistogram: true },
      customdata: occupied.map((bin) => ({
        field,
        row: { [field]: bin.count },
        min: bin.min,
        max: bin.max,
      })),
      marker: {
        color: paint(field, 0),
        line: {
          color: stroke(field, 0),
          width: style(field)?.strokeWidth ?? 0,
        },
      },
    });
  }

  return data;
}

export function rangeFigureData(
  source: FigureData,
  series: FigureSeries,
  axes: FigureAxes,
) {
  const { model, rows } = source;
  const { field: category, labels } = source.categories;
  const options = model.options!;
  const type = model.chartType;
  const { fields, horizontal, title, paint, stroke, style, common } = series;
  const { categoryAxis } = axes;
  const data: Record<string, any>[] = [];
  for (const [index, field] of fields.entries()) {
    const groups = statistics(rows, category, field);
    const x = groups.map((group) => categoryValue(group.category));
    const s = style(field);
    if (categoryAxis.type === "category")
      Object.assign(categoryAxis, {
        categoryarray: x,
        tickvals: x,
        ticktext: groups.map((group) => categoryText(group.category)),
      });
    if (type === "rangeArea") {
      for (const [bound, fill] of [
        ["min", false],
        ["max", true],
      ] as const)
        data.push({
          ...common(field, index),
          type: "scatter",
          mode: s?.markers ? "lines+markers" : "lines",
          x,
          y: groups.map((group) => group[bound]),
          name: title(field),
          legendgroup: field,
          showlegend: fill && options.legend.enabled,
          fill: fill ? "tonexty" : "none",
          fillcolor: alpha(paint(field, index), s?.fillOpacity ?? 0.7),
          customdata: groups.map((group) => ({ row: group.row, field })),
          line: { color: stroke(field, index), width: s?.strokeWidth ?? 1 },
        });
    } else if (type === "rangeBar") {
      data.push({
        ...common(field, index),
        type: "bar",
        orientation: horizontal ? "h" : "v",
        [horizontal ? "y" : "x"]: x,
        [horizontal ? "x" : "y"]: groups.map((group) => group.max - group.min),
        base: groups.map((group) => group.min),
        marker: {
          color: paint(field, index),
          line: { color: stroke(field, index), width: s?.strokeWidth ?? 0 },
        },
        customdata: groups.map((group) => ({
          row: group.row,
          field,
          min: group.min,
          max: group.max,
        })),
        hovertemplate: `%{customdata.min} – %{customdata.max}<extra>${title(field)}</extra>`,
        text: s?.labels
          ? groups.map((group) => `${group.min} – ${group.max}`)
          : undefined,
      });
    } else
      data.push({
        ...common(field, index),
        type: "box",
        orientation: horizontal ? "h" : "v",
        [horizontal ? "y" : "x"]: x,
        q1: groups.map((group) => group.q1),
        median: groups.map((group) => group.median),
        q3: groups.map((group) => group.q3),
        lowerfence: groups.map((group) => group.min),
        upperfence: groups.map((group) => group.max),
        boxpoints: false,
        fillcolor: alpha(paint(field, index), 0.3),
        whiskerwidth: s?.capRatio ?? 0.5,
        line: { color: stroke(field, index), width: s?.strokeWidth ?? 2 },
        customdata: groups.map((group) => ({ row: group.row, field })),
      });
  }

  return data;
}

export function waterfallFigureData(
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
  const { fields, horizontal, common, numbers, labelText } = series;
  const { categoryAxis } = axes;
  const data: Record<string, any>[] = [];
  const field = fields[0];
  if (field)
    data.push({
      ...common(field, 0),
      type: "waterfall",
      orientation: horizontal ? "h" : "v",
      [horizontal ? "y" : "x"]:
        categoryAxis.type === "category"
          ? categoryCoordinates
          : labels.map((item) =>
              categoryAxis.type === "date"
                ? new Date(item as string | number | Date).toISOString()
                : categoryValue(item),
            ),
      [horizontal ? "x" : "y"]: numbers(field),
      measure: rows.map(() => "relative"),
      connector: { line: { color: seriesColors.waterfallConnector, width: 2 } },
      increasing: { marker: { color: options.palette[0] } },
      decreasing: { marker: { color: options.palette[1] ?? chartPalette[1] } },
      text: labelText(field, numbers(field)),
      showlegend: false,
    });

  return data;
}
