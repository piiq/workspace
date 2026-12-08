import { cloneDeep } from "lodash";
import { createChartFigure } from "./figure";
import { niceNumericDomain, niceTimeDomain } from "./layout";
import { columnLabel, normalizeModel } from "./model";
import {
  paintFor,
  sceneCategoryLabel,
  sceneText,
  type ChartScene,
} from "./scene";
import {
  statisticalGroups,
  styledRectNode,
  waterfallItemStyle,
} from "./scene-cartesian";
import { createSpecializedScene } from "./specialized";
import type { ChartColumn, ChartModel, ChartRow } from "./types";

export function miniatureModel(
  model: ChartModel,
  rows: ChartRow[],
  columns: ChartColumn[],
) {
  const source = model.options!,
    mini = normalizeModel(
      { ...model, options: undefined, chartOptions: undefined },
      columns,
      rows,
      source.background === "#ffffff" ? "light" : "dark",
    ),
    options = mini.options!;
  options.themeParams = cloneDeep(source.themeParams);
  options.palette = [...source.palette];
  options.strokes = [...source.strokes];
  options.backgroundVisible = false;
  options.navigator.enabled =
    options.zoom.enabled =
    options.animation.enabled =
      false;
  options.navigator.min = 0;
  options.navigator.max = 1;
  options.legend.enabled = options.gradientLegend.enabled = false;
  options.title.enabled = options.subtitle.enabled = false;
  options.padding = { top: 0, right: 0, bottom: 0, left: 0 };
  options.tooltip = false;
  for (const [direction, axis] of Object.entries(options.axes)) {
    const sourceAxis = source.axes[direction as "x" | "y"];
    axis.min = sourceAxis.min;
    axis.max = sourceAxis.max;
    axis.type = sourceAxis.type;
    axis.reverse =
      direction === "y" ||
      !["rangeBar", "rangeArea", "boxPlot", "waterfall"].includes(
        model.chartType,
      )
        ? sourceAxis.reverse
        : false;
    axis.titleEnabled =
      axis.grid =
      axis.line =
      axis.ticks =
      axis.crosshair =
        false;
    axis.enabled = direction === "x" && !model.groupedCategory;
    axis.rotation = 0;
    axis.autoRotate = false;
    axis.labelSpacing = 5;
    axis.font = {
      fontFamily: String(
        source.themeParams.fontFamily ?? "Verdana, sans-serif",
      ),
      fontSize: 10,
      fontWeight: (source.themeParams.fontWeight as string | number) ?? 400,
      color: String(
        source.themeParams.textColor ??
          (source.background === "#ffffff" ? "#181d1f" : "#fff"),
      ),
    };
  }
  for (const [index, field] of (mini.series ?? []).entries()) {
    const defaults = options.series[field],
      style = { ...defaults, ...cloneDeep(source.series[field]) };
    if (
      ["line", "stackedLine", "normalizedLine"].includes(model.chartType) ||
      (model.chartType === "columnLineCombo" && index > 0) ||
      model.seriesChartTypes?.find((series) => series.colId === field)
        ?.chartType === "line"
    )
      Object.assign(
        style,
        Object.fromEntries(
          [
            "fill",
            "fillOpacity",
            "shadow",
            "dashLength",
            "dashOffset",
            "strokeWidth",
          ].map((key) => [key, defaults[key as keyof typeof defaults]]),
        ),
      );
    options.series[field] = style;
    style.visible = true;
    style.labels = style.markers = false;
    for (const item of Object.values(style.items ?? {})) item.labels = false;
    style.fill ??= options.palette[index % options.palette.length];
    style.stroke ??= options.strokes[index % options.strokes.length];
  }
  return mini;
}

