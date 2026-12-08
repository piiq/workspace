import type { FigureAxes } from "./figure-axes";
import type { FigureData } from "./figure-data";
import type { FigureSeries } from "./figure-series";
import { finite } from "./figure-style";
import { chartAxisText, niceNumericDomain } from "./layout";
import { automaticNumericViewport } from "./scene-auto-zoom";

export function finishFigureLayout(
  source: FigureData,
  series: FigureSeries,
  axes: FigureAxes,
  data: Record<string, any>[],
  size: { width: number; height: number },
) {
  const { model, rows } = source;
  const {
    labels,
    grouped: groupedCategory,
    domainLabels: categoryDomainLabels,
  } = source.categories;
  const options = model.options!;
  const type = model.chartType;
  const { fields, horizontal, normalized, style } = series;
  const { layout, ordinaryCartesian, axisReservations, reserveAxis } = axes;
  const polar = [
    "radarLine",
    "radarArea",
    "radialColumn",
    "radialBar",
    "nightingale",
  ].includes(type);
  const hierarchy = ["treemap", "sunburst"].includes(type);
  const pie = ["pie", "donut"].includes(type);
  const xy = ["scatter", "bubble"].includes(type);
  const stage = ["funnel", "coneFunnel", "pyramid"].includes(type);
  if (
    !ordinaryCartesian &&
    !layout.yaxis2 &&
    fields.some((field) => style(field)?.secondaryAxis)
  )
    layout.yaxis2 = {
      ...layout.yaxis,
      overlaying: "y",
      side: "right",
      showgrid: false,
    };
  if (normalized) {
    const target = horizontal ? "xaxis" : "yaxis";
    layout[target].ticksuffix = "%";
  }
  layout.meta = {
    ...(layout.meta ?? {}),
    ...(groupedCategory
      ? { groupedCategory: { labels: categoryDomainLabels, horizontal } }
      : {}),
    workspaceDomains: Object.fromEntries(
      ["xaxis", "yaxis"].flatMap((key) => {
        const axis = layout[key];
        const domain = axis?.range?.map((value) =>
          axis.type === "date" ? +new Date(value) : Number(value),
        );
        return domain?.length === 2 && domain.every(Number.isFinite)
          ? [[key, [Math.min(...domain), Math.max(...domain)]]]
          : [];
      }),
    ),
  };
  if (options.navigator.enabled && !polar && !pie && !hierarchy && !stage) {
    layout.margin.b +=
      options.navigator.height + 10 + (options.navigator.miniChart ? 17 : 0);
    if (options.navigator.min > 0 || options.navigator.max < 1) {
      const categoryScale = layout.xaxis.type === "category";
      const values = xy
        ? (rows
            .map((row) => finite(row[fields[0]]))
            .filter((value) => value !== null) as number[])
        : [];
      const minimum = categoryScale ? -0.5 : values.length ? Math.min(...values) : 0;
      const maximum = categoryScale
        ? categoryDomainLabels.length - 0.5
        : values.length
          ? Math.max(...values)
          : labels.length - 1;
      layout.xaxis.range = [
        minimum + (maximum - minimum) * options.navigator.min,
        minimum + (maximum - minimum) * options.navigator.max,
      ];
      layout.xaxis.autorange = false;
    }
  }
  for (const [key, values] of [
    ["xaxis", options.zoom.rangeX],
    ["yaxis", options.zoom.rangeY],
  ] as const) {
    const axis = layout[key];
    if (!axis || !values || values.length !== 2) continue;
    const previousRange = axis.range?.map((value) =>
      axis.type === "date" ? +new Date(value) : Number(value),
    );
    const reversed = previousRange?.[0] > previousRange?.[1];
    axis.range = values.map((value) =>
      axis.type === "date" ? new Date(Number(value)).toISOString() : Number(value),
    );
    if (reversed) axis.range.reverse();
    axis.autorange = false;
  }
  if (
    (ordinaryCartesian || xy || type === "histogram") &&
    !horizontal &&
    options.zoom.enabled &&
    !options.zoom.rangeY
  ) {
    const fullX = layout.meta.workspaceDomains.xaxis as [number, number] | undefined;
    const view = layout.xaxis.range
      ?.map((value) =>
        layout.xaxis.type === "date" ? +new Date(value) : Number(value),
      )
      .sort((a, b) => a - b) as [number, number] | undefined;
    if (fullX && view) {
      const byAxis = new Map<string, Map<number, number[]>>();
      const stacks = new Map<string, number>();
      let bandwidth = 0;
      for (const trace of data) {
        if (trace.visible === "legendonly" || !["bar", "scatter"].includes(trace.type))
          continue;
        const key = `yaxis${String(trace.yaxis ?? "y").slice(1)}`;
        const samples = byAxis.get(key) ?? new Map<number, number[]>();
        byAxis.set(key, samples);
        const bar = trace.type === "bar";
        const area = trace.fill && trace.fill !== "none";
        if (bar)
          bandwidth = Math.max(
            bandwidth,
            layout.xaxis.type === "category"
              ? 0.7
              : (layout.meta.categoryInterval ??
                  Math.max(
                    0,
                    ...(Array.isArray(trace.width) ? trace.width : [trace.width ?? 0]),
                  )),
          );
        for (const [index, raw] of (trace.y ?? []).entries()) {
          const value = finite(raw);
          const x =
            layout.xaxis.type === "date"
              ? +new Date(trace.x[index])
              : Number(trace.x[index]);
          if (value === null || !Number.isFinite(x)) continue;
          const values = samples.get(x) ?? [];
          samples.set(x, values);
          if (trace.stackgroup || (bar && layout.barmode === "relative")) {
            const stack = `${key}:${trace.stackgroup ?? "bar"}:${index}:${bar ? Math.sign(value) : "signed"}`;
            const before = stacks.get(stack) ?? 0;
            const after = before + value;
            stacks.set(stack, after);
            values.push(after);
            if (bar || area) values.push(before);
          } else {
            values.push(value);
            if (bar || area) values.push(0);
          }
        }
      }
      for (const [key, samples] of byAxis) {
        const target = layout[key];
        const domain = target?.range?.map(Number).sort((a, b) => a - b) as
          | [number, number]
          | undefined;
        if (!domain) continue;
        const viewport = automaticNumericViewport(
          [...samples.keys()],
          [...samples.values()],
          fullX,
          domain,
          view,
          bandwidth,
        );
        if (!viewport) continue;
        const settings = {
          ...options.axes.y,
          position: target.side ?? options.axes.y.position,
        };
        const ticks = niceNumericDomain(
          viewport,
          false,
          5,
          viewport[0],
          viewport[1],
          model.profile === "stock"
            ? Math.max(
                2,
                Math.floor((size.height - layout.margin.t - layout.margin.b) / 50) + 1,
              )
            : undefined,
        );
        const labels = ticks.ticks.map((value) => chartAxisText(value, settings));
        Object.assign(target, {
          range: settings.reverse ? [viewport[1], viewport[0]] : viewport,
          tickvals: ticks.ticks,
          ticktext: labels,
          autorange: false,
        });
        const reservation = axisReservations.get(target);
        if (reservation) layout.margin[reservation.side] -= reservation.space;
        reserveAxis("y", settings, labels, target);
      }
    }
  }
  if (polar || pie || hierarchy || stage) {
    delete layout.xaxis;
    delete layout.yaxis;
    if (type === "pyramid") {
      layout.xaxis = { visible: false, range: [0, 1] };
      layout.yaxis = { visible: false, range: [1, 0] };
    }
  }
}
