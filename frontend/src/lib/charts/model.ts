import { merge } from "lodash";
import { controlStyleFamily } from "./control-bindings";
import { initializeStockOptions, initializeStockSeries } from "./stock";
import type {
  ChartAxis,
  ChartColumn,
  ChartFont,
  ChartModel,
  ChartOptions,
  ChartRenderOptions,
  ChartRow,
  ChartTheme,
  ChartType,
  SeriesOptions,
} from "./types";
import { chartTypes } from "./types";

export const chartPalette = [
  "#5090dc",
  "#ffa03a",
  "#459d55",
  "#34bfe1",
  "#e1cc00",
  "#9669cb",
  "#b5b5b5",
  "#bd5aa7",
  "#8a6224",
  "#ef5452",
];
export const chartStrokes = [
  "#74a8e6",
  "#ffbe70",
  "#6cb176",
  "#75d4ef",
  "#f6e559",
  "#aa86d8",
  "#a1a1a1",
  "#ce7ab9",
  "#997b52",
  "#ff7872",
];
export const lightChartStrokes = [
  "#2b5c95",
  "#cc6f10",
  "#1e652e",
  "#18859e",
  "#a69400",
  "#603c88",
  "#575757",
  "#7d2f6d",
  "#4f3508",
  "#a82529",
];
export const themeIsDark = (theme: string | ChartTheme | undefined) =>
  typeof theme === "string"
    ? theme === "dark"
    : String(theme?.baseTheme ?? "dark").includes("dark");
const font = (dark: boolean, size = 12): ChartFont => ({
  fontFamily: "Verdana, sans-serif",
  fontSize: size,
  color: dark ? "#fff" : "#181d1f",
  fontWeight: 400,
  fontStyle: "normal",
});
export const normalizeChartType = (value: string | undefined): ChartType => {
  if (chartTypes.some(([type]) => type === value)) return value as ChartType;
  const match = chartTypes.find(
    ([, label]) => label.toLowerCase() === value?.toLowerCase(),
  );
  return (
    match?.[0] ??
    (
      {
        bar: "groupedColumn",
        column: "groupedColumn",
        "radar-line": "radarLine",
        "radar-area": "radarArea",
        "radial-column": "radialColumn",
        "radial-bar": "radialBar",
        "range-bar": "rangeBar",
        "range-area": "rangeArea",
        "box-plot": "boxPlot",
        "cone-funnel": "coneFunnel",
        doughnut: "donut",
      } as Record<string, ChartType>
    )[value ?? ""] ??
    "groupedColumn"
  );
};
export const chartHasCartesianAxes = (type: ChartType) =>
  ![
    "pie",
    "donut",
    "radarLine",
    "radarArea",
    "radialBar",
    "radialColumn",
    "nightingale",
    "treemap",
    "sunburst",
    "funnel",
    "coneFunnel",
    "pyramid",
  ].includes(type);
export const chartHasGroupedCategoryAxis = (type: ChartType) =>
  chartHasCartesianAxes(type) &&
  !["scatter", "bubble", "histogram", "heatmap"].includes(type);