export function miniatureFigure(
  model: ChartModel,
  rows: ChartRow[],
  columns: ChartColumn[],
  width: number,
  height: number,
) {
  const mini = miniatureModel(model, rows, columns),
    labelHeight = model.groupedCategory ? 0 : 17,
    figure = createChartFigure(rows, mini, columns, {
      width,
      height: height + labelHeight,
    }),
    layout = figure.layout,
    traces = figure.data as Record<string, any>[];
  layout.margin = { t: 0, r: 0, b: labelHeight, l: 0 };
  for (const [key, axis] of Object.entries(layout))
    if (/^[xy]axis\d*$/.test(key) && axis && typeof axis === "object") {
      Object.assign(axis, {
        showgrid: false,
        showline: false,
        zeroline: false,
        ticks: "",
        title: undefined,
        automargin: false,
        showticklabels: key === "xaxis" && !!labelHeight,
        tickangle: 0,
        tickfont: {
          family: mini.options!.axes.x.font.fontFamily,
          size: 10,
          color: mini.options!.axes.x.font.color,
        },
        fixedrange: true,
      });
    }
  for (const trace of traces) delete trace.yaxis;
  delete layout.yaxis2;
  const finite = (values: unknown[]) =>
    values
      .filter(
        (value) =>
          value !== null &&
          value !== undefined &&
          value !== "" &&
          Number.isFinite(Number(value)),
      )
      .map(Number);
  const setDomain = (key: string, values: number[], zero = false) => {
    if (!values.length) return;
    let min = zero ? 0 : Infinity,
      max = zero ? 0 : -Infinity;
    for (const value of values) {
      min = Math.min(min, value);
      max = Math.max(max, value);
    }
    const bounds = mini.options!.axes[key === "xaxis" ? "x" : "y"];
    min = bounds.min === undefined ? min : Number(bounds.min);
    max = bounds.max === undefined ? max : Number(bounds.max);
    if (min === max) {
      const delta = min === 0 ? 1 : Math.abs(min) * 0.01;
      min -= min === 0 ? 0 : delta;
      max += delta;
    }
    Object.assign(layout[key], {
      range: bounds.reverse ? [max, min] : [min, max],
      autorange: false,
    });
  };
  const values = traces.flatMap((trace) => finite(trace.y ?? [])),
    includeZero = traces.some(
      (trace) =>
        trace.type === "bar" || trace.fill === "tozeroy" || trace.stackgroup,
    );
  if (
    traces.some((trace) => trace.stackgroup) ||
    ["stackedColumn", "normalizedColumn"].includes(model.chartType)
  ) {
    const totals = rows.flatMap((row) => {
      const values = finite((mini.series ?? []).map((field) => row[field]));
      return [
        values.reduce((sum, value) => sum + Math.max(0, value), 0),
        values.reduce((sum, value) => sum + Math.min(0, value), 0),
      ];
    });
    setDomain(
      "yaxis",
      model.chartType.startsWith("normalized")
        ? [-100, 100].filter((value) => value > 0 || totals.some((v) => v < 0))
        : totals,
      true,
    );
  } else setDomain("yaxis", values, includeZero);
  if (["scatter", "bubble"].includes(model.chartType))
    setDomain(
      "xaxis",
      traces.flatMap((trace) => finite(trace.x ?? [])),
    );
  if (mini.options!.axes.x.type === "time")
    setDomain(
      "xaxis",
      traces
        .flatMap((trace) =>
          (trace.x ?? []).map((value: unknown) =>
            value instanceof Date
              ? +value
              : typeof value === "number"
                ? value
                : Date.parse(String(value)),
          ),
        )
        .filter(Number.isFinite),
    );
  if (model.chartType === "histogram") {
    const edges = traces
      .flatMap((trace) =>
        (trace.x ?? []).flatMap((value: number, index: number) => {
          const width = Array.isArray(trace.width)
            ? trace.width[index]
            : trace.width;
          return [
            Number(value) - Number(width) / 2,
            Number(value) + Number(width) / 2,
          ];
        }),
      )
      .filter(Number.isFinite);
    setDomain("xaxis", edges);
  }
  return figure;
}

