import { categoryText } from "./data";
import type { FigureData } from "./figure-data";
import type { FigureSeries } from "./figure-series";
import { font } from "./figure-style";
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
import { columnLabel } from "./model";
import { chartColors, chartColorsForBackground } from "./theme-colors";
import type { ChartAxis } from "./types";

function secondaryNumericDomain(
  values: number[],
  count: number,
  settings: ChartAxis,
  zero: boolean,
) {
  const raw = values.filter(Number.isFinite);
  let low = settings.min ?? Math.min(...raw);
  let high = settings.max ?? Math.max(...raw);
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
  const intervals = count - 1;
  const magnitude = 10 ** Math.floor(Math.log10((high - Math.floor(low)) / intervals));
  const start = Math.floor(Math.floor(low) / magnitude) * magnitude;
  const target = (high - start) / intervals;
  const power = 10 ** Math.floor(Math.log10(target));
  const step = [1, 2, 5, 10].find((factor) => factor * power >= target)! * power;
  const aligned = Math.floor(start / step) * step;
  const alignedEnd = aligned + step * intervals;
  const min = aligned <= low && alignedEnd >= high ? aligned : start;
  const max = min + step * intervals;
  return {
    min,
    max,
    ticks: Array.from({ length: count }, (_, index) =>
      Number((min + step * index).toPrecision(14)),
    ),
  };
}
export function createFigureAxes(
  source: FigureData,
  series: FigureSeries,
  size: { width: number; height: number },
) {
  const { model, rows, columns } = source;
  const {
    field: category,
    column: categoryColumn,
    isDate: categoryIsDate,
    labels,
    grouped: groupedCategory,
    coordinates: categoryCoordinates,
    domainLabels: categoryDomainLabels,
    domainCoordinates: categoryDomainCoordinates,
  } = source.categories;
  const options = model.options!;
  const type = model.chartType;
  const {
    fields,
    horizontal,
    normalized,
    stacked,
    resolvedType,
    isBarType,
    title,
    paint,
    stroke,
    style,
    value,
  } = series;
  const categoryLabel = (
    value: unknown,
    index: number,
    axis = options.axes[options.direction === "horizontal" ? "y" : "x"],
  ) => {
    const typed = categoryIsDate && typeof value === "number" ? new Date(value) : value;
    const formatter = (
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
        ? typed.toISOString().slice(0, 19).replace("T", " ").replace(" 00:00:00", "")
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
  const layout: Record<string, any> = {
    width: Math.max(1, size.width),
    height: Math.max(1, size.height),
    paper_bgcolor: options.backgroundVisible ? options.background : "rgba(0,0,0,0)",
    plot_bgcolor: options.backgroundVisible ? options.background : "rgba(0,0,0,0)",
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
    dragmode: options.zoom.enabled ? (options.zoom.selecting ? "zoom" : "pan") : false,
    hoverlabel: {
      bgcolor: String(
        options.themeParams.chromeBackgroundColor ?? chartColors.dark.chrome,
      ),
      bordercolor: String(options.themeParams.borderColor ?? chartColors.dark.border),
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
          chartColorsForBackground(options.background).plotGridLine,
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
          chartColorsForBackground(options.background).plotAxis,
      ),
    zeroline: false,
    ticks: axis.ticks ? "outside" : "",
    ticklen: axis.tickSize,
    tickwidth: axis.tickWidth ?? 1,
    tickcolor:
      axis.tickColor ??
      axis.lineColor ??
      String(options.themeParams.axisColor ?? chartColors.dark.plotAxis),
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
    spikecolor: options.crosshair?.color ?? chartColors.dark.subtleText,
  });
  layout.xaxis = axis(options.axes.x, horizontal || xy || type === "histogram");
  layout.yaxis = axis(options.axes.y, (!horizontal && type !== "heatmap") || xy);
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
      const side = settings.position ?? (direction === "x" ? "bottom" : "left");
      const margin =
        side === "top" ? "t" : side === "right" ? "r" : direction === "x" ? "b" : "l";
      const span =
        direction === "x"
          ? size.width - layout.margin.l - layout.margin.r
          : size.height - layout.margin.t - layout.margin.b;
      const grouped = layoutGroupedCategoryAxis(
        categoryDomainLabels,
        settings,
        span,
        direction,
      );
      const title = settings.titleEnabled
        ? Math.ceil(settings.titleFont.fontSize * 1.15) + (settings.titleSpacing ?? 10)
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
    const side = settings.position ?? (direction === "x" ? "bottom" : "left");
    const margin =
      side === "top" ? "t" : side === "right" ? "r" : direction === "x" ? "b" : "l";
    const rotation =
      direction === "x"
        ? resolveChartAxisRotation(
            settings,
            texts,
            size.width - layout.margin.l - layout.margin.r,
            ordinaryCartesian &&
              !horizontal &&
              fields.every((field, index) => !isBarType(resolvedType(index, field))),
          )
        : settings.rotation;
    const automatic = rotation !== settings.rotation;
    const extent = settings.enabled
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
        Math.ceil(settings.titleFont.fontSize * 1.15) + (settings.titleSpacing ?? 10);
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
    !["heatmap", "histogram", "rangeBar", "rangeArea", "boxPlot", "waterfall"].includes(
      type,
    );
  const seriesAxis = series.axisAssignments;
  if (ordinaryCartesian && fields.length) {
    const valueAxis = options.axes[horizontal ? "x" : "y"];
    const plotValueAxis = layout[horizontal ? "xaxis" : "yaxis"];
    const primaryFields = fields.filter((field) => !style(field)?.secondaryAxis);
    const secondaryFields = fields.filter((field) => style(field)?.secondaryAxis);
    const axisFields = primaryFields.length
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
                .reduce((sum, field) => sum + Math.max(0, value(row, field) ?? 0), 0),
              axisFields
                .filter((field) => style(field)?.visible !== false)
                .reduce((sum, field) => sum + Math.min(0, value(row, field) ?? 0), 0),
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
    );
    const hasBars = fields.some((field, index) =>
      isBarType(resolvedType(index, field)),
    );
    const scaleValues = normalized
      ? rows.flatMap((row) => {
          const values = fields.map((field) => value(row, field) ?? 0);
          const total = values.reduce((sum, value) => sum + Math.abs(value), 0) || 1;
          return [
            (values.reduce((sum, value) => sum + Math.max(0, value), 0) / total) * 100,
            (values.reduce((sum, value) => sum + Math.min(0, value), 0) / total) * 100,
          ];
        })
      : numbers;
    const categorySettings = options.axes[horizontal ? "y" : "x"];
    const stockTickLimit =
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
        resolvedType(fields.indexOf(field), field).toLowerCase().includes("line"),
      ),
      stockTickLimit ?? 5,
      valueAxis.min,
      valueAxis.max,
      stockTickLimit,
    );
    Object.assign(plotValueAxis, {
      autorange: false,
      range: valueAxis.reverse ? [domain.max, domain.min] : [domain.min, domain.max],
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
        .filter(Number.isFinite);
      const sorted = [...new Set(coordinates)].sort((a, b) => a - b);
      const interval =
        sorted.length > 1
          ? Math.min(...sorted.slice(1).map((value, index) => value - sorted[index]))
          : 1;
      const bounds =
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
            ? niceTimeDomain(bounds, count, categoryStyle.min, categoryStyle.max)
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
              ((value - ticks[index - 1]) / (categoryDomain.max - categoryDomain.min)) *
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
          .filter((value) => value !== null) as number[];
        const secondaryLineOnly = resolvedType(fields.indexOf(field), field)
          .toLowerCase()
          .includes("line");
        const secondary = secondaryNumericDomain(
          secondaryValues,
          domain.ticks.length,
          valueAxis,
          !secondaryLineOnly,
        );
        const key = `yaxis${index + 2}`;
        const before = layout.margin.r;
        const offset = rightOffset ? rightOffset + 15 : 0;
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
          ticktext: secondary.ticks.map((value) => chartAxisText(value, valueAxis)),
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
    if (!groupedCategory && categoryIsDate && categoryAxis.type === "category") {
      const span = horizontal
        ? size.height - layout.margin.t - layout.margin.b
        : size.width - layout.margin.l - layout.margin.r;
      const ticks = layoutCategoryAxisTicks(
        categoryLabels,
        categoryStyle,
        span,
        categoryAxis.range,
        horizontal ? "y" : "x",
      );
      categoryAxis.tickvals = ticks.indices.map(
        (index) => categoryDomainCoordinates[index],
      );
      categoryAxis.ticktext = ticks.indices.map((index) => categoryLabels[index]);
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
            : 0;
        const difference = extent(ticks.rotation) - extent(categoryAxis.tickangle);
        const side = categoryStyle.position === "top" ? "t" : "b";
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
              style(field)?.visible !== false && isBarType(resolvedType(index, field)),
          ).length;
      const plotSpan = horizontal
        ? size.height - layout.margin.t - layout.margin.b
        : size.width - layout.margin.l - layout.margin.r;
      const coordinateStep =
        categoryAxis.type === "category" ? 1 : layout.meta.categoryInterval;
      const step =
        categoryAxis.type === "category"
          ? plotSpan / Math.max(1, categoryDomainLabels.length)
          : (plotSpan * coordinateStep) /
            (layout.meta.categoryDomain[1] -
              layout.meta.categoryDomain[0] +
              coordinateStep);
      const categoryWidth = step * (groupedCategory ? 0.6 : 0.7);
      const groupStep =
        count === 1
          ? Math.floor(categoryWidth)
          : Math.floor(categoryWidth / (count - 0.1));
      const groupWidth = count === 1 ? groupStep : Math.round(groupStep * 0.9);
      const groupStart =
        count === 1 ? 0 : Math.round((categoryWidth - groupStep * (count - 0.1)) / 2);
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
                  (layout.meta.categoryDomain[1] - layout.meta.categoryDomain[0])) /
                plotSpan,
              barOffset:
                ((-Math.floor(step / Math.max(1, count)) / 2 +
                  Math.round(
                    (step -
                      Math.floor(step / Math.max(1, count)) * Math.max(1, count)) /
                      2,
                  )) *
                  (layout.meta.categoryDomain[1] - layout.meta.categoryDomain[0])) /
                plotSpan,
              barStep:
                (Math.floor(step / Math.max(1, count)) *
                  (layout.meta.categoryDomain[1] - layout.meta.categoryDomain[0])) /
                plotSpan,
            }),
      };
    }
  }
  return {
    layout,
    categoryAxis,
    ordinaryCartesian,
    axisReservations,
    reserveAxis,
    categoryLabel,
  };
}
export type FigureAxes = ReturnType<typeof createFigureAxes>;