export function defaultAxis(dark: boolean, number = false): ChartAxis {
  return {
    type: number ? "number" : "category",
    enabled: true,
    position: number ? "left" : "bottom",
    title: "Axis Title",
    titleEnabled: false,
    reverse: false,
    grid: number,
    line: !number,
    ticks: false,
    rotation: 0,
    labelSpacing: 11,
    font: font(dark, 11),
    titleFont: font(dark, 13),
    titleSpacing: 25,
    tickSize: 6,
    crosshair: true,
  };
}
export function defaultSeries(dark: boolean): SeriesOptions {
  return {
    fillOpacity: 1,
    strokeOpacity: 1,
    strokeWidth: 2,
    lineDash: "solid",
    markers: false,
    markerShape: "circle",
    markerSize: 7,
    markerMaxSize: 30,
    markerStrokeWidth: 1,
    labels: false,
    labelFont: font(dark, 12),
    labelPlacement: "outside",
    tooltip: true,
    visible: true,
    secondaryAxis: false,
    shadow: false,
    shadowColor: "#00000080",
    shadowBlur: 5,
    shadowX: 3,
    shadowY: 3,
    capRatio: 0.5,
    whiskerWidth: 2,
    innerRadius: 0.7,
    calloutLabels: true,
    sectorLabels: false,
    sectorPosition: 0.5,
    calloutLength: 10,
    calloutOffset: 3,
    sectorSpacing: 0,
    stageLabels: true,
    dropoff: true,
    cornerRadius: 0,
    lineTension: 0,
  };
}
export function defaultOptions(dark = true): ChartOptions {
  return {
    title: {
      enabled: false,
      text: "Chart Title",
      font: font(dark, 12),
      spacing: 10,
    },
    subtitle: {
      enabled: false,
      text: "Subtitle",
      font: { ...font(dark, 13), color: dark ? "#7a7a7b" : "#707374" },
      spacing: 20,
    },
    padding: { top: 20, right: 20, bottom: 20, left: 20 },
    background: dark ? "#151518" : "#ffffff",
    backgroundVisible: true,
    legend: {
      enabled: true,
      enabledExplicit: false,
      position: "top",
      font: font(dark, 11),
      spacing: 20,
      itemPaddingX: 32,
      itemPaddingY: 8,
      markerSize: 11,
      markerPadding: 5,
      maxHeight: 50,
    },
    axes: { x: defaultAxis(dark), y: defaultAxis(dark, true) },
    series: {},
    palette: [...chartPalette],
    strokes: [...(dark ? chartStrokes : lightChartStrokes)],
    direction: "vertical",
    grouping: "grouped",
    tooltip: true,
    tooltipMode: "single",
    histogramBins: 0,
    navigator: { enabled: false, miniChart: false, height: 18, min: 0, max: 1 },
    zoom: {
      enabled: true,
      selecting: false,
      scrolling: true,
      step: 0.1,
      minVisibleItems: 4,
    },
    animation: { enabled: false, duration: 1000, durationCustom: false },
    crosshair: {
      label: false,
      snap: true,
      color: dark ? "#7a7a7b" : "#707374",
    },
    polarInnerRadius: 0,
    polarShape: "polygon",
    polarOrientation: "fixed",
    gradientLegend: {
      enabled: true,
      position: "right",
      reverse: false,
      thickness: 16,
      length: 200,
      spacing: 20,
      font: font(dark, 12),
    },
    themeParams: {},
    showToolbar: true,
    hiddenItems: [],
  };
}
export function columnField(column: ChartColumn) {
  return column.field ?? column.colId ?? "";
}
export function columnLabel(columns: ChartColumn[], field: string) {
  return (
    columns.find((column) => columnField(column) === field)?.headerName ??
    columns.find((column) => columnField(column) === field)?.label ??
    (field === "__category__" || field === "AG-GRID-DEFAULT-CATEGORY"
      ? "(None)"
      : field)
  );
}
export function inferColumns(rows: ChartRow[]): ChartColumn[] {
  return Object.keys(rows[0] ?? {})
    .filter((field) => !field.startsWith("__"))
    .map((field) => ({
      field,
      headerName: field,
      chartDataType: rows.some((row) => typeof row[field] === "number")
        ? "series"
        : "category",
      cellDataType: rows.some((row) => typeof row[field] === "number")
        ? "number"
        : rows.some((row) => typeof row[field] === "boolean")
          ? "boolean"
          : "text",
    }));
}
export function normalizeModel(
  input: Partial<ChartModel> = {},
  columns: ChartColumn[] = [],
  data: ChartRow[] = [],
  theme: "dark" | "light" | ChartTheme = "dark",
): ChartModel {
  const dark = input.profile === "stock" ? false : themeIsDark(theme),
    options = merge(defaultOptions(dark), input.options ?? {}),
    type = normalizeChartType(input.chartType),
    dims = columns.filter(
      (column) =>
        column.chartDataType === "category" || column.chartDataType === "time",
    ),
    numeric = columns
      .filter(
        (column) =>
          column.chartDataType === "series" ||
          (column.chartDataType !== "excluded" &&
            column.chartDataType !== "category" &&
            column.chartDataType !== "time" &&
            (column.cellDataType === "number" ||
              ["float", "integer"].includes(String(column.type)) ||
              data.some(
                (row) => typeof row[columnField(column)] === "number",
              ))),
      )
      .map(columnField);
  const selected = input.cellRange?.columns.map((column) =>
    typeof column === "string" ? column : column.getColId(),
  );
  const category =
      input.category ??
      dims
        .map(columnField)
        .find((field) => !selected || selected.includes(field)) ??
      columns
        .map(columnField)
        .find(
          (field) =>
            (!selected || selected.includes(field)) && !numeric.includes(field),
        ) ??
      "__category__",
    series = (
      input.series ??
      numeric.filter(
        (field) =>
          field !== category && (!selected || selected.includes(field)),
      )
    ).slice(
      0,
      input.switchCategorySeries
        ? undefined
        : [
              "pie",
              "histogram",
              "waterfall",
              "funnel",
              "coneFunnel",
              "pyramid",
            ].includes(type)
          ? 1
          : ["treemap", "sunburst"].includes(type)
            ? 2
            : undefined,
    );
  options.legend.enabledExplicit =
    input.options?.legend?.enabledExplicit ??
    input.options?.legend?.enabled !== undefined;
  if (!options.legend.enabledExplicit) {
    const pairs =
      type === "scatter"
        ? input.paired === false
          ? series.length - 1
          : Math.floor(series.length / 2)
        : type === "bubble"
          ? Math.floor(
              (series.length - (input.paired === false ? 1 : 0)) /
                (input.paired === false ? 2 : 3),
            )
          : series.length;
    options.legend.enabled = [
      "histogram",
      "heatmap",
      "treemap",
      "sunburst",
      "funnel",
      "coneFunnel",
      "pyramid",
    ].includes(type)
      ? false
      : ["pie", "donut", "waterfall"].includes(type)
        ? true
        : pairs > 1;
  }
  if (
    !input.options?.direction &&
    ["groupedBar", "stackedBar", "normalizedBar"].includes(type)
  )
    options.direction = "horizontal";
  if (!input.options?.grouping)
    options.grouping = type.startsWith("normalized")
      ? "normalized"
      : type.startsWith("stacked") || ["nightingale"].includes(type)
        ? "stacked"
        : "grouped";
  if (input.options?.tooltipMode === undefined)
    options.tooltipMode = [
      "groupedColumn",
      "stackedColumn",
      "normalizedColumn",
      "groupedBar",
      "stackedBar",
      "normalizedBar",
      "line",
      "stackedLine",
      "normalizedLine",
      "area",
      "stackedArea",
      "normalizedArea",
      "rangeBar",
      "rangeArea",
      "boxPlot",
      "columnLineCombo",
      "areaColumnCombo",
      "customCombo",
    ].includes(type)
      ? "shared"
      : "single";
  if (
    ["treemap", "sunburst", "heatmap"].includes(type) &&
    input.options?.padding?.bottom === undefined
  )
    options.padding.bottom = 10;
  if (!input.options?.polarShape)
    options.polarShape = ["radarLine", "radarArea"].includes(type)
      ? "polygon"
      : "circle";
  if (
    [
      "radarLine",
      "radarArea",
      "radialColumn",
      "radialBar",
      "nightingale",
    ].includes(type) &&
    !input.options
  ) {
    options.axes.x.labelSpacing = type === "radialBar" ? 5 : 10;
    options.axes.x.font.fontSize = type === "radialBar" ? 12 : 11;
    options.axes.y.font.fontSize = type === "radialBar" ? 11 : 12;
  }
  if (input.options?.polarInnerRadius === undefined)
    options.polarInnerRadius =
      type === "radialColumn" ? 0.5 : type === "radialBar" ? 0.2 : 0;
  if (
    options.direction === "horizontal" &&
    options.axes.x.type === "category" &&
    options.axes.y.type === "number"
  ) {
    const categoryAxis = options.axes.x,
      numberAxis = options.axes.y;
    options.axes.x = { ...numberAxis, position: "bottom" };
    options.axes.y = { ...categoryAxis, position: "left" };
  }
  if (
    options.direction === "vertical" &&
    options.axes.x.type === "number" &&
    options.axes.y.type === "category" &&
    !["scatter", "bubble", "heatmap", "histogram"].includes(type)
  ) {
    const categoryAxis = options.axes.y,
      numberAxis = options.axes.x;
    options.axes.x = { ...categoryAxis, position: "bottom" };
    options.axes.y = { ...numberAxis, position: "left" };
  }
  if (["scatter", "bubble"].includes(type) && !input.options) {
    options.axes.x.type = "number";
    options.axes.x.titleEnabled = options.axes.y.titleEnabled =
      type === "scatter";
    if (type === "scatter")
      for (const axis of Object.values(options.axes)) {
        axis.title = "";
        axis.titleFont = font(dark, 11);
        axis.titleSpacing = 10;
      }
  }
  if (
    ["scatter", "bubble", "histogram"].includes(type) &&
    input.options?.axes?.x?.grid === undefined
  )
    options.axes.x.grid = true;
  if (type === "heatmap" && !input.options) {
    options.axes.y.type = "category";
    options.axes.y.grid = false;
    options.axes.y.line = true;
  }
  if (chartHasGroupedCategoryAxis(type)) {
    const axis = options.axes[options.direction === "horizontal" ? "y" : "x"],
      grouped = input.groupedCategory === true;
    if (grouped !== Boolean(axis.groupedCategory)) {
      Object.assign(axis, {
        type: "category",
        groupedCategory: grouped,
        labelSpacing: grouped ? 10 : 11,
        ticks: grouped,
        grid: grouped,
        autoRotate: !grouped,
        rotation:
          grouped &&
          input.profile === "stock" &&
          options.direction !== "horizontal"
            ? -90
            : 0,
      });
    }
  }
  for (const [fieldIndex, field] of series.entries()) {
    const seriesType =
      input.seriesChartTypes?.find((item) => item.colId === field)?.chartType ??
      (type === "columnLineCombo"
        ? fieldIndex < Math.ceil(series.length / 2)
          ? "groupedColumn"
          : "line"
        : type === "areaColumnCombo"
          ? fieldIndex < Math.ceil(series.length / 2)
            ? "stackedArea"
            : "groupedColumn"
          : type === "customCombo"
            ? "line"
            : type);
    options.series[field] = merge(
      defaultSeries(dark),
      {
        strokeWidth: [
          "groupedColumn",
          "stackedColumn",
          "normalizedColumn",
          "groupedBar",
          "stackedBar",
          "normalizedBar",
          "histogram",
          "area",
          "stackedArea",
          "normalizedArea",
          "rangeBar",
          "pie",
          "donut",
          "radialBar",
          "radialColumn",
          "nightingale",
          "funnel",
          "coneFunnel",
          "pyramid",
          "treemap",
          "heatmap",
          "waterfall",
        ].includes(seriesType)
          ? 0
          : 2,
        fillOpacity: [
          "area",
          "stackedArea",
          "normalizedArea",
          "radarArea",
          "scatter",
          "bubble",
        ].includes(seriesType)
          ? 0.8
          : seriesType === "rangeArea"
            ? 0.7
            : 1,
        ...([
          "nightingale",
          "rangeArea",
          "scatter",
          "bubble",
          "histogram",
        ].includes(seriesType)
          ? { strokeWidth: 1 }
          : {}),
        ...([
          "radarLine",
          "radarArea",
          "line",
          "stackedLine",
          "normalizedLine",
          "area",
          "stackedArea",
          "normalizedArea",
        ].includes(seriesType)
          ? { markerStrokeWidth: 0 }
          : {}),
        ...(["pie", "donut"].includes(seriesType)
          ? { sectorLabels: true, labelFont: { color: options.background } }
          : {}),
        ...(seriesType === "treemap"
          ? { labelFont: { fontSize: 18, color: options.background } }
          : seriesType === "sunburst"
            ? {
                strokeWidth: 0,
                sectorSpacing: 2,
                labelFont: { fontSize: 14, color: options.background },
              }
            : seriesType === "heatmap"
              ? { labels: true, labelFont: { fontSize: 12 } }
              : {}),
        ...(seriesType === "histogram"
          ? { labelFont: { color: options.background } }
          : {}),
        ...(seriesType === "rangeBar" ? { labelPlacement: "inside" } : {}),
        ...(seriesType === "waterfall"
          ? { labelPlacement: "inside-center", shadowX: 0, shadowY: 0 }
          : {}),
        ...(seriesType === "rangeArea" ? { shadowX: 0, shadowY: 0 } : {}),
        markers: seriesType === "radarLine",
        ...(seriesType === "radarLine" || seriesType === "radarArea"
          ? { markerSize: 6 }
          : {}),
        ...(seriesType === "rangeArea"
          ? {
              markerSize: 6,
              markerStrokeWidth: 2,
              markers: false,
              fillOpacity: 0.7,
            }
          : {}),
        ...(["funnel", "coneFunnel", "pyramid", "treemap", "sunburst"].includes(
          type,
        )
          ? { labels: true }
          : {}),
        ...(seriesType === "radialBar" ||
        seriesType === "rangeBar" ||
        seriesType === "funnel" ||
        seriesType === "pyramid"
          ? { labelFont: { color: options.background } }
          : {}),
      },
      options.series[field] ?? {},
      options.seriesDefaults?.[controlStyleFamily(seriesType)] ?? {},
    );
    const specification = input.seriesChartTypes?.find(
      (item) => item.colId === field,
    );
    if (specification?.secondaryAxis !== undefined)
      options.series[field].secondaryAxis = specification.secondaryAxis;
    if (input.profile === "stock" && !input.options?.series?.[field]) {
      initializeStockSeries(options.series[field], type, seriesType);
      merge(
        options.series[field],
        options.seriesDefaults?.[controlStyleFamily(seriesType)] ?? {},
      );
    }
  }
  if (
    !input.options &&
    input.profile !== "stock" &&
    ["funnel", "coneFunnel", "pyramid"].includes(type)
  )
    for (const field of series) options.series[field].labels = false;
  if (input.profile === "stock" && !input.options)
    initializeStockOptions(options, type, series);
  if (!input.options)
    applyLegacyChartOptions(options, type, input.chartOptions, series);
  if (input.chartThemeName && input.appliedThemeName !== input.chartThemeName) {
    options.background = dark ? "#151518" : "#ffffff";
    for (const node of [
      options.title.font,
      options.subtitle.font,
      options.legend.font,
      options.axes.x.font,
      options.axes.y.font,
      options.axes.x.titleFont,
      options.axes.y.titleFont,
      options.gradientLegend.font,
    ])
      if (["#fff", "#ffffff", "#181d1f", "#151518"].includes(node.color))
        node.color = dark ? "#fff" : "#181d1f";
    for (const field of series) {
      const style = options.series[field],
        explicit =
          options.seriesDefaults?.[controlStyleFamily(type)]?.labelFont?.color;
      if (
        explicit === undefined &&
        ["#fff", "#ffffff", "#181d1f", "#151518"].includes(
          style.labelFont.color,
        )
      )
        style.labelFont.color = [
          "pie",
          "donut",
          "rangeBar",
          "radialBar",
          "funnel",
          "pyramid",
          "treemap",
          "sunburst",
          "histogram",
        ].includes(type)
          ? options.background
          : dark
            ? "#fff"
            : "#181d1f";
    }
  }
  if (typeof theme !== "string") {
    if (theme.palette?.fills?.length) options.palette = theme.palette.fills;
    if (theme.palette?.strokes?.length) options.strokes = theme.palette.strokes;
    const previousParams = options.themeParams;
    const params = theme.params ?? {};
    if (
      typeof params.backgroundColor === "string" &&
      (!input.options ||
        options.background ===
          (previousParams.backgroundColor ?? (dark ? "#151518" : "#ffffff")))
    )
      options.background = params.backgroundColor;
    if (
      typeof params.padding === "number" &&
      (!input.options ||
        Object.values(options.padding).every(
          (value) => value === previousParams.padding,
        ))
    )
      options.padding = {
        top: params.padding,
        right: params.padding,
        bottom: params.padding,
        left: params.padding,
      };
    for (const node of [
      options.title.font,
      options.subtitle.font,
      options.legend.font,
      options.axes.x.font,
      options.axes.y.font,
      options.axes.x.titleFont,
      options.axes.y.titleFont,
      options.gradientLegend.font,
      ...(options.polarTitle ? [options.polarTitle.font] : []),
      ...Object.values(options.series).map((series) => series.labelFont),
      ...Object.values(options.series).flatMap((series) =>
        [series.calloutFont, series.sectorFont, series.stageFont].filter(
          (font): font is ChartFont => Boolean(font),
        ),
      ),
    ]) {
      if (
        typeof params.fontFamily === "string" &&
        node.fontFamily === (previousParams.fontFamily ?? "Verdana, sans-serif")
      )
        node.fontFamily = params.fontFamily;
      if (
        (typeof params.fontWeight === "string" ||
          typeof params.fontWeight === "number") &&
        node.fontWeight === (previousParams.fontWeight ?? 400)
      )
        node.fontWeight = params.fontWeight;
      if (
        typeof params.textColor === "string" &&
        node.color === (previousParams.textColor ?? (dark ? "#fff" : "#181d1f"))
      )
        node.color = params.textColor;
    }
    if (typeof params.fontSize === "number") {
      const oldSize = Number(previousParams.fontSize ?? 12),
        size = params.fontSize,
        resize = (node: ChartFont, factor = 1) => {
          if (node.fontSize === Math.round(oldSize * factor))
            node.fontSize = Math.round(size * factor);
        };
      resize(options.subtitle.font, 1.1);
      resize(options.axes.x.titleFont, 1.1);
      resize(options.axes.y.titleFont, 1.1);
      resize(options.gradientLegend.font);
      if (options.polarTitle) resize(options.polarTitle.font, 1.1);
      if (
        [
          "radarLine",
          "radarArea",
          "radialColumn",
          "radialBar",
          "nightingale",
        ].includes(type)
      )
        resize(options.axes[type === "radialBar" ? "x" : "y"].font);
      for (const field of series) {
        const style = options.series[field];
        for (const node of [
          style.calloutFont,
          style.sectorFont,
          style.stageFont,
        ])
          if (node) resize(node);
        const family = controlStyleFamily(type),
          override = options.seriesDefaults?.[family]?.labelFont,
          factor = type === "treemap" ? 1.5 : type === "sunburst" ? 7 / 6 : 1;
        if (
          override?.fontSize === undefined &&
          !(
            Array.isArray(input.renderSeries) &&
            input.renderSeries.some(
              (item) =>
                (item.yKey ?? item.angleKey ?? item.sizeKey) === field &&
                item.label?.fontSize !== undefined,
            )
          )
        )
          resize(options.series[field].labelFont, factor);
      }
    }
    if (!input.options && ["treemap", "sunburst"].includes(type))
      for (const field of series) {
        options.series[field].labelFont.color = String(
          params.backgroundColor ?? options.background,
        );
      }
    options.themeParams = { ...previousParams, ...params };
    options.backgroundImage = theme.backgroundImage ?? options.backgroundImage;
  }
  if (!input.options && typeof theme !== "string")
    applyLegacyChartOptions(options, type, theme.overrides, series);
  if (input.profile === "stock" && type === "waterfall")
    for (const field of series) {
      const style = options.series[field],
        before =
          (
            input.options?.themeParams.neutral as
              | { stroke?: string }
              | undefined
          )?.stroke ?? "#575757",
        next =
          (options.themeParams.neutral as { stroke?: string } | undefined)
            ?.stroke ?? "#575757";
      if (
        options.seriesDefaults?.waterfall?.connectorColor === undefined &&
        (style.connectorColor === undefined || style.connectorColor === before)
      )
        style.connectorColor = next;
    }
  if (
    input.pivotChart &&
    ["line", "stackedLine", "normalizedLine"].includes(type)
  )
    for (const field of series) {
      const style = options.series[field],
        present = data.map((row) => {
          const value = row[field];
          return (
            value !== null &&
            value !== undefined &&
            value !== "" &&
            Number.isFinite(Number(value))
          );
        });
      if (
        !style.markersExplicit &&
        present.some(
          (visible, index) =>
            visible && !present[index - 1] && !present[index + 1],
        )
      )
        style.markers = true;
    }
  if (
    input.seriesContext &&
    series.length === 1 &&
    !options.legend.enabledExplicit
  )
    options.legend.enabled = true;
  return {
    ...input,
    savedCustomSeriesChartTypes:
      input.savedCustomSeriesChartTypes ??
      (type === "customCombo" ? input.seriesChartTypes : undefined),
    appliedThemeName: input.chartThemeName ?? input.appliedThemeName,
    chartId: input.chartId ?? crypto.randomUUID(),
    chartType: type,
    category,
    categories:
      ["treemap", "sunburst"].includes(type) &&
      input.categories?.includes(category)
        ? input.categories
        : [category],
    series,
    aggFunc: input.aggFunc ?? "none",
    options,
  };
}
export function modelFromRenderOptions(
  render: ChartRenderOptions,
): Partial<ChartModel> {
  const first = render.series?.[0] ?? {},
    type = normalizeChartType(String(first.type ?? "bar")),
    series = [
      ...new Set(
        (render.series ?? [])
          .flatMap((item) =>
            ["scatter", "bubble"].includes(String(item.type))
              ? [
                  item.xKey,
                  item.yKey,
                  ...(item.type === "bubble" ? [item.sizeKey] : []),
                ]
              : [
                  item.yKey ??
                    item.angleKey ??
                    item.sizeKey ??
                    item.yHighKey ??
                    item.colorKey,
                ],
          )
          .filter(Boolean)
          .map(String),
      ),
    ],
    options = defaultOptions(themeIsDark(render.theme));
  options.showToolbar = false;
  if (
    ["single", "shared", "compact"].includes(
      String(render.tooltip?.mode ?? first.tooltip?.mode),
    )
  )
    options.tooltipMode = (render.tooltip?.mode ??
      first.tooltip?.mode) as ChartOptions["tooltipMode"];
  if (render.tooltip?.enabled !== undefined)
    options.tooltip = render.tooltip.enabled;
  options.backgroundVisible = render.background?.visible !== false;
  options.background = render.background?.fill ?? options.background;
  Object.assign(options.padding, render.padding);
  Object.assign(options.legend, {
    enabled: render.legend?.enabled ?? true,
    enabledExplicit: render.legend?.enabled !== undefined,
    position: render.legend?.position ?? "top",
    spacing: render.legend?.spacing ?? 20,
    maxHeight: render.legend?.maxHeight ?? 50,
    markerSize: render.legend?.item?.marker?.size ?? 11,
    itemPaddingX: render.legend?.item?.paddingX ?? 10,
    itemPaddingY: render.legend?.item?.paddingY ?? 3,
  });
  if (render.title)
    options.title = {
      ...options.title,
      enabled: render.title.enabled ?? Boolean(render.title.text),
      text: render.title.text ?? "",
      font: { ...options.title.font, ...render.title },
    };
  if (render.subtitle)
    options.subtitle = {
      ...options.subtitle,
      enabled: render.subtitle.enabled ?? Boolean(render.subtitle.text),
      text: render.subtitle.text ?? "",
      font: { ...options.subtitle.font, ...render.subtitle },
    };
  if (render.background?.image)
    options.backgroundImage = {
      enabled: true,
      url: String(render.background.image.url ?? ""),
      ...render.background.image,
    };
  for (const item of render.series ?? []) {
    const field = String(
        item.yKey ??
          item.angleKey ??
          item.sizeKey ??
          item.yHighKey ??
          item.colorKey ??
          "",
      ),
      style = defaultSeries(true);
    Object.assign(style, {
      type: item.type,
      fill: item.fill,
      stroke: item.stroke,
      fillOpacity: item.fillOpacity ?? 1,
      strokeWidth: item.strokeWidth ?? style.strokeWidth,
      labels: item.label?.enabled ?? false,
      markers: item.marker?.enabled ?? ["line", "radarLine"].includes(type),
      markersExplicit: item.marker?.enabled !== undefined,
      markerShape: item.shape ?? item.marker?.shape ?? "circle",
      markerSize: item.size ?? item.marker?.size ?? 7,
      markerMaxSize: item.maxSize ?? item.marker?.maxSize ?? 30,
      ...(["scatter", "bubble"].includes(type)
        ? { markerStrokeWidth: item.strokeWidth ?? 1 }
        : {}),
      innerRadius: item.innerRadiusRatio ?? 0.7,
      calloutLabels: item.calloutLabel?.enabled ?? true,
      sectorLabels: item.sectorLabel?.enabled ?? false,
      tooltip: item.tooltip?.enabled ?? true,
    });
    if (item.title || item.yName)
      (style as SeriesOptions & { name?: string }).name =
        item.title ?? item.yName;
    if (item.label) Object.assign(style.labelFont, item.label);
    if (item.label?.formatter)
      (style as any).labelFormatter = item.label.formatter;
    if (item.item)
      style.items = Object.fromEntries(
        Object.entries(item.item).map(([key, value]) => [
          key,
          waterfallItemOptions(value as Record<string, any>, style.labelFont),
        ]),
      );
    if (item.tooltip?.renderer)
      (style as any).tooltipRenderer = item.tooltip.renderer;
    options.series[field] = style;
  }
  for (const axis of render.axes ?? []) {
    const target =
      options.axes[
        ["bottom", "top"].includes(String(axis.position)) ? "x" : "y"
      ];
    Object.assign(target, {
      type: axis.type ?? target.type,
      position: axis.position ?? target.position,
      min: axis.min,
      max: axis.max,
      reverse: axis.reverse ?? false,
      title: axis.title?.text ?? "",
      titleEnabled: axis.title?.enabled ?? false,
      grid: axis.gridLine?.enabled ?? target.grid,
      enabled: axis.label?.enabled ?? target.enabled,
      line: axis.line?.enabled ?? target.line,
      lineWidth: axis.line?.width ?? target.lineWidth,
      lineColor: axis.line?.stroke ?? target.lineColor,
      gridColor: axis.gridLine?.style?.[0]?.stroke ?? target.gridColor,
      gridWidth: axis.gridLine?.style?.[0]?.strokeWidth ?? target.gridWidth,
      gridDashLength:
        axis.gridLine?.style?.[0]?.lineDash?.[0] ?? target.gridDashLength,
      ticks: axis.tick?.enabled ?? target.ticks,
      tickSize: axis.tick?.size ?? target.tickSize,
      tickWidth: axis.tick?.width ?? target.tickWidth,
      tickColor: axis.tick?.stroke ?? target.tickColor,
      labelSpacing: axis.label?.spacing ?? target.labelSpacing,
      labelMinSpacing: axis.label?.minSpacing ?? target.labelMinSpacing,
      labelAvoidCollisions:
        axis.label?.avoidCollisions ?? target.labelAvoidCollisions,
      format: axis.label?.format ?? target.format,
      titleSpacing: axis.title?.spacing ?? target.titleSpacing,
      crosshair: axis.crosshair?.enabled ?? target.crosshair,
      rotation: axis.label?.rotation ?? 0,
      rotationExplicit: typeof axis.label?.rotation === "number",
      autoRotate: axis.label?.autoRotate ?? target.autoRotate,
    });
    if (axis.label) Object.assign(target.font, axis.label);
    if (axis.title) Object.assign(target.titleFont, axis.title);
    if (axis.label?.formatter) (target as any).formatter = axis.label.formatter;
    if (axis.crosshair?.label?.renderer)
      (target as any).crosshairLabelRenderer = axis.crosshair.label.renderer;
  }
  applyLegacyChartOptions(options, type, render.theme?.overrides, series);
  return {
    chartType: type,
    category: String(
      first.labelKey ?? first.calloutLabelKey ?? first.xKey ?? "__category__",
    ),
    paired: ["scatter", "bubble"].includes(type)
      ? (render.series ?? []).every(
          (item, index, all) => index === 0 || item.xKey !== all[0].xKey,
        )
      : undefined,
    renderSeries: render.series,
    series,
    options,
  };
}

