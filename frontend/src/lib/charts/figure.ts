import {
  categoryText,
  categoryValue,
  statistics,
  transposeChartRows,
} from "./data";
import { layoutGroupedCategoryAxis } from "./grouped-axis";
import {
  chartAxisSpace,
  chartAxisText,
  layoutCategoryAxisTicks,
  measureChartAxisLabel,
  niceNumericDomain,
  niceTimeDomain,
  resolveChartAxisRotation,
} from "./layout";
import { chartHasGroupedCategoryAxis, columnLabel } from "./model";
import { automaticNumericViewport } from "./scene-auto-zoom";
import type {
  ChartAxis,
  ChartColumn,
  ChartModel,
  ChartRow,
  SeriesOptions,
} from "./types";

export type ChartFigure = {
  data: Record<string, any>[];
  layout: Record<string, any>;
  config: Record<string, any>;
};

export function resolveHistogramBins(source: unknown[], requestedCount = 0) {
  const values = source
    .map(finite)
    .filter((value) => value !== null) as number[];
  if (!values.length) return [];
  const low = Math.min(...values),
    high = Math.max(...values),
    count = requestedCount || 10,
    approximate = (high - low) / count || 1,
    power = 10 ** Math.floor(Math.log10(approximate)),
    step =
      [1, 2, 5, 10].reduce(
        (best, factor) =>
          Math.abs(Math.ceil((high - low) / (factor * power)) - count) <
          Math.abs(Math.ceil((high - low) / (best * power)) - count)
            ? factor
            : best,
        1,
      ) * power,
    start = requestedCount
      ? Math.floor(Math.floor(low) / power) * power
      : (Math.ceil(low / step) - 1) * step,
    size = requestedCount ? (high - Math.floor(low)) / count || 1 : step,
    length =
      requestedCount ||
      Math.round((Math.floor(high / step) * step - start) / step) + 1;
  let precision = 10,
    magnitude = size;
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

/** Use Workspace's crisp bar edges without Plotly's minimum two-pixel span. */
export function alignChartBars(element: HTMLElement, progress = 1) {
  const layout = (element as any)._fullLayout;
  if (!layout) return;
  for (const group of element.querySelectorAll<SVGGElement>(
    ".barlayer .trace",
  )) {
    const items = (group as any).__data__ as any[] | undefined,
      trace = items?.[0]?.trace;
    if (!trace || trace.marker?.cornerradius) continue;
    const horizontal = trace.orientation === "h",
      xaxis = layout[`xaxis${(trace.xaxis ?? "x").slice(1)}`],
      yaxis = layout[`yaxis${(trace.yaxis ?? "y").slice(1)}`],
      inset = (Number(trace.marker?.line?.width) || 0) / 2;
    for (const point of group.querySelectorAll<SVGGElement>(".point")) {
      const item = (point as any).__data__,
        path = point.querySelector("path");
      if (!item || !path || item.isBlank) continue;
      const project = (axis: any, value: number) => {
          const low = axis.r2l(axis.range[0]),
            high = axis.r2l(axis.range[1]);
          return (
            ((axis._id[0] === "y" ? high - value : value - low) /
              (high - low)) *
            axis._length
          );
        },
        grow = (axis: any, value: number) => {
          const zero = project(axis, 0);
          return zero + (project(axis, value) - zero) * progress;
        },
        categoryAxis = horizontal ? yaxis : xaxis,
        groups = layout.meta?.continuousBarGroups,
        categoryDomain = layout.meta?.categoryDomain,
        interval = layout.meta?.categoryInterval,
        fullSpan = categoryDomain?.[1] - categoryDomain?.[0],
        visibleSpan =
          categoryAxis.r2l(categoryAxis.range[1]) -
          categoryAxis.r2l(categoryAxis.range[0]),
        band =
          groups && interval && fullSpan
            ? (categoryAxis._length * fullSpan) /
              Math.abs(visibleSpan) /
              (fullSpan / interval + 1)
            : undefined,
        groupWidth = band === undefined ? undefined : Math.floor(band / groups),
        groupIndex = groups
          ? Math.round(
              (Number(trace.offset) - layout.meta.barOffset) /
                layout.meta.barStep,
            )
          : 0,
        categoryStart =
          groupWidth === undefined
            ? undefined
            : project(categoryAxis, item.p) -
              groupWidth / 2 +
              Math.round((band! - groupWidth * groups) / 2) +
              groupIndex * groupWidth,
        ax = horizontal
          ? grow(xaxis, item.s0)
          : (categoryStart ?? project(xaxis, item.p0)),
        bx = horizontal
          ? grow(xaxis, item.s1)
          : categoryStart === undefined
            ? project(xaxis, item.p1)
            : categoryStart + groupWidth!,
        ay = horizontal
          ? (categoryStart ?? project(yaxis, item.p0))
          : grow(yaxis, item.s0),
        by = horizontal
          ? categoryStart === undefined
            ? project(yaxis, item.p1)
            : categoryStart + groupWidth!
          : grow(yaxis, item.s1),
        x0 = Math.round(Math.min(ax, bx)) + inset,
        y0 = Math.round(Math.min(ay, by)) + inset,
        width =
          ax === bx
            ? 0
            : Math.max(
                1,
                Math.round(Math.max(ax, bx)) -
                  Math.round(Math.min(ax, bx)) -
                  inset * 2,
              ),
        height =
          ay === by
            ? 0
            : Math.max(
                1,
                Math.round(Math.max(ay, by)) -
                  Math.round(Math.min(ay, by)) -
                  inset * 2,
              );
      path.setAttribute("d", `M${x0},${y0}h${width}v${height}h${-width}Z`);
    }
  }
}
/** Preserve fractional chart bounds when Plotly rounds its paper and margins. */
export function preciseChartLayout(
  source: Record<string, any>,
  size: { width: number; height: number },
) {
  const original = source.margin;
  if (!original || !source.xaxis || !source.yaxis) return source;
  const left = Number(original.l ?? 0),
    top = Number(original.t ?? 0),
    width = Math.max(1, size.width - left - Number(original.r ?? 0)),
    height = Math.max(1, size.height - top - Number(original.b ?? 0));
  if (
    [left, top, width, height, size.width, size.height].every(Number.isInteger)
  )
    return source;
  const l = Math.floor(left),
    t = Math.floor(top),
    w = Math.ceil(left - l + width),
    h = Math.ceil(top - t + height),
    xDomain = [(left - l) / w, (left - l + width) / w],
    yDomain = [1 - (top - t + height) / h, 1 - (top - t) / h],
    layout = {
      ...source,
      margin: {
        ...original,
        l,
        t,
        r: Math.round(size.width) - l - w,
        b: Math.round(size.height) - t - h,
      },
    };
  for (const [key, axis] of Object.entries(source)) {
    if (!/^[xy]axis\d*$/.test(key) || !axis || typeof axis !== "object")
      continue;
    const direction = key[0],
      settings = axis as Record<string, any>;
    layout[key] = {
      ...settings,
      domain: direction === "x" ? xDomain : yDomain,
    };
    if (settings.anchor === "free" && [0, 1].includes(settings.position)) {
      const domain = direction === "x" ? yDomain : xDomain;
      layout[key].position = domain[settings.position];
    }
  }
  return layout;
}

const finite = (value: unknown) =>
  value == null || value === "" || !Number.isFinite(Number(value))
    ? null
    : Number(value);
function secondaryNumericDomain(
  values: number[],
  count: number,
  settings: ChartAxis,
  zero: boolean,
) {
  const raw = values.filter(Number.isFinite);
  let low = settings.min ?? Math.min(...raw),
    high = settings.max ?? Math.max(...raw);
  if (zero) {
    if (settings.min === undefined) low = Math.min(0, low);
    if (settings.max === undefined) high = Math.max(0, high);
  }
  if (
    !Number.isFinite(low) ||
    !Number.isFinite(high) ||
    count < 2 ||
    (low === 0 && high === 0)
  )
    return niceNumericDomain(
      raw,
      zero,
      Math.max(1, count - 1),
      settings.min,
      settings.max,
    );
  if (low === high) {
    const unit = Math.min(10 ** Math.floor(Math.log10(Math.abs(low))), 1);
    low -= unit * Math.floor((count - 1) / 2);
    high = low + unit * (count - 1);
  }
  const intervals = count - 1,
    magnitude =
      10 ** Math.floor(Math.log10((high - Math.floor(low)) / intervals)),
    start = Math.floor(Math.floor(low) / magnitude) * magnitude,
    target = (high - start) / intervals,
    power = 10 ** Math.floor(Math.log10(target)),
    step = [1, 2, 5, 10].find((factor) => factor * power >= target)! * power,
    aligned = Math.floor(start / step) * step,
    alignedEnd = aligned + step * intervals,
    min = aligned <= low && alignedEnd >= high ? aligned : start,
    max = min + step * intervals;
  return {
    min,
    max,
    ticks: Array.from({ length: count }, (_, index) =>
      Number((min + step * index).toPrecision(14)),
    ),
  };
}
const alpha = (color: string, opacity: number) =>
  /^#[0-9a-f]{6}$/i.test(color)
    ? `rgba(${parseInt(color.slice(1, 3), 16)},${parseInt(color.slice(3, 5), 16)},${parseInt(color.slice(5, 7), 16)},${opacity})`
    : color;
const markerSymbol = (shape: string) =>
  (
    ({
      plus: "cross",
      cross: "x",
      triangle: "triangle-up",
      heart: "star",
    }) as Record<string, string>
  )[shape] ?? shape;
const font = (value: {
  fontFamily: string;
  fontSize: number;
  color: string;
  fontWeight?: string | number;
  fontStyle?: "normal" | "italic";
}) => ({
  family: value.fontFamily,
  size: value.fontSize,
  color: value.color,
  weight: value.fontWeight,
  style: value.fontStyle ?? "normal",
});

export function createChartFigure(
  source: ChartRow[],
  sourceModel: ChartModel,
  columns: ChartColumn[] = [],
  size: { width: number; height: number } = { width: 600, height: 400 },
): ChartFigure {
  const projected = transposeChartRows(source, sourceModel),
    model = projected.model,
    rows = projected.rows,
    options = model.options!,
    type = model.chartType,
    fields = model.series ?? [],
    category = model.category ?? "__category__",
    categoryColumn = columns.find(
      (column) => (column.field ?? column.colId) === category,
    ),
    categoryIsDate = /date|time/i.test(
      String(categoryColumn?.cellDataType ?? categoryColumn?.type ?? ""),
    ),
    labels = rows.map(
      (row, index) => row[category] ?? (categoryIsDate ? undefined : index + 1),
    ),
    data: Record<string, any>[] = [];
  const groupedCategory =
      model.groupedCategory === true && chartHasGroupedCategoryAxis(type),
    categoryDomainLabels: unknown[] = [],
    groupedIndices = new Map<string, number>(),
    categoryCoordinates = labels.map((label, index) => {
      if (!groupedCategory) {
        categoryDomainLabels.push(label);
        return String(index);
      }
      const grouped = label as { id?: number; value?: unknown[] },
        key = JSON.stringify([grouped?.id, grouped?.value ?? label]);
      if (!groupedIndices.has(key)) {
        groupedIndices.set(key, categoryDomainLabels.length);
        categoryDomainLabels.push(label);
      }
      return String(groupedIndices.get(key));
    }),
    categoryDomainCoordinates = categoryDomainLabels.map((_, index) =>
      String(index),
    );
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

  const categoryLabel = (
    value: unknown,
    index: number,
    axis = options.axes[options.direction === "horizontal" ? "y" : "x"],
  ) => {
    const typed =
        categoryIsDate && typeof value === "number" ? new Date(value) : value,
      formatter = (
        axis as typeof axis & {
          formatter?: (params: Record<string, any>) => unknown;
        }
      ).formatter;
    if (formatter) {
      const getColumn = (field: string) => {
        const column = columns.find(
          (column) => (column.field ?? column.colId) === field,
        );
        return column ? { getColDef: () => column } : undefined;
      };
      const formatted = formatter({
        value: typed,
        index,
        boundSeries: [{ key: category, name: columnLabel(columns, category) }],
        context: {
          api: {
            getColumn,
            getColumnDef: (field: string) => getColumn(field)?.getColDef(),
          },
        },
      });
      return formatted == null ? categoryText(typed) : String(formatted);
    }
    if (typed instanceof Date)
      return categoryIsDate
        ? typed
            .toISOString()
            .slice(0, 19)
            .replace("T", " ")
            .replace(" 00:00:00", "")
        : String(typed);
    const valueFormatter = categoryColumn?.valueFormatter;
    if (typeof valueFormatter === "function") {
      const formatted = valueFormatter({
        value: typed,
        colDef: categoryColumn,
        data: rows[index],
      });
      return formatted == null ? categoryText(typed) : String(formatted);
    }
    return categoryText(typed);
  };

  const horizontal = options.direction === "horizontal",
    normalized = options.grouping === "normalized",
    stacked = options.grouping !== "grouped",
    title = (field: string) =>
      (fields.length === 1 ? model.seriesContext : undefined) ??
      columnLabel(columns, field),
    paint = (field: string, index: number) =>
      options.series[field]?.fill ??
      options.palette[index % options.palette.length],
    stroke = (field: string, index: number) =>
      options.series[field]?.stroke ??
      options.strokes[index % options.strokes.length] ??
      paint(field, index),
    style = (field: string) => options.series[field],
    value = (row: ChartRow, field: string) => finite(row[field]);
  const polar = [
      "radarLine",
      "radarArea",
      "radialColumn",
      "radialBar",
      "nightingale",
    ].includes(type),
    hierarchy = ["treemap", "sunburst"].includes(type),
    pie = ["pie", "donut"].includes(type),
    xy = ["scatter", "bubble"].includes(type),
    stage = ["funnel", "coneFunnel", "pyramid"].includes(type);
  const layout: Record<string, any> = {
    width: Math.max(1, size.width),
    height: Math.max(1, size.height),
    paper_bgcolor: options.backgroundVisible
      ? options.background
      : "rgba(0,0,0,0)",
    plot_bgcolor: options.backgroundVisible
      ? options.background
      : "rgba(0,0,0,0)",
    font: font(options.axes.x.font),
    margin: {
      t:
        options.padding.top +
        (options.title.enabled
          ? options.title.font.fontSize + options.title.spacing
          : 0) +
        (options.subtitle.enabled
          ? options.subtitle.font.fontSize + options.subtitle.spacing
          : 0),
      b: options.padding.bottom,
      l: options.padding.left,
      r: options.padding.right,
    },
    showlegend: options.legend.enabled && (fields.length > 1 || pie),
    hovermode: options.tooltipMode === "shared" ? "x" : "closest",
    dragmode: options.zoom.enabled
      ? options.zoom.selecting
        ? "zoom"
        : "pan"
      : false,
    hoverlabel: {
      bgcolor: String(options.themeParams.chromeBackgroundColor ?? "#252528"),
      bordercolor: String(options.themeParams.borderColor ?? "#48484a"),
      font: {
        family: "Verdana, sans-serif",
        size: 12,
        color: options.axes.x.font.color,
      },
    },
    uirevision: `${type}:${category}:${fields.join("|")}`,
    transition: options.animation.enabled
      ? {
          duration: options.animation.duration,
          easing: "sin-out",
        }
      : undefined,
    barmode: stacked ? "relative" : "group",
    bargap: 0.3,
    bargroupgap: 0.1,
  };
  const axis = (axis: typeof options.axes.x, number: boolean) => ({
    type:
      axis.type === "time"
        ? "date"
        : axis.type === "number" || number
          ? "linear"
          : "category",
    title: axis.titleEnabled
      ? {
          text:
            axis.title ||
            (xy
              ? (model.paired !== false
                  ? Math.floor(fields.length / (type === "bubble" ? 3 : 2))
                  : type === "bubble"
                    ? Math.floor((fields.length - 1) / 2)
                    : fields.length - 1) > 1
                ? ""
                : axis.position === "bottom"
                  ? title(fields[0])
                  : title(fields[1])
              : !number
                ? title(category)
                : fields.map(title).join(", ")),
          font: font(axis.titleFont),
          standoff: axis.titleSpacing ?? 10,
        }
      : undefined,
    visible: true,
    showticklabels: axis.enabled,
    tickformat: axis.format,
    tickfont: font(axis.font),
    tickangle: axis.rotation,
    showgrid: axis.grid,
    gridcolor:
      axis.gridColor ??
      String(
        options.themeParams.gridLineColor ??
          (options.background === "#ffffff" ? "#e6e6e6" : "#515153"),
      ),
    showline: axis.line,
    linewidth: axis.lineWidth ?? 1,
    gridwidth: axis.gridWidth ?? 1,
    griddash:
      axis.gridDashLength === undefined
        ? "solid"
        : `${axis.gridDashLength}px,${axis.gridDashLength}px`,
    linecolor:
      axis.lineColor ??
      String(
        options.themeParams.axisColor ??
          (options.background === "#ffffff" ? "#bfbfbf" : "#c1c1c2"),
      ),
    zeroline: false,
    ticks: axis.ticks ? "outside" : "",
    ticklen: axis.tickSize,
    tickwidth: axis.tickWidth ?? 1,
    tickcolor:
      axis.tickColor ??
      axis.lineColor ??
      String(options.themeParams.axisColor ?? "#c1c1c2"),
    autorange: axis.reverse
      ? "reversed"
      : axis.min !== undefined && axis.max !== undefined
        ? false
        : true,
    range:
      axis.min !== undefined || axis.max !== undefined
        ? [axis.min, axis.max]
        : undefined,
    fixedrange: !options.zoom.enabled,
    automargin: true,
    side: axis.position,
    ticklabelstandoff: axis.labelSpacing,
    showspikes: false,
    spikemode: "across",
    spikesnap: options.crosshair?.snap === false ? "cursor" : "data",
    spikedash: "solid",
    spikecolor: options.crosshair?.color ?? "#7a7a7b",
  });
  layout.xaxis = axis(options.axes.x, horizontal || xy || type === "histogram");
  layout.yaxis = axis(
    options.axes.y,
    (!horizontal && type !== "heatmap") || xy,
  );
  const axisReservations = new Map<
    Record<string, any>,
    { side: string; space: number }
  >();
  const reserveAxis = (
    direction: "x" | "y",
    settings: ChartAxis,
    texts: string[],
    target = layout[`${direction}axis`],
  ) => {
    if (groupedCategory && direction === (horizontal ? "y" : "x")) {
      const side = settings.position ?? (direction === "x" ? "bottom" : "left"),
        margin =
          side === "top"
            ? "t"
            : side === "right"
              ? "r"
              : direction === "x"
                ? "b"
                : "l",
        span =
          direction === "x"
            ? size.width - layout.margin.l - layout.margin.r
            : size.height - layout.margin.t - layout.margin.b,
        grouped = layoutGroupedCategoryAxis(
          categoryDomainLabels,
          settings,
          span,
          direction,
        ),
        title = settings.titleEnabled
          ? Math.ceil(settings.titleFont.fontSize * 1.15) +
            (settings.titleSpacing ?? 10)
          : 0;
      layout.margin[margin] += grouped.thickness + title;
      if (target.title) target.title.text = "";
      Object.assign(target, {
        showticklabels: false,
        ticks: "",
        showline: false,
        showgrid: false,
        tickangle: 0,
      });
      return;
    }
    const side = settings.position ?? (direction === "x" ? "bottom" : "left"),
      margin =
        side === "top"
          ? "t"
          : side === "right"
            ? "r"
            : direction === "x"
              ? "b"
              : "l",
      rotation =
        direction === "x"
          ? resolveChartAxisRotation(
              settings,
              texts,
              size.width - layout.margin.l - layout.margin.r,
              ordinaryCartesian &&
                !horizontal &&
                fields.every(
                  (field, index) => !isBarType(resolvedType(index, field)),
                ),
            )
          : settings.rotation,
      automatic = rotation !== settings.rotation,
      extent = settings.enabled
        ? Math.ceil(
            Math.max(
              0,
              ...texts.map(
                (text) =>
                  measureChartAxisLabel(
                    text,
                    settings.font,
                    direction,
                    rotation,
                    side,
                    automatic,
                  )[direction === "x" ? "height" : "width"],
              ),
            ) +
              settings.labelSpacing +
              (settings.ticks ? settings.tickSize : 0),
          )
        : 0;
    const before = layout.margin[margin];
    target.tickangle = rotation;
    layout.margin[margin] += extent;
    if (settings.titleEnabled && target.title?.text)
      layout.margin[margin] +=
        Math.ceil(settings.titleFont.fontSize * 1.15) +
        (settings.titleSpacing ?? 10);
    axisReservations.set(target, {
      side: margin,
      space: layout.margin[margin] - before,
    });
  };
  const categoryAxis = horizontal ? layout.yaxis : layout.xaxis;
  if (
    !xy &&
    type !== "histogram" &&
    type !== "heatmap" &&
    categoryAxis.type === "category"
  )
    Object.assign(categoryAxis, {
      categoryorder: "array",
      categoryarray: categoryDomainCoordinates,
      tickmode: "array",
      tickvals: categoryDomainCoordinates,
      ticktext: categoryDomainLabels.map((value, index) =>
        categoryLabel(value, index).replaceAll("\n", "<br>"),
      ),
    });
  const ordinaryCartesian =
    !polar &&
    !hierarchy &&
    !pie &&
    !xy &&
    !stage &&
    ![
      "heatmap",
      "histogram",
      "rangeBar",
      "rangeArea",
      "boxPlot",
      "waterfall",
    ].includes(type);
  const seriesAxis = new Map<string, string>();
  if (ordinaryCartesian && fields.length) {
    const valueAxis = options.axes[horizontal ? "x" : "y"],
      plotValueAxis = layout[horizontal ? "xaxis" : "yaxis"],
      primaryFields = fields.filter((field) => !style(field)?.secondaryAxis),
      secondaryFields = fields.filter((field) => style(field)?.secondaryAxis),
      axisFields = primaryFields.length
        ? primaryFields
        : secondaryFields.slice(0, 1);
    if (!primaryFields.length && !horizontal) plotValueAxis.side = "right";
    const stackedAreas = axisFields.filter((field) =>
      ["stackedArea", "normalizedArea"].includes(
        resolvedType(fields.indexOf(field), field),
      ),
    );
    const numbers = rows
      .flatMap((row) =>
        stacked
          ? [
              axisFields
                .filter((field) => style(field)?.visible !== false)
                .reduce(
                  (sum, field) => sum + Math.max(0, value(row, field) ?? 0),
                  0,
                ),
              axisFields
                .filter((field) => style(field)?.visible !== false)
                .reduce(
                  (sum, field) => sum + Math.min(0, value(row, field) ?? 0),
                  0,
                ),
            ]
          : [
              ...axisFields
                .filter((field) => style(field)?.visible !== false)
                .map((field) => value(row, field)),
              ...stackedAreas.map((_, index) =>
                stackedAreas
                  .slice(0, index + 1)
                  .reduce((sum, field) => sum + (value(row, field) ?? 0), 0),
              ),
            ],
      )
      .filter((value) => value !== null) as number[];
    const lineOnly = fields.every((field, index) =>
        resolvedType(index, field).toLowerCase().includes("line"),
      ),
      hasBars = fields.some((field, index) =>
        isBarType(resolvedType(index, field)),
      );
    const scaleValues = normalized
      ? rows.flatMap((row) => {
          const values = fields.map((field) => value(row, field) ?? 0),
            total =
              values.reduce((sum, value) => sum + Math.abs(value), 0) || 1;
          return [
            (values.reduce((sum, value) => sum + Math.max(0, value), 0) /
              total) *
              100,
            (values.reduce((sum, value) => sum + Math.min(0, value), 0) /
              total) *
              100,
          ];
        })
      : numbers;
    const categorySettings = options.axes[horizontal ? "y" : "x"],
      stockTickLimit =
        model.profile === "stock" && !horizontal
          ? Math.max(
              2,
              Math.floor(
                ((horizontal
                  ? size.width - layout.margin.l - layout.margin.r
                  : size.height - layout.margin.t - layout.margin.b) -
                  chartAxisSpace(
                    categorySettings,
                    categoryDomainLabels.map((value, index) =>
                      categoryLabel(value, index, categorySettings),
                    ),
                    horizontal ? "y" : "x",
                    horizontal ? size.height : size.width,
                  ) -
                  (!horizontal && options.navigator.enabled
                    ? options.navigator.height +
                      10 +
                      (options.navigator.miniChart ? 17 : 0)
                    : 0)) /
                  50,
              ) + 1,
            )
          : undefined;
    const domain = niceNumericDomain(
      scaleValues,
      !axisFields.every((field) =>
        resolvedType(fields.indexOf(field), field)
          .toLowerCase()
          .includes("line"),
      ),
      stockTickLimit ?? 5,
      valueAxis.min,
      valueAxis.max,
      stockTickLimit,
    );
    Object.assign(plotValueAxis, {
      autorange: false,
      range: valueAxis.reverse
        ? [domain.max, domain.min]
        : [domain.min, domain.max],
      tickmode: "array",
      tickvals: domain.ticks,
      ticktext: domain.ticks.map((value) => chartAxisText(value, valueAxis)),
      automargin: false,
    });
    const categoryStyle = groupedCategory
      ? {
          ...options.axes[horizontal ? "y" : "x"],
          autoRotate: false,
          rotation: 0,
        }
      : options.axes[horizontal ? "y" : "x"];
    let categoryLabels = categoryDomainLabels.map((value, index) =>
      categoryLabel(value, index, categoryStyle),
    );
    if (categoryAxis.type !== "category") {
      const coordinates = labels
          .map((value) =>
            categoryStyle.type === "time"
              ? +new Date(value as string | number | Date)
              : Number(value),
          )
          .filter(Number.isFinite),
        sorted = [...new Set(coordinates)].sort((a, b) => a - b),
        interval =
          sorted.length > 1
            ? Math.min(
                ...sorted.slice(1).map((value, index) => value - sorted[index]),
              )
            : 1,
        bounds =
          hasBars && !horizontal && categoryStyle.type !== "time"
            ? [
                Math.min(...coordinates) - interval / 2,
                Math.max(...coordinates) + interval / 2,
              ]
            : coordinates;
      let categoryDomain = niceNumericDomain(
        bounds,
        false,
        5,
        categoryStyle.min,
        categoryStyle.max,
      );
      for (const count of [5, 4, 3, 2]) {
        categoryDomain =
          categoryStyle.type === "time"
            ? niceTimeDomain(
                bounds,
                count,
                categoryStyle.min,
                categoryStyle.max,
              )
            : niceNumericDomain(
                bounds,
                false,
                count,
                categoryStyle.min,
                categoryStyle.max,
              );
        const span = horizontal
          ? size.height - layout.margin.t - layout.margin.b
          : size.width - layout.margin.l - layout.margin.r;
        if (
          horizontal ||
          categoryDomain.ticks.every(
            (value, index, ticks) =>
              index === 0 ||
              ((value - ticks[index - 1]) /
                (categoryDomain.max - categoryDomain.min)) *
                span >=
                (measureChartAxisLabel(
                  categoryStyle.type === "time"
                    ? categoryLabel(new Date(value), index, categoryStyle)
                    : chartAxisText(value, categoryStyle),
                  categoryStyle.font,
                  "x",
                  categoryStyle.rotation,
                ).spanWidth +
                  measureChartAxisLabel(
                    categoryStyle.type === "time"
                      ? categoryLabel(
                          new Date(ticks[index - 1]),
                          index - 1,
                          categoryStyle,
                        )
                      : chartAxisText(ticks[index - 1], categoryStyle),
                    categoryStyle.font,
                    "x",
                    categoryStyle.rotation,
                  ).spanWidth) /
                  2 +
                  4,
          )
        )
          break;
      }
      categoryLabels = categoryDomain.ticks.map((value, index) =>
        categoryStyle.type === "time"
          ? categoryLabel(new Date(value), index, categoryStyle)
          : chartAxisText(value, categoryStyle),
      );
      Object.assign(categoryAxis, {
        autorange: false,
        range:
          categoryStyle.type === "time"
            ? [
                new Date(categoryDomain.min).toISOString(),
                new Date(categoryDomain.max).toISOString(),
              ]
            : [categoryDomain.min, categoryDomain.max],
        tickmode: "array",
        tickvals:
          categoryStyle.type === "time"
            ? categoryDomain.ticks.map((value) => new Date(value).toISOString())
            : categoryDomain.ticks,
        ticktext: categoryLabels,
      });
      layout.meta = {
        ...(layout.meta ?? {}),
        categoryInterval: interval,
        categoryDomain: [categoryDomain.min, categoryDomain.max],
      };
    }
    const valueLabels = domain.ticks.map(
      (value) => chartAxisText(value, valueAxis) + (normalized ? "%" : ""),
    );
    reserveAxis(
      "y",
      !horizontal && !primaryFields.length
        ? { ...options.axes.y, position: "right" }
        : options.axes.y,
      horizontal ? categoryLabels : valueLabels,
    );
    reserveAxis("x", options.axes.x, horizontal ? valueLabels : categoryLabels);
    if (secondaryFields.length && !horizontal) {
      let rightOffset = layout.margin.r - options.padding.right;
      if (!primaryFields.length) seriesAxis.set(secondaryFields[0], "y");
      for (const [index, field] of (primaryFields.length
        ? secondaryFields
        : secondaryFields.slice(1)
      ).entries()) {
        const secondaryValues = rows
            .map((row) => value(row, field))
            .filter((value) => value !== null) as number[],
          secondaryLineOnly = resolvedType(fields.indexOf(field), field)
            .toLowerCase()
            .includes("line"),
          secondary = secondaryNumericDomain(
            secondaryValues,
            domain.ticks.length,
            valueAxis,
            !secondaryLineOnly,
          );
        const key = `yaxis${index + 2}`,
          before = layout.margin.r,
          offset = rightOffset ? rightOffset + 15 : 0;
        if (rightOffset) layout.margin.r += 15;
        layout[key] = {
          ...layout.yaxis,
          overlaying: "y",
          anchor: "free",
          position: 1,
          shift: offset,
          side: "right",
          showgrid: false,
          autorange: false,
          automargin: false,
          range: valueAxis.reverse
            ? [secondary.max, secondary.min]
            : [secondary.min, secondary.max],
          tickmode: "array",
          tickvals: secondary.ticks,
          ticktext: secondary.ticks.map((value) =>
            chartAxisText(value, valueAxis),
          ),
        };
        reserveAxis(
          "y",
          { ...valueAxis, position: "right" },
          secondary.ticks.map((value) => chartAxisText(value, valueAxis)),
          layout[key],
        );
        rightOffset += layout.margin.r - before;
        seriesAxis.set(field, `y${index + 2}`);
      }
    }
    layout.xaxis.automargin = layout.yaxis.automargin = false;
    if (categoryAxis.type === "category")
      categoryAxis.range =
        hasBars || groupedCategory
          ? [-0.5, categoryDomainLabels.length - 0.5]
          : lineOnly
            ? [-0.1, Math.max(0, categoryDomainLabels.length - 1) + 0.1]
            : [0, Math.max(1, categoryDomainLabels.length - 1)];
    if (horizontal && categoryAxis.type === "category")
      categoryAxis.range = [...categoryAxis.range].reverse();
    if (options.axes[horizontal ? "y" : "x"].reverse)
      categoryAxis.range = [...categoryAxis.range].reverse();
    if (
      !groupedCategory &&
      categoryIsDate &&
      categoryAxis.type === "category"
    ) {
      const span = horizontal
          ? size.height - layout.margin.t - layout.margin.b
          : size.width - layout.margin.l - layout.margin.r,
        ticks = layoutCategoryAxisTicks(
          categoryLabels,
          categoryStyle,
          span,
          categoryAxis.range,
          horizontal ? "y" : "x",
        );
      categoryAxis.tickvals = ticks.indices.map(
        (index) => categoryDomainCoordinates[index],
      );
      categoryAxis.ticktext = ticks.indices.map(
        (index) => categoryLabels[index],
      );
      if (!horizontal && categoryAxis.tickangle !== ticks.rotation) {
        const extent = (rotation: number) =>
            categoryStyle.enabled
              ? Math.ceil(
                  Math.max(
                    0,
                    ...categoryLabels.map(
                      (text) =>
                        measureChartAxisLabel(
                          text,
                          categoryStyle.font,
                          "x",
                          rotation,
                          categoryStyle.position,
                          rotation !== categoryStyle.rotation,
                        ).height,
                    ),
                  ) +
                    categoryStyle.labelSpacing +
                    (categoryStyle.ticks ? categoryStyle.tickSize : 0),
                )
              : 0,
          difference = extent(ticks.rotation) - extent(categoryAxis.tickangle),
          side = categoryStyle.position === "top" ? "t" : "b";
        layout.margin[side] += difference;
        const reservation = axisReservations.get(categoryAxis);
        if (reservation) reservation.space += difference;
      }
      categoryAxis.tickangle = ticks.rotation;
    }
    categoryAxis.autorange = false;
    layout.bargroupgap = 0;
    if (hasBars) {
      const count = stacked
          ? 1
          : fields.filter(
              (field, index) =>
                style(field)?.visible !== false &&
                isBarType(resolvedType(index, field)),
            ).length,
        plotSpan = horizontal
          ? size.height - layout.margin.t - layout.margin.b
          : size.width - layout.margin.l - layout.margin.r,
        coordinateStep =
          categoryAxis.type === "category" ? 1 : layout.meta.categoryInterval,
        step =
          categoryAxis.type === "category"
            ? plotSpan / Math.max(1, categoryDomainLabels.length)
            : (plotSpan * coordinateStep) /
              (layout.meta.categoryDomain[1] -
                layout.meta.categoryDomain[0] +
                coordinateStep),
        categoryWidth = step * (groupedCategory ? 0.6 : 0.7),
        groupStep =
          count === 1
            ? Math.floor(categoryWidth)
            : Math.floor(categoryWidth / (count - 0.1)),
        groupWidth = count === 1 ? groupStep : Math.round(groupStep * 0.9),
        groupStart =
          count === 1
            ? 0
            : Math.round((categoryWidth - groupStep * (count - 0.1)) / 2);
      layout.meta = {
        ...layout.meta,
        ...(categoryAxis.type === "category"
          ? {
              barWidth: groupWidth / step,
              barOffset: -(groupedCategory ? 0.3 : 0.35) + groupStart / step,
              barStep: groupStep / step,
            }
          : {
              continuousBarGroups: Math.max(1, count),
              barWidth:
                (Math.floor(step / Math.max(1, count)) *
                  (layout.meta.categoryDomain[1] -
                    layout.meta.categoryDomain[0])) /
                plotSpan,
              barOffset:
                ((-Math.floor(step / Math.max(1, count)) / 2 +
                  Math.round(
                    (step -
                      Math.floor(step / Math.max(1, count)) *
                        Math.max(1, count)) /
                      2,
                  )) *
                  (layout.meta.categoryDomain[1] -
                    layout.meta.categoryDomain[0])) /
                plotSpan,
              barStep:
                (Math.floor(step / Math.max(1, count)) *
                  (layout.meta.categoryDomain[1] -
                    layout.meta.categoryDomain[0])) /
                plotSpan,
            }),
      };
    }
  }
  const legend = options.legend,
    vertical = ["left", "right"].includes(legend.position);
  layout.legend = {
    orientation: vertical ? "v" : "h",
    x: legend.position === "left" ? 0 : legend.position === "right" ? 1 : 0.5,
    y:
      legend.position === "bottom"
        ? -0.12
        : legend.position === "top"
          ? 1.1
          : 1,
    xanchor:
      legend.position === "left"
        ? "right"
        : legend.position === "right"
          ? "left"
          : "center",
    yanchor:
      legend.position === "bottom"
        ? "top"
        : legend.position === "top"
          ? "bottom"
          : "top",
    font: font(legend.font),
    tracegroupgap: legend.spacing,
    itemsizing: "constant",
    itemwidth: legend.markerSize + legend.markerPadding + 30,
    bgcolor: "rgba(0,0,0,0)",
  };
  if (options.title.enabled && options.title.text)
    layout.title = {
      text: options.title.text,
      font: font(options.title.font),
      x: 0.5,
      xanchor: "center",
      y: 1,
    };
  if (options.subtitle.enabled && options.subtitle.text)
    layout.annotations = [
      {
        text: options.subtitle.text,
        font: font(options.subtitle.font),
        xref: "paper",
        yref: "paper",
        x: 0.5,
        y: 1.04,
        showarrow: false,
        xanchor: "center",
        yanchor: "bottom",
      },
    ];
  if (options.backgroundImage?.enabled && options.backgroundImage.url) {
    const image = options.backgroundImage;
    layout.images = [
      {
        source: image.url,
        xref: "paper",
        yref: "paper",
        x:
          (image.left ??
            (image.right !== undefined
              ? size.width - image.right - (image.width ?? 50)
              : size.width / 2)) / size.width,
        y:
          1 -
          (image.top ??
            (image.bottom !== undefined
              ? size.height - image.bottom - (image.height ?? 50)
              : size.height / 2)) /
            size.height,
        sizex: (image.width ?? 50) / size.width,
        sizey: (image.height ?? 50) / size.height,
        opacity: image.opacity ?? 1,
        layer: "below",
        sizing: "contain",
      },
    ];
  }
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
      fields.reduce(
        (sum, field) => sum + Math.max(0, Number(row[field]) || 0),
        0,
      ),
    ),
    negativeTotals = rows.map((row) =>
      fields.reduce(
        (sum, field) => sum + Math.max(0, -(Number(row[field]) || 0)),
        0,
      ),
    ),
    normalizationTotals = rows.map((row, index) => {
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
    }),
    numbers = (field: string) =>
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
  if (pie) {
    for (const [fieldIndex, field] of (type === "pie"
      ? fields.slice(0, 1)
      : fields
    ).entries()) {
      const s = style(field),
        values = rows.map((row, index) =>
          options.hiddenItems.includes(`${field}:${index}`)
            ? 0
            : Math.max(0, value(row, field) ?? 0),
        ),
        gap = fields.length > 1 ? fieldIndex / (fields.length * 2) : 0;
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
          colors: rows.map(
            (_, index) => options.palette[index % options.palette.length],
          ),
          line: { color: options.background, width: s?.sectorSpacing ?? 0 },
        },
        textinfo: s?.sectorLabels
          ? "value"
          : s?.calloutLabels
            ? "text"
            : "none",
        textposition: s?.sectorLabels ? "inside" : "outside",
        domain: { x: [gap, 1 - gap], y: [gap, 1 - gap] },
        showlegend: options.legend.enabled,
        ...(type === "donut" && fields.length > 1
          ? { title: { text: title(field), position: "top center" } }
          : {}),
      });
    }
  } else if (xy) {
    const paired = model.paired !== false,
      stride = type === "bubble" ? 3 : 2,
      definitions: { x: string; y: string; size?: string }[] = [];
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
      const { x, y, size } = definition,
        s = style(y),
        sizes = size ? rows.map((row) => value(row, size) ?? 0) : undefined,
        minSize = Math.min(...(sizes ?? [0])),
        maxSize = Math.max(...(sizes ?? [1]));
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
      const settings = options.axes[direction],
        target = layout[`${direction}axis`],
        domain = niceNumericDomain(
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
        range: settings.reverse
          ? [domain.max, domain.min]
          : [domain.min, domain.max],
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
  } else if (type === "histogram") {
    const field = fields[0];
    if (field) {
      const bins = resolveHistogramBins(numbers(field), options.histogramBins),
        occupied = bins.filter((bin) => bin.count);
      for (const direction of ["x", "y"] as const) {
        const settings = options.axes[direction],
          target = layout[`${direction}axis`],
          domain = niceNumericDomain(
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
          range: settings.reverse
            ? [domain.max, domain.min]
            : [domain.min, domain.max],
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
        text: style(field)?.labels
          ? occupied.map((bin) => String(bin.count))
          : undefined,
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
  } else if (polar) {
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
          fields.reduce(
            (sum, field) => sum + Math.abs(value(row, field) ?? 0),
            0,
          ),
        ),
      );
      for (const [index, field] of fields.entries())
        for (const [rowIndex, row] of rows.entries()) {
          const raw = value(row, field);
          if (raw === null) continue;
          const start = stacked
              ? fields
                  .slice(0, index)
                  .reduce((sum, key) => sum + (value(row, key) ?? 0), 0)
              : 0,
            inner =
              options.polarInnerRadius +
              ((rowIndex + (stacked ? 0 : index / fields.length)) /
                rows.length) *
                (1 - options.polarInnerRadius),
            outer =
              inner +
              ((1 - options.polarInnerRadius) / rows.length) *
                (stacked ? 1 : 1 / fields.length) *
                0.8,
            angles = Array.from(
              {
                length: Math.max(3, Math.ceil((Math.abs(raw) / maximum) * 180)),
              },
              (_, point) =>
                ((start +
                  (raw * point) /
                    (Math.max(3, Math.ceil((Math.abs(raw) / maximum) * 180)) -
                      1)) /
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
        const s = style(field),
          radar = type === "radarLine" || type === "radarArea",
          values = numbers(field);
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
  } else if (
    type === "rangeBar" ||
    type === "rangeArea" ||
    type === "boxPlot"
  ) {
    for (const [index, field] of fields.entries()) {
      const groups = statistics(rows, category, field),
        x = groups.map((group) => categoryValue(group.category)),
        s = style(field);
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
          [horizontal ? "x" : "y"]: groups.map(
            (group) => group.max - group.min,
          ),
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
  } else if (type === "waterfall") {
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
        connector: { line: { color: "#a1a1a1", width: 2 } },
        increasing: { marker: { color: options.palette[0] } },
        decreasing: { marker: { color: options.palette[1] ?? "#ffa03a" } },
        text: labelText(field, numbers(field)),
        showlegend: false,
      });
  } else if (hierarchy) {
    const field = fields[0],
      colorField = fields[1],
      dims = model.categories ?? [category],
      ids: string[] = [],
      parents: string[] = [],
      names: string[] = [],
      values: number[] = [],
      colors: (number | string)[] = [],
      seen = new Map<string, number>();
    for (const row of rows) {
      let parent = "";
      for (const [depth, dimension] of dims.entries()) {
        const name = categoryText(row[dimension]),
          id = `${parent}/${encodeURIComponent(name)}`;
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
          [0, "#ffa03a"],
          [0.5, "#e1cc00"],
          [1, "#459d55"],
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
  } else if (type === "heatmap") {
    const categories = categoryCoordinates,
      z = rows.map((row) => fields.map((field) => value(row, field)));
    data.push({
      type: "heatmap",
      x: fields.map(title),
      y: categories,
      z,
      colorscale: [
        [0, "#ffa03a"],
        [0.5, "#e1cc00"],
        [1, "#459d55"],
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
  } else if (stage) {
    const field = fields[0];
    if (field) {
      const s = style(field),
        values = numbers(field);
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
        const positive = values.map((value) => Math.max(0, value ?? 0)),
          sum = positive.reduce((a, b) => a + b, 0) || 1;
        let offset = 0;
        for (const [index, row] of rows.entries()) {
          const from = offset / sum,
            to = (offset + positive[index]) / sum;
          offset += positive[index];
          const left = 1 - to,
            right = to;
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
  } else {
    for (const [index, field] of fields.entries()) {
      const s = style(field),
        seriesType = resolvedType(index, field),
        values = numbers(field),
        bar =
          seriesType === "bar" || seriesType.toLowerCase().includes("column"),
        area = seriesType.toLowerCase().includes("area");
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
                color:
                  s?.stroke ??
                  (area ? stroke(field, index) : paint(field, index)),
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
                  .filter((field, index) =>
                    isBarType(resolvedType(index, field)),
                  ).length) *
              layout.meta.barStep,
        });
      data.push(trace);
    }
  }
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
        const axis = layout[key],
          domain = axis?.range?.map((value) =>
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
      const minimum = categoryScale
        ? -0.5
        : values.length
          ? Math.min(...values)
          : 0;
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
      ),
      reversed = previousRange?.[0] > previousRange?.[1];
    axis.range = values.map((value) =>
      axis.type === "date"
        ? new Date(Number(value)).toISOString()
        : Number(value),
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
    const fullX = layout.meta.workspaceDomains.xaxis as
        | [number, number]
        | undefined,
      view = layout.xaxis.range
        ?.map((value) =>
          layout.xaxis.type === "date" ? +new Date(value) : Number(value),
        )
        .sort((a, b) => a - b) as [number, number] | undefined;
    if (fullX && view) {
      const byAxis = new Map<string, Map<number, number[]>>(),
        stacks = new Map<string, number>();
      let bandwidth = 0;
      for (const trace of data) {
        if (
          trace.visible === "legendonly" ||
          !["bar", "scatter"].includes(trace.type)
        )
          continue;
        const key = `yaxis${String(trace.yaxis ?? "y").slice(1)}`,
          samples = byAxis.get(key) ?? new Map<number, number[]>();
        byAxis.set(key, samples);
        const bar = trace.type === "bar",
          area = trace.fill && trace.fill !== "none";
        if (bar)
          bandwidth = Math.max(
            bandwidth,
            layout.xaxis.type === "category"
              ? 0.7
              : (layout.meta.categoryInterval ??
                  Math.max(
                    0,
                    ...(Array.isArray(trace.width)
                      ? trace.width
                      : [trace.width ?? 0]),
                  )),
          );
        for (const [index, raw] of (trace.y ?? []).entries()) {
          const value = finite(raw),
            x =
              layout.xaxis.type === "date"
                ? +new Date(trace.x[index])
                : Number(trace.x[index]);
          if (value === null || !Number.isFinite(x)) continue;
          const values = samples.get(x) ?? [];
          samples.set(x, values);
          if (trace.stackgroup || (bar && layout.barmode === "relative")) {
            const stack = `${key}:${trace.stackgroup ?? "bar"}:${index}:${bar ? Math.sign(value) : "signed"}`,
              before = stacks.get(stack) ?? 0,
              after = before + value;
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
        const target = layout[key],
          domain = target?.range?.map(Number).sort((a, b) => a - b) as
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
          },
          ticks = niceNumericDomain(
            viewport,
            false,
            5,
            viewport[0],
            viewport[1],
            model.profile === "stock"
              ? Math.max(
                  2,
                  Math.floor(
                    (size.height - layout.margin.t - layout.margin.b) / 50,
                  ) + 1,
                )
              : undefined,
          ),
          labels = ticks.ticks.map((value) => chartAxisText(value, settings));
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
  return {
    data,
    layout,
    config: {
      displayModeBar: false,
      responsive: false,
      scrollZoom: false,
      displaylogo: false,
      doubleClick: "reset",
      editable: false,
      toImageButtonOptions: {
        format: "png",
        filename: options.title.text || "chart",
        width: size.width,
        height: size.height,
        scale: globalThis.devicePixelRatio || 1,
      },
    },
  };
}
function colorbar(model: ChartModel) {
  const legend = model.options!.gradientLegend,
    vertical = ["left", "right"].includes(legend.position);
  return {
    orientation: vertical ? "v" : "h",
    thickness: legend.thickness,
    lenmode: "pixels",
    len: legend.length,
    tickfont: font(legend.font),
    outlinewidth: 0,
    x:
      legend.position === "left"
        ? -0.1
        : legend.position === "right"
          ? 1.02
          : 0.5,
    y:
      legend.position === "top"
        ? 1.1
        : legend.position === "bottom"
          ? -0.15
          : 0.5,
    xanchor: vertical ? "left" : "center",
    yanchor: vertical ? "middle" : "top",
    reversescale: legend.reverse,
  };
}
