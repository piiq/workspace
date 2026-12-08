import type {
  ChartFont,
  ChartOptions,
  ChartType,
  SeriesOptions,
} from "./types";

const font = (size = 12, color = "#181d1f"): ChartFont => ({
  fontFamily: "Verdana, sans-serif",
  fontSize: size,
  fontWeight: 400,
  fontStyle: "normal",
  color,
});

export function initializeStockOptions(
  options: ChartOptions,
  type: ChartType,
  fields: string[],
) {
  options.background = "#ffffff";
  options.backgroundVisible = true;
  options.padding = { top: 40, right: 20, bottom: 20, left: 20 };
  options.title = { ...options.title, font: font(17), spacing: 20 };
  options.subtitle = {
    ...options.subtitle,
    font: font(13, "#707374"),
    spacing: 20,
  };
  Object.assign(options.legend, {
    position: "bottom",
    spacing: 30,
    font: font(),
    markerSize: 15,
    markerPadding: 8,
    itemPaddingX: 16,
    itemPaddingY: 8,
    maxHeight: 0,
  });
  Object.assign(options.gradientLegend, {
    position: ["treemap", "sunburst", "heatmap"].includes(type)
      ? "right"
      : "bottom",
    length: ["treemap", "sunburst", "heatmap"].includes(type) ? 200 : 100,
    font: font(),
  });
  options.themeParams = {
    ...options.themeParams,
    foregroundColor: "#181d1f",
    textColor: "#181d1f",
    backgroundColor: "#ffffff",
    axisColor: "#b4b6b6",
    gridLineColor: "#e8e8e9",
    chromeBackgroundColor: "#fafafb",
    borderColor: "rgba(24,29,31,0.15)",
    subtleTextColor: "#707374",
  };
  options.zoom.minVisibleItems = 2;
  options.animation.enabled = true;
  for (const axis of Object.values(options.axes)) {
    axis.font = font();
    axis.titleFont = font(13);
    axis.title = "";
    axis.titleSpacing = 25;
    axis.lineColor = "#b4b6b6";
    axis.lineWidth = axis.type === "number" ? 0 : 1;
    axis.gridColor = "#e8e8e9";
    axis.tickColor = "#b4b6b6";
  }
  if (["scatter", "bubble"].includes(type))
    options.axes.x.titleEnabled = options.axes.y.titleEnabled = false;
  if (options.polarTitle)
    options.polarTitle = { ...options.polarTitle, font: font(13), spacing: 10 };
  const nonCartesian = [
    "pie",
    "donut",
    "scatter",
    "bubble",
    "radarLine",
    "radarArea",
    "radialColumn",
    "radialBar",
    "nightingale",
    "treemap",
    "sunburst",
    "heatmap",
    "funnel",
    "coneFunnel",
    "pyramid",
  ];
  options.tooltipMode =
    !nonCartesian.includes(type) &&
    !["histogram", "waterfall"].includes(type) &&
    fields.length > 1 &&
    fields.length < 4
      ? "shared"
      : "single";
}
export function initializeStockSeries(
  style: SeriesOptions,
  type: ChartType,
  seriesType = style.type ?? type,
) {
  const white = [
    "bar",
    "groupedColumn",
    "stackedColumn",
    "normalizedColumn",
    "groupedBar",
    "stackedBar",
    "normalizedBar",
    "radialBar",
    "rangeBar",
    "funnel",
    "pyramid",
  ].includes(seriesType);
  style.labelFont = font(12, white ? "white" : "#181d1f");
  if (type === "treemap" || type === "sunburst")
    style.labelFont = font(type === "treemap" ? 18 : 14, "white");
  style.calloutFont = font();
  style.sectorFont = font(12, "white");
  style.sectorLabels = false;
  style.calloutOffset = 3;
  style.shadowX = style.shadowY = 3;
  if (
    ["line", "stackedLine", "normalizedLine", "radarLine"].includes(seriesType)
  )
    style.markers = true;
  if (type === "heatmap") style.labels = false;
  if (["funnel", "coneFunnel", "pyramid"].includes(type)) style.labels = true;
}