export function applyLegacyChartOptions(
  options: ChartOptions,
  type: ChartType,
  overrides: Record<string, any> | undefined,
  fields: string[],
) {
  if (!overrides) return;
  const family =
    (
      {
        groupedColumn: "bar",
        stackedColumn: "bar",
        normalizedColumn: "bar",
        groupedBar: "bar",
        stackedBar: "bar",
        normalizedBar: "bar",
        stackedLine: "line",
        normalizedLine: "line",
        stackedArea: "area",
        normalizedArea: "area",
        radarLine: "radar-line",
        radarArea: "radar-area",
        radialColumn: "radial-column",
        radialBar: "radial-bar",
        rangeBar: "range-bar",
        rangeArea: "range-area",
        boxPlot: "box-plot",
        coneFunnel: "cone-funnel",
      } as Record<string, string>
    )[type] ?? type;
  const settings = merge({}, overrides.common ?? {}, overrides[family] ?? {});
  if (settings.tooltip?.enabled !== undefined)
    options.tooltip = settings.tooltip.enabled;
  if (["single", "shared", "compact"].includes(settings.tooltip?.mode))
    options.tooltipMode = settings.tooltip.mode;
  for (const key of ["title", "subtitle"] as const)
    if (settings[key]) {
      const value = settings[key];
      Object.assign(options[key], {
        enabled: value.enabled ?? options[key].enabled,
        text: value.text ?? options[key].text,
        spacing: value.spacing ?? options[key].spacing,
      });
      Object.assign(
        options[key].font,
        Object.fromEntries(
          ["fontFamily", "fontSize", "fontWeight", "fontStyle", "color"]
            .filter((name) => value[name] !== undefined)
            .map((name) => [name, value[name]]),
        ),
      );
    }
  if (settings.padding) Object.assign(options.padding, settings.padding);
  if (settings.background)
    Object.assign(options, {
      background: settings.background.fill ?? options.background,
      backgroundVisible:
        settings.background.visible ?? options.backgroundVisible,
    });
  if (settings.legend) {
    const value = settings.legend;
    for (const key of ["enabled", "position", "spacing", "maxHeight"] as const)
      if (value[key] !== undefined) (options.legend as any)[key] = value[key];
    if (value.item) {
      options.legend.itemPaddingX =
        value.item.paddingX ?? options.legend.itemPaddingX;
      options.legend.itemPaddingY =
        value.item.paddingY ?? options.legend.itemPaddingY;
      options.legend.markerSize =
        value.item.marker?.size ?? options.legend.markerSize;
      options.legend.markerPadding =
        value.item.marker?.padding ?? options.legend.markerPadding;
      Object.assign(options.legend.font, value.item.label ?? {});
    }
  }
  if (settings.navigator)
    Object.assign(options.navigator, {
      ...settings.navigator,
      miniChart:
        settings.navigator.miniChart?.enabled ??
        settings.navigator.miniChartEnabled ??
        options.navigator.miniChart,
    });
  if (settings.zoom)
    Object.assign(options.zoom, {
      enabled: settings.zoom.enabled ?? options.zoom.enabled,
      step: settings.zoom.scrollingStep ?? options.zoom.step,
      minVisibleItems:
        settings.zoom.minVisibleItems ?? options.zoom.minVisibleItems,
    });
  if (settings.animation) Object.assign(options.animation, settings.animation);
  for (const key of ["x", "y"] as const) {
    const axis = options.axes[key],
      polar = [
        "radarLine",
        "radarArea",
        "radialColumn",
        "radialBar",
        "nightingale",
      ].includes(type),
      axisType = polar
        ? key === "x"
          ? type === "radialBar"
            ? "angle-number"
            : "angle-category"
          : type === "radialBar"
            ? "radius-category"
            : "radius-number"
        : axis.groupedCategory
          ? "grouped-category"
          : axis.type,
      legacy =
        settings.axes?.[axisType] ??
        (!polar
          ? settings.axes?.[key === "x" ? "category" : "number"]
          : undefined);
    if (!legacy) continue;
    Object.assign(axis, {
      min: legacy.min ?? axis.min,
      max: legacy.max ?? axis.max,
      reverse: legacy.reverse ?? axis.reverse,
      grid: legacy.gridLine?.enabled ?? axis.grid,
      line: legacy.line?.enabled ?? axis.line,
      lineWidth: legacy.line?.width ?? axis.lineWidth,
      lineColor: legacy.line?.stroke ?? axis.lineColor,
      gridColor: legacy.gridLine?.style?.[0]?.stroke ?? axis.gridColor,
      gridWidth: legacy.gridLine?.style?.[0]?.strokeWidth ?? axis.gridWidth,
      gridDashLength:
        legacy.gridLine?.style?.[0]?.lineDash?.[0] ?? axis.gridDashLength,
      ticks: legacy.tick?.enabled ?? axis.ticks,
      tickSize: legacy.tick?.size ?? axis.tickSize,
      tickWidth: legacy.tick?.width ?? axis.tickWidth,
      tickColor: legacy.tick?.stroke ?? axis.tickColor,
      titleEnabled: legacy.title?.enabled ?? axis.titleEnabled,
      title: legacy.title?.text ?? axis.title,
      titleSpacing: legacy.title?.spacing ?? axis.titleSpacing,
      crosshair: legacy.crosshair?.enabled ?? axis.crosshair,
      enabled: legacy.label?.enabled ?? axis.enabled,
      rotation: legacy.label?.rotation ?? axis.rotation,
      rotationExplicit:
        typeof legacy.label?.rotation === "number" || axis.rotationExplicit,
      autoRotate: legacy.label?.autoRotate ?? axis.autoRotate,
      labelSpacing: legacy.label?.spacing ?? axis.labelSpacing,
      labelMinSpacing: legacy.label?.minSpacing ?? axis.labelMinSpacing,
      labelAvoidCollisions:
        legacy.label?.avoidCollisions ?? axis.labelAvoidCollisions,
      format: legacy.label?.format ?? axis.format,
    });
    if (legacy.label) Object.assign(axis.font, legacy.label);
    if (legacy.title) Object.assign(axis.titleFont, legacy.title);
    if (legacy.label?.formatter)
      (axis as any).formatter = legacy.label.formatter;
    if (legacy.crosshair?.label?.renderer)
      (axis as any).crosshairLabelRenderer = legacy.crosshair.label.renderer;
  }
  for (const field of fields) {
    const series = options.series[field],
      value = settings.series;
    if (!series || !value) continue;
    for (const key of [
      "fill",
      "stroke",
      "fillOpacity",
      "strokeOpacity",
      "strokeWidth",
      "visible",
      "capRatio",
    ] as const)
      if (value[key] !== undefined) (series as any)[key] = value[key];
    series.labels = value.label?.enabled ?? series.labels;
    if (value.label) Object.assign(series.labelFont, value.label);
    series.markers = value.marker?.enabled ?? series.markers;
    if (value.marker?.enabled !== undefined) series.markersExplicit = true;
    series.markerSize = value.marker?.size ?? series.markerSize;
    series.markerShape = value.marker?.shape ?? series.markerShape;
    if (["scatter", "bubble"].includes(type)) {
      series.markerShape = value.shape ?? series.markerShape;
      series.markerSize = value.size ?? series.markerSize;
      series.markerMaxSize = value.maxSize ?? series.markerMaxSize;
      series.markerStrokeWidth = value.strokeWidth ?? series.markerStrokeWidth;
    }
    series.innerRadius = value.innerRadiusRatio ?? series.innerRadius;
    series.calloutLabels = value.calloutLabel?.enabled ?? series.calloutLabels;
    series.sectorLabels = value.sectorLabel?.enabled ?? series.sectorLabels;
    series.tooltip = value.tooltip?.enabled ?? series.tooltip;
    if (value.tooltip?.renderer)
      (series as any).tooltipRenderer = value.tooltip.renderer;
    if (value.label?.formatter)
      (series as any).labelFormatter = value.label.formatter;
    if (value.item)
      series.items = Object.fromEntries(
        Object.entries(value.item).map(([key, item]) => [
          key,
          waterfallItemOptions(item as Record<string, any>, series.labelFont),
        ]),
      );
  }
}

