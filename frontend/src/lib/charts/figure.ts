import { transposeChartRows } from "./data";
import { createFigureAxes } from "./figure-axes";
import { cartesianFigureData } from "./figure-cartesian";
import { prepareFigureCategories } from "./figure-data";
import { decorateFigureLayout } from "./figure-decorations";
import { heatmapFigureData, hierarchyFigureData } from "./figure-hierarchy";
import { polarFigureData } from "./figure-polar";
import { scatterFigureData } from "./figure-scatter";
import { pieFigureData } from "./figure-sector";
import { prepareFigureSeries } from "./figure-series";
import { stageFigureData } from "./figure-stage";
import {
  histogramFigureData,
  rangeFigureData,
  waterfallFigureData,
} from "./figure-statistical";
import { finishFigureLayout } from "./figure-viewport";
import type { ChartColumn, ChartModel, ChartRow } from "./types";

export { alignChartBars, preciseChartLayout } from "./figure-dom";
export { resolveHistogramBins } from "./figure-statistical";

export type ChartFigure = {
  data: Record<string, any>[];
  layout: Record<string, any>;
  config: Record<string, any>;
};

export function createChartFigure(
  source: ChartRow[],
  sourceModel: ChartModel,
  columns: ChartColumn[] = [],
  size: { width: number; height: number } = { width: 600, height: 400 },
): ChartFigure {
  const projected = transposeChartRows(source, sourceModel);
  const model = projected.model;
  const rows = projected.rows;
  const options = model.options!;
  const type = model.chartType;
  const sourceData = {
    model,
    rows,
    columns,
    categories: prepareFigureCategories(model, rows, columns),
  };
  const series = prepareFigureSeries(model, rows, columns);
  const axes = createFigureAxes(sourceData, series, size);
  const { layout } = axes;
  decorateFigureLayout(model, layout, size);
  let data: Record<string, any>[];
  switch (type) {
    case "pie":
    case "donut":
      data = pieFigureData(sourceData, series, axes);
      break;
    case "scatter":
    case "bubble":
      data = scatterFigureData(sourceData, series, axes);
      break;
    case "histogram":
      data = histogramFigureData(sourceData, series, axes);
      break;
    case "radarLine":
    case "radarArea":
    case "radialBar":
    case "radialColumn":
    case "nightingale":
      data = polarFigureData(sourceData, series, axes);
      break;
    case "rangeBar":
    case "rangeArea":
    case "boxPlot":
      data = rangeFigureData(sourceData, series, axes);
      break;
    case "waterfall":
      data = waterfallFigureData(sourceData, series, axes);
      break;
    case "treemap":
    case "sunburst":
      data = hierarchyFigureData(sourceData, series, axes);
      break;
    case "heatmap":
      data = heatmapFigureData(sourceData, series, axes);
      break;
    case "funnel":
    case "coneFunnel":
    case "pyramid":
      data = stageFigureData(sourceData, series, axes);
      break;
    default:
      data = cartesianFigureData(sourceData, series, axes);
  }
  finishFigureLayout(sourceData, series, axes, data, size);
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