export function miniatureScene(
  model: ChartModel,
  rows: ChartRow[],
  columns: ChartColumn[],
  width: number,
  height: number,
): ChartScene | undefined {
  const mini = miniatureModel(model, rows, columns),
    options = mini.options!,
    labelHeight = model.groupedCategory ? 0 : 17;
  if (model.options!.direction === "horizontal") {
    return {
      width,
      height: height + labelHeight,
      plot: { x: 0, y: 0, width, height },
      nodes: [],
      marks: [],
    };
  }
  if (
    model.options!.axes.x.type === "time" &&
    ["rangeArea", "rangeBar", "boxPlot"].includes(model.chartType) &&
    rows.length &&
    rows.every((row) => typeof row[model.category!] === "string")
  )
    return {
      width,
      height: height + labelHeight,
      plot: { x: 0, y: 0, width, height },
      nodes: [],
      marks: [],
      domains: { x: [] },
    };
  if (model.chartType === "heatmap") {
    const scene: ChartScene = {
        width,
        height: height + labelHeight,
        plot: { x: 0, y: 0, width, height },
        nodes: [],
        marks: [],
      },
      fields = mini.series ?? [],
      labels = [...new Set(fields.map((field) => columnLabel(columns, field)))],
      cellWidth = width / Math.max(1, labels.length),
      cellHeight = height / Math.max(1, rows.length);
    for (const [index, row] of rows.entries())
      for (const field of fields) {
        const x = Math.floor(
            labels.indexOf(columnLabel(columns, field)) * cellWidth,
          ),
          y = Math.floor(index * cellHeight),
          right = Math.floor(x + cellWidth),
          bottom = Math.floor(y + cellHeight),
          style = options.series[field];
        scene.nodes.push({
          kind: "path",
          d: `M${x},${y}H${right}V${bottom}H${x}Z`,
          paint: {
            fill:
              row[field] == null || !Number.isFinite(Number(row[field]))
                ? "transparent"
                : "black",
            stroke: style.stroke,
            strokeWidth: style.strokeWidth,
            strokeOpacity: style.strokeOpacity,
            fillOpacity: style.fillOpacity,
          },
          clip: scene.plot,
        });
      }
    if (labelHeight)
      for (const [index, label] of labels.entries())
        sceneText(
          scene,
          label,
          Math.floor((index + 0.5) * cellWidth),
          height + 5,
          options.axes.x.font,
          "center",
          "top",
        );
    return scene;
  }
  if (
    !["rangeBar", "rangeArea", "boxPlot", "waterfall"].includes(model.chartType)
  )
    return;
  const values: number[] = [];
  if (model.chartType === "waterfall") {
    let total = 0;
    values.push(0);
    for (const row of rows) {
      const value = row[mini.series![0]];
      if (value != null && Number.isFinite(Number(value))) {
        total += Number(value);
        values.push(total);
      }
    }
  } else
    for (const row of rows)
      for (const field of mini.series ?? []) {
        const value = row[field];
        if (value != null && value !== "" && Number.isFinite(Number(value)))
          values.push(Number(value));
      }
  if (values.length) {
    let min = Infinity,
      max = -Infinity;
    for (const value of values) {
      min = Math.min(min, value);
      max = Math.max(max, value);
    }
    if (min === max) {
      min = min === 0 ? 0 : min - Math.abs(min) * 0.01;
      max = max === 0 ? 1 : max + Math.abs(max) * 0.01;
    }
    options.axes.y.min ??= min;
    options.axes.y.max ??= max;
  }
  options.axes.x.enabled = false;
  if (["number", "time"].includes(model.options!.axes.x.type)) {
    options.axes.x.type = model.options!.axes.x.type;
    options.axes.x.reverse = model.options!.axes.x.reverse;
    const categories = [
      ...new Set(
        rows
          .map((row) =>
            options.axes.x.type === "time"
              ? +new Date(row[mini.category!] as string)
              : Number(row[mini.category!]),
          )
          .filter(Number.isFinite),
      ),
    ].sort((a, b) => a - b);
    if (categories.length) {
      let interval = Infinity;
      for (const [index, value] of categories.entries())
        if (index) interval = Math.min(interval, value - categories[index - 1]);
      const padding =
        ["rangeArea", "waterfall"].includes(model.chartType) ||
        !Number.isFinite(interval)
          ? 0
          : interval / 2;
      options.axes.x.min ??= categories[0] - padding;
      options.axes.x.max ??= categories.at(-1)! + padding;
    }
  }
  const scene = createSpecializedScene(rows, mini, columns, {
    width,
    height,
  });
  if (!scene) return;
  scene.height = height + labelHeight;
  if (model.chartType === "waterfall" && options.axes.x.type !== "category") {
    const min = Number(options.axes.x.min),
      max = Number(options.axes.x.max),
      domain = scene.domains!.y as number[],
      connectors: string[] = [];
    let total = 0;
    const at = (index: number) => {
      const value =
          options.axes.x.type === "time"
            ? +new Date(rows[index][mini.category!] as string)
            : Number(rows[index][mini.category!]),
        ratio = (value - min) / (max - min || 1);
      return Math.round((options.axes.x.reverse ? 1 - ratio : ratio) * width);
    };
    const mapped = (value: number) => {
      const ratio = (value - domain[0]) / (domain[1] - domain[0] || 1);
      return Math.round((options.axes.y.reverse ? ratio : 1 - ratio) * height);
    };
    for (const [index, node] of scene.nodes.entries()) {
      if (node.kind !== "path" || node.mark === undefined) continue;
      const mark = scene.marks[node.mark],
        style = waterfallItemStyle(mini, mark.value),
        field = mini.series![0],
        before = mapped(Number(mark.detail!.from)),
        after = mapped(Number(mark.detail!.to)),
        paint = paintFor(
          {
            ...mini,
            options: {
              ...options,
              series: { ...options.series, [field]: style },
            },
          },
          field,
          mark.value < 0 ? 1 : 0,
        );
      scene.nodes[index] = styledRectNode(
        {
          x: at(node.mark),
          y: Math.min(before, after),
          width,
          height: Math.max(style.strokeWidth, Math.abs(after - before)),
        },
        paint,
        node.mark,
        scene.plot,
        style.cornerRadius,
      );
    }
    for (const [index, row] of rows.entries()) {
      total += Number(row[mini.series![0]]) || 0;
      if (index === rows.length - 1) continue;
      const ratio = (total - domain[0]) / (domain[1] - domain[0] || 1),
        y = Math.round((options.axes.y.reverse ? ratio : 1 - ratio) * height);
      connectors.push(`M${at(index) + width},${y}L${at(index + 1)},${y}`);
    }
    for (const node of scene.nodes)
      if (node.kind === "path" && node.mark === undefined)
        node.d = connectors.join("");
  }
  const reverseWaterfall =
    model.chartType === "waterfall" &&
    options.axes.x.type === "category" &&
    model.options!.axes.x.reverse;
  if (reverseWaterfall)
    for (const node of scene.nodes)
      if (node.kind === "path" && node.mark !== undefined) {
        const step = width / rows.length,
          index = node.mark,
          delta =
            Math.round((rows.length - index - 1 + 0.15) * step) -
            Math.round((index + 0.15) * step);
        node.transform = `matrix(1 0 0 1 ${delta} 0)`;
      }
  if (reverseWaterfall) {
    const step = width / rows.length,
      band = step * 0.7,
      [min, max] = scene.domains!.y as [number, number],
      field = model.series![0],
      style = options.series[field],
      offset = (Math.floor(style.connectorWidth ?? 2) % 2) / 2;
    let total = 0;
    const path: string[] = [];
    for (const [index, row] of rows.entries()) {
      total += Number(row[field]) || 0;
      if (index === rows.length - 1) continue;
      const ratio = (total - min) / (max - min || 1),
        y =
          Math.round((options.axes.y.reverse ? ratio : 1 - ratio) * height) +
          offset,
        from = Math.round((rows.length - index - 1 + 0.15) * step),
        to = Math.round((rows.length - index - 2 + 0.15) * step) + band;
      path.push(`M${from},${y}L${to},${y}`);
    }
    const connector = scene.nodes.find(
      (node) =>
        node.kind === "path" && node.mark === undefined && node.paint.stroke,
    );
    if (connector?.kind === "path") connector.d = path.join("");
  }
  if (model.chartType === "rangeBar" && options.axes.x.type === "category")
    for (const node of scene.nodes)
      if (
        node.kind === "path" &&
        node.mark !== undefined &&
        !node.paint.fill &&
        !node.paint.stroke &&
        !node.paint.gradient
      )
        node.d = node.d.replace(
          /^M([^,]+),/,
          (_, x) => `M${Math.round(Number(x))},`,
        );
  const labels = (
    model.chartType === "waterfall"
      ? rows
      : statisticalGroups(rows, mini).map((group) => group.row)
  ).map((row) => sceneCategoryLabel(row, mini, columns));
  if (labelHeight && options.axes.x.type === "time") {
    const min = Number(options.axes.x.min),
      max = Number(options.axes.x.max),
      ticks = niceTimeDomain([min, max], 5, min, max).ticks,
      delta = ticks.length > 1 ? ticks[1] - ticks[0] : max - min,
      dates = ticks.map((value) => new Date(value)),
      sameYear = dates.every(
        (date) => date.getFullYear() === dates[0].getFullYear(),
      ),
      pad = (value: number) => String(value).padStart(2, "0"),
      label = (date: Date) => {
        const month = date.toLocaleString("en-US", { month: "short" }),
          day = String(date.getDate()).padStart(2, " "),
          year = sameYear ? "" : ` ${date.getFullYear()}`;
        if (delta >= 300 * 86400000) return String(date.getFullYear());
        if (delta >= 27 * 86400000) return `${month}${year}`;
        if (delta >= 86400000) return `${month} ${day}${year}`;
        return `${pad(date.getHours())}:${pad(date.getMinutes())}${delta < 60000 ? `:${pad(date.getSeconds())}` : ""}${delta < 1000 ? `.${String(date.getMilliseconds()).padStart(3, "0")}` : ""}`;
      };
    for (const [index, tick] of ticks.entries())
      sceneText(
        scene,
        label(dates[index]),
        Math.floor(
          (options.axes.x.reverse
            ? 1 - (tick - min) / (max - min || 1)
            : (tick - min) / (max - min || 1)) * width,
        ),
        height + 5,
        options.axes.x.font,
        "center",
        "top",
      );
    return scene;
  }
  if (labelHeight && options.axes.x.type === "number") {
    const min = Number(options.axes.x.min),
      max = Number(options.axes.x.max),
      ticks = niceNumericDomain([min, max], false, 5, min, max).ticks;
    for (const tick of ticks.slice(1, -1))
      sceneText(
        scene,
        String(tick),
        Math.floor(((tick - min) / (max - min || 1)) * width),
        height + 5,
        options.axes.x.font,
        "center",
        "top",
      );
    return scene;
  }
  if (labelHeight)
    for (const [index, label] of labels.entries()) {
      const x =
        model.chartType === "rangeArea"
          ? labels.length > 1
            ? Math.floor((index * width) / (labels.length - 1))
            : width / 2
          : Math.floor(
              ((reverseWaterfall ? labels.length - index - 0.5 : index + 0.5) *
                width) /
                labels.length,
            );
      sceneText(
        scene,
        label,
        x,
        height + 5,
        options.axes.x.font,
        "center",
        "top",
      );
    }
  return scene;
}