function waterfallItemOptions(
  value: Record<string, any>,
  font: SeriesOptions["labelFont"],
): Partial<SeriesOptions> {
  const { label, ...style } = value;
  return {
    ...style,
    ...(label?.enabled !== undefined ? { labels: label.enabled } : {}),
    ...(label
      ? {
          labelFont: {
            ...font,
            ...Object.fromEntries(
              ["fontFamily", "fontSize", "fontWeight", "fontStyle", "color"]
                .filter((key) => label[key] !== undefined)
                .map((key) => [key, label[key]]),
            ),
          },
        }
      : {}),
    ...(label?.placement !== undefined
      ? { labelPlacement: label.placement }
      : {}),
    ...(label?.padding !== undefined ? { labelPadding: label.padding } : {}),
    ...(label?.formatter ? { labelFormatter: label.formatter } : {}),
  };
}

export function transitionChartType(
  previous: ChartModel,
  next: ChartModel,
  theme: "dark" | "light" | ChartTheme = previous.options?.background ===
  "#ffffff"
    ? "light"
    : "dark",
  overrides?: Partial<ChartOptions>,
): ChartModel {
  next = { ...next, options: merge({}, previous.options, next.options ?? {}) };
  if (previous.chartType === next.chartType) return next;
  const cartesian =
      chartHasCartesianAxes(previous.chartType) &&
      chartHasCartesianAxes(next.chartType),
    fresh = normalizeModel(
      {
        ...next,
        options: undefined,
        controlValues: undefined,
        seriesChartTypes:
          next.chartType === "customCombo" ? next.seriesChartTypes : undefined,
        familyOptions: undefined,
        ...(next.chartThemeOverrides
          ? { chartOptions: undefined, chartThemeOverrides: undefined }
          : {}),
      },
      [],
      [],
      theme,
    ),
    retained: Partial<ChartOptions> = {
      animation: next.options!.animation,
      showToolbar: next.options!.showToolbar,
    };
  if (cartesian) {
    retained.navigator = next.options!.navigator;
    retained.zoom = next.options!.zoom;
    retained.crosshair = next.options!.crosshair;
    retained.axes = {
      x: {
        ...fresh.options!.axes.x,
        crosshair: next.options!.axes.x.crosshair,
      },
      y: {
        ...fresh.options!.axes.y,
        crosshair: next.options!.axes.y.crosshair,
      },
    };
  }
  if (previous.pivotChart && next.pivotChart)
    retained.series = Object.fromEntries(
      (next.series ?? []).map((field) => {
        const style = next.options!.series[field];
        return [
          field,
          {
            markerSize: style.markerSize,
            markerShape: style.markerShape,
            markerMaxSize: style.markerMaxSize,
            markerStrokeWidth: style.markerStrokeWidth,
            ...(style.markersExplicit
              ? { markers: style.markers, markersExplicit: true }
              : {}),
          },
        ];
      }),
    ) as ChartOptions["series"];
  return {
    ...fresh,
    seriesGroupType: fresh.options!.grouping,
    options: merge({}, fresh.options, retained, overrides ?? {}),
  };
}
