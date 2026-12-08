import { seriesValueLabel, transposeChartRows } from "./data";
import { chartAxisText, measureChartLabel } from "./layout";
import { chartHasCartesianAxes, columnLabel } from "./model";
import {
  paintFor,
  polygonPath,
  sceneCategoryLabel,
  sceneMark,
  sceneText,
  type Box,
  type ChartScene,
} from "./scene";
import { drawStatisticalScene, drawWaterfallScene } from "./scene-cartesian";
import { drawHierarchyScene } from "./scene-hierarchy";
import { attachSceneMotion } from "./scene-motion";
import { drawPieScene } from "./scene-pie";
import { drawPolarScene } from "./scene-polar";
import type { ChartColumn, ChartModel, ChartRow } from "./types";

export function createSpecializedScene(
  source: ChartRow[],
  sourceModel: ChartModel,
  columns: ChartColumn[],
  size: { width: number; height: number },
): ChartScene | undefined {
  if (
    ![
      "funnel",
      "coneFunnel",
      "pyramid",
      "rangeBar",
      "rangeArea",
      "boxPlot",
      "waterfall",
      "pie",
      "donut",
      "treemap",
      "sunburst",
      "heatmap",
      "radarLine",
      "radarArea",
      "radialBar",
      "radialColumn",
      "nightingale",
    ].includes(sourceModel.chartType)
  )
    return;
  const { rows, model } = transposeChartRows(source, sourceModel),
    options = model.options!,
    padding = options.padding,
    titleHeight = options.title.enabled
      ? options.title.font.fontSize + options.title.spacing
      : 0,
    subtitleHeight = options.subtitle.enabled
      ? options.subtitle.font.fontSize + options.subtitle.spacing
      : 0;
  const plot = {
      x: padding.left,
      y: padding.top + titleHeight + subtitleHeight,
      width: Math.max(1, size.width - padding.left - padding.right),
      height: Math.max(
        1,
        size.height -
          padding.top -
          padding.bottom -
          titleHeight -
          subtitleHeight,
      ),
    },
    scene: ChartScene = {
      ...size,
      plot,
      nodes: [],
      marks: [],
      background: options.backgroundVisible ? options.background : undefined,
      backgroundImage: options.backgroundImage,
    };
  if (options.title.enabled)
    sceneText(
      scene,
      options.title.text,
      size.width / 2,
      padding.top,
      options.title.font,
      "center",
      "top",
    );
  if (options.subtitle.enabled)
    sceneText(
      scene,
      options.subtitle.text,
      size.width / 2,
      padding.top + titleHeight,
      options.subtitle.font,
      "center",
      "top",
    );
  if (
    !rows.length ||
    (!model.series?.length &&
      !["treemap", "sunburst"].includes(model.chartType))
  )
    return scene;
  if (["treemap", "sunburst", "heatmap"].includes(model.chartType))
    drawHierarchyScene(scene, rows, model, columns);
  else if (
    [
      "radarLine",
      "radarArea",
      "radialBar",
      "radialColumn",
      "nightingale",
    ].includes(model.chartType)
  )
    drawPolarScene(scene, rows, model, columns);
  else if (["pie", "donut"].includes(model.chartType))
    drawPieScene(scene, rows, model, columns);
  else if (["rangeBar", "rangeArea", "boxPlot"].includes(model.chartType))
    drawStatisticalScene(scene, rows, model, columns);
  else if (model.chartType === "waterfall")
    drawWaterfallScene(scene, rows, model);
  else drawStages(scene, rows, model, columns);
  scene.interaction = {
    nearest: chartHasCartesianAxes(model.chartType)
      ? options.tooltipMode === "shared"
        ? "category"
        : "item"
      : "exact",
    horizontal: options.direction === "horizontal",
  };
  if (chartHasCartesianAxes(model.chartType))
    scene.interaction.crosshair = {
      xPosition: options.axes.x.position,
      yPosition: options.axes.y.position,
      x: options.axes.x.crosshair,
      y: options.axes.y.crosshair,
      snap: options.crosshair?.snap ?? true,
      label: options.crosshair?.label ?? false,
      color: options.crosshair?.color ?? "#7a7a7b",
      background: options.background,
      foreground: options.axes.x.font.color,
      labelBackground: options.themeParams.crosshairLabelBackgroundColor as
        | string
        | undefined,
      labelColor: options.themeParams.crosshairLabelTextColor as
        | string
        | undefined,
      font: {
        fontFamily: String(
          options.themeParams.fontFamily ?? "Verdana, sans-serif",
        ),
        fontSize: Number(options.themeParams.fontSize ?? 12),
        color: options.background,
        fontWeight: (options.themeParams.fontWeight as string | number) ?? 400,
      },
      labels: (mark, point) => {
        const format = (
            axis: typeof options.axes.x,
            value: unknown,
            fallback: string,
          ) => {
            const renderer = (
                axis as typeof axis & {
                  crosshairLabelRenderer?: (params: {
                    value: unknown;
                  }) => unknown;
                }
              ).crosshairLabelRenderer,
              result = renderer?.({ value });
            return result == null
              ? fallback
              : String(
                  typeof result === "object"
                    ? ((result as { text?: unknown }).text ?? "")
                    : result,
                );
          },
          horizontal = options.direction === "horizontal",
          axis = horizontal ? options.axes.x : options.axes.y,
          categoryAxis = horizontal ? options.axes.y : options.axes.x,
          category = format(
            categoryAxis,
            mark.row[model.category ?? "__category__"],
            sceneCategoryLabel(mark.row, model, columns),
          );
        if (model.chartType === "heatmap")
          return [columnLabel(columns, mark.field), category];
        let value =
          model.chartType === "rangeBar"
            ? (Number(mark.detail?.min) + Number(mark.detail?.max)) / 2
            : mark.value;
        if (options.crosshair?.snap === false) {
          const range = (scene.domains?.numericViewport ??
              scene.domains?.[horizontal ? "x" : "y"]) as
              | [number, number]
              | undefined,
            p = scene.plot;
          if (range) {
            let ratio = horizontal
              ? (point.x - p.x) / p.width
              : 1 - (point.y - p.y) / p.height;
            if (axis.reverse) ratio = 1 - ratio;
            value = range[0] + ratio * (range[1] - range[0]);
          }
        }
        const number = format(axis, value, chartAxisText(value, axis));
        return horizontal ? [number, category] : [category, number];
      },
    };
  for (const mark of scene.marks)
    mark.detail = {
      ...mark.detail,
      tooltipEnabled:
        options.tooltip && options.series[mark.field]?.tooltip !== false,
      highlightEnabled:
        !["rangeArea", "radarLine", "radarArea"].includes(model.chartType) ||
        options.series[mark.field]?.markers,
    };
  attachSceneMotion(scene, model, source);
  return scene;
}
function drawStages(
  scene: ChartScene,
  rows: ChartRow[],
  model: ChartModel,
  columns: ChartColumn[],
) {
  const options = model.options!,
    type = model.chartType,
    field = model.series![0],
    style = options.series[field],
    horizontal = options.direction === "horizontal",
    category = model.category ?? "__category__",
    label = (row: ChartRow) => sceneCategoryLabel(row, model, columns),
    font = style.stageFont ?? {
      ...options.axes.x.font,
      fontSize: Number(options.themeParams.fontSize ?? 12),
      color: String(options.themeParams.textColor ?? "#fff"),
    },
    labels = rows.map(label),
    context = document.createElement("canvas").getContext("2d")!;
  context.font = `${font.fontStyle ?? "normal"} ${font.fontWeight ?? 400} ${font.fontSize}px ${font.fontFamily}`;
  context.textAlign = "right";
  const labelSpace = !style.stageLabels
      ? 0
      : type === "pyramid"
        ? Math.max(
            0,
            ...labels.map((text) => context.measureText(text).width),
          ) + 12
        : Math.ceil(
            Math.max(
              0,
              ...labels.map(
                (text) => context.measureText(text).actualBoundingBoxLeft,
              ),
            ) + 11,
          ),
    bottomLabels =
      !horizontal || !style.stageLabels
        ? 0
        : type === "pyramid"
          ? Math.ceil(font.fontSize * 1.15) + 12
          : Math.ceil(
              Math.max(
                0,
                ...labels.map((text) => measureChartLabel(text, font).height),
              ),
            ) + 11;
  const p: Box = {
    x: scene.plot.x + (horizontal ? 0 : labelSpace),
    y: scene.plot.y + (type === "coneFunnel" ? 20 : 0),
    width: scene.plot.width - (horizontal ? 0 : labelSpace),
    height: scene.plot.height - bottomLabels - (type === "coneFunnel" ? 40 : 0),
  };
  if (type !== "pyramid") scene.plot = p;
  const values = rows.map((row) => Number(row[field]) || 0),
    maximum = Math.max(1, ...values.map(Math.abs)),
    total = values.reduce((sum, value) => sum + value, 0) || 1,
    paint = paintFor(model, field, 0),
    fill = paint.fill!,
    span = horizontal ? p.width : p.height,
    across = horizontal ? p.height : p.width,
    band = span / Math.max(1, rows.length - 0.25),
    barSize = band * 0.75,
    coneColors =
      model.profile === "stock" &&
      Array.isArray(options.themeParams.secondSequentialColors)
        ? (options.themeParams.secondSequentialColors as string[])
        : [
            "#5090dc",
            "#4882c6",
            "#4073b0",
            "#38659a",
            "#305684",
            "#28486e",
            "#203a58",
            "#182b42",
          ];
  let cumulative = 0;
  const stageLabels = { ...scene, nodes: [] as typeof scene.nodes },
    valueLabels = { ...scene, nodes: [] as typeof scene.nodes };
  const polygon = (
    points: number[][],
    color: string,
    mark?: number,
    opacity = 1,
  ) =>
    scene.nodes.push({
      kind: "path",
      d: polygonPath(
        points.map(([a, b]) =>
          horizontal ? [p.x + b, p.y + a] : [p.x + a, p.y + b],
        ),
      ),
      paint: {
        ...paint,
        fill: color,
        stroke: style.stroke ?? (type === "funnel" ? paint.stroke : color),
        fillOpacity:
          type === "funnel" && mark === undefined
            ? opacity
            : opacity * style.fillOpacity,
        ...(type === "funnel" && mark === undefined
          ? {
              strokeWidth: style.dropoffStrokeWidth ?? 0,
              strokeOpacity: style.dropoffStrokeOpacity ?? 1,
              dash:
                style.dropoffDashLength === undefined
                  ? []
                  : [style.dropoffDashLength],
            }
          : {}),
      },
      mark,
    });
  for (const [index, row] of rows.entries()) {
    const value = values[index],
      rawWidth = (Math.abs(value) / maximum) * across,
      left = Math.round((across - rawWidth) / 2),
      right = Math.round((across + rawWidth) / 2),
      at = Math.round(index * band),
      mark = sceneMark(scene, row, field, value, {
        highlightFill: type !== "coneFunnel",
      });
    if (type === "funnel") {
      polygon(
        [
          [left, at],
          [right, at],
          [right, at + Math.floor(barSize)],
          [left, at + Math.floor(barSize)],
        ],
        fill,
        mark,
      );
      if (index < rows.length - 1 && style.dropoff) {
        const nextWidth = (Math.abs(values[index + 1]) / maximum) * across,
          nextLeft = Math.round((across - nextWidth) / 2),
          nextRight = Math.round((across + nextWidth) / 2);
        polygon(
          [
            [left, at + Math.floor(barSize)],
            [right, at + Math.floor(barSize)],
            [nextRight, Math.round((index + 1) * band)],
            [nextLeft, Math.round((index + 1) * band)],
          ],
          fill,
          undefined,
          style.dropoffOpacity ?? 0.2,
        );
      }
    } else if (type === "coneFunnel") {
      if (index < rows.length - 1 && style.dropoff) {
        const nextWidth = (Math.abs(values[index + 1]) / maximum) * across,
          nextLeft = Math.round((across - nextWidth) / 2),
          nextRight = Math.round((across + nextWidth) / 2),
          start = (index / Math.max(1, rows.length - 1)) * span,
          end = ((index + 1) / Math.max(1, rows.length - 1)) * span;
        polygon(
          [
            [left, start],
            [right, start],
            [nextRight, end],
            [nextLeft, end],
          ],
          coneColors[index % coneColors.length],
          mark,
        );
      }
    } else {
      const spacing = 2,
        available = span - spacing * (rows.length - 1),
        a = (cumulative / total) * available + spacing * index,
        b = ((cumulative + value) / total) * available + spacing * index;
      let top = (a / span) * across,
        bottom = (b / span) * across;
      if ((options.axes.x.reverse !== horizontal) !== !!style.reverse) {
        top = across - top;
        bottom = across - bottom;
      }
      polygon(
        [
          [(across - top) / 2, a],
          [(across + top) / 2, a],
          [(across + bottom) / 2, b],
          [(across - bottom) / 2, b],
        ],
        options.palette[index % options.palette.length],
        mark,
      );
      cumulative += value;
    }
    const center =
      type === "pyramid"
        ? ((cumulative - value / 2) / total) * (span - 2 * (rows.length - 1)) +
          index * 2
        : type === "coneFunnel"
          ? (index / Math.max(1, rows.length - 1)) * span
          : Math.floor(index * band + barSize / 2);
    if (style.stageLabels)
      sceneText(
        stageLabels,
        label(row),
        horizontal ? p.x + center : p.x - (type === "pyramid" ? 12 : 11),
        horizontal
          ? p.y +
              p.height +
              (type === "coneFunnel" ? 20 : 0) +
              (type === "pyramid" ? 12 : 11)
          : p.y + center,
        font,
        horizontal ? "center" : "right",
        horizontal ? "top" : "middle",
      );
    if (style.labels)
      sceneText(
        valueLabels,
        seriesValueLabel(model, row, field, value, String(value)),
        horizontal
          ? p.x +
              (type === "funnel" ? at + Math.floor(barSize) / 2 : center) -
              (type === "coneFunnel" ? 4 : 0)
          : p.x + (type !== "pyramid" ? (left + right) / 2 : across / 2),
        horizontal
          ? p.y + (type !== "pyramid" ? (left + right) / 2 : across / 2)
          : p.y +
              (type === "funnel" ? at + Math.floor(barSize) / 2 : center) -
              (type === "coneFunnel" ? 4 : 0),
        style.labelFont,
        type === "coneFunnel" && horizontal ? "right" : "center",
        type === "coneFunnel" && !horizontal ? "bottom" : "middle",
      );
  }
  scene.nodes.push(
    ...(type === "pyramid"
      ? [...valueLabels.nodes, ...stageLabels.nodes]
      : [...stageLabels.nodes, ...valueLabels.nodes]),
  );
  if (type === "funnel")
    scene.nodes = [
      ...scene.nodes.filter(
        (node) => node.kind === "path" && node.mark === undefined,
      ),
      ...scene.nodes.filter(
        (node) => node.kind === "path" && node.mark !== undefined,
      ),
      ...scene.nodes.filter((node) => node.kind === "text"),
    ];
}
