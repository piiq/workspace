import { axisHitBounds } from "./axis-hit-bounds";
import {
  chartAxisLabelAlignment,
  chartAxisSpace,
  chartAxisText,
  measureChartAxisLabel,
  niceNumericDomain,
  niceTimeDomain,
  resolveChartAxisRotation,
} from "./layout";
import { sceneText, type ChartScene } from "./scene";
import { automaticNumericViewport } from "./scene-auto-zoom";
import type { ChartModel } from "./types";

export function cartesianLayout(
  scene: ChartScene,
  model: ChartModel,
  labels: string[],
  values: number[],
  area = false,
  categoryValues: unknown[] = labels,
  categoryNumericValues?: number[][],
) {
  const firstAxisNode = scene.nodes.length;
  const options = model.options!,
    horizontal = options.direction === "horizontal",
    xAxis = { ...options.axes.x },
    yAxis = { ...options.axes.y },
    numberAxis = horizontal ? xAxis : yAxis,
    categoryAxis = horizontal ? yAxis : xAxis,
    continuous = categoryAxis.type !== "category",
    numberView = options.zoom[horizontal ? "rangeX" : "rangeY"],
    stockTickLimit =
      model.profile === "stock" && !horizontal
        ? Math.max(
            2,
            Math.floor(
              ((horizontal ? scene.plot.width : scene.plot.height) -
                chartAxisSpace(
                  categoryAxis,
                  labels,
                  horizontal ? "y" : "x",
                  horizontal ? scene.plot.height : scene.plot.width,
                  area,
                ) -
                (!horizontal && options.navigator.enabled
                  ? options.navigator.height +
                    10 +
                    (options.navigator.miniChart ? 17 : 0)
                  : 0)) /
                50,
            ) + 1,
          )
        : undefined,
    domain = niceNumericDomain(
      values,
      false,
      stockTickLimit ?? 5,
      numberAxis.min,
      numberAxis.max,
      stockTickLimit,
    ),
    p = { ...scene.plot };
  const toNumber = (value: unknown) =>
      value instanceof Date
        ? +value
        : value !== "" && Number.isFinite(Number(value))
          ? Number(value)
          : Date.parse(String(value)),
    categories = categoryValues.map(toNumber),
    distinctCategories = [...new Set(categories.filter(Number.isFinite))].sort(
      (a, b) => a - b,
    ),
    categoryInterval =
      distinctCategories.length > 1
        ? Math.min(
            ...distinctCategories
              .slice(1)
              .map((value, index) => value - distinctCategories[index]),
          )
        : 1,
    continuousBars = continuous && !area,
    categoryMin = categoryAxis.min,
    categoryMax = categoryAxis.max,
    categoryDomainValues =
      continuousBars && !horizontal && categoryAxis.type === "number"
        ? [
            Math.min(...distinctCategories) - categoryInterval / 2,
            Math.max(...distinctCategories) + categoryInterval / 2,
          ]
        : categories.filter(Number.isFinite),
    categoryReverse =
      categoryAxis.reverse !== (horizontal && categoryAxis.type === "number"),
    categoryText = (value: number) =>
      chartAxisText(
        categoryAxis.type === "time" ? new Date(value) : value,
        categoryAxis,
      );
  let categoryDomain = continuous
    ? niceNumericDomain(
        categoryDomainValues,
        false,
        5,
        categoryMin,
        categoryMax,
      )
    : {
        min: area ? 0 : -0.5,
        max: area ? Math.max(1, labels.length - 1) : labels.length - 0.5,
        ticks: labels.map((_, i) => i),
      };
  if (continuous) {
    const span = horizontal ? p.height : p.width;
    for (const count of [5, 4, 3, 2]) {
      categoryDomain =
        categoryAxis.type === "time"
          ? niceTimeDomain(
              categoryDomainValues,
              count,
              categoryMin,
              categoryMax,
            )
          : niceNumericDomain(
              categoryDomainValues,
              false,
              count,
              categoryMin,
              categoryMax,
            );
      if (
        categoryAxis.type === "time" &&
        categoryDomain.ticks.length > 6 &&
        count > 2
      )
        continue;
      const positions = categoryDomain.ticks.map((value) => ({
        position:
          ((value - categoryDomain.min) /
            (categoryDomain.max - categoryDomain.min || 1)) *
          span,
        size: measureChartAxisLabel(
          categoryText(value),
          categoryAxis.font,
          horizontal ? "y" : "x",
          categoryAxis.rotation,
          categoryAxis.position,
        )[horizontal ? "spanHeight" : "spanWidth"],
      }));
      if (
        horizontal ||
        positions.every(
          (item, i) =>
            i === 0 ||
            item.position - positions[i - 1].position >=
              (item.size + positions[i - 1].size) / 2 + 4,
        )
      )
        break;
    }
  }
  const categoryView = options.zoom[horizontal ? "rangeY" : "rangeX"]?.map(
      toNumber,
    ) ?? [
      categoryDomain.min +
        (options.navigator.enabled ? options.navigator.min : 0) *
          (categoryDomain.max - categoryDomain.min),
      categoryDomain.min +
        (options.navigator.enabled ? options.navigator.max : 1) *
          (categoryDomain.max - categoryDomain.min),
    ],
    autoView =
      !horizontal && !numberView && categoryNumericValues
        ? automaticNumericViewport(
            continuous ? categories : labels.map((_, index) => index),
            categoryNumericValues,
            [categoryDomain.min, categoryDomain.max],
            [domain.min, domain.max],
            categoryView as [number, number],
            area ? 0 : continuous ? categoryInterval : 0.7,
          )
        : undefined,
    numericView = numberView?.map(Number) ?? autoView,
    visibleDomain = numericView
      ? niceNumericDomain(numericView, false, 5, numericView[0], numericView[1])
      : domain,
    numericLabels = visibleDomain.ticks.map((value) =>
      chartAxisText(value, numberAxis),
    );
  const categoryLabels = continuous
      ? categoryDomain.ticks.map(categoryText)
      : labels,
    xLabels = horizontal ? numericLabels : categoryLabels,
    yLabels = horizontal ? categoryLabels : numericLabels,
    xTick = xAxis.ticks ? xAxis.tickSize : 0,
    yTick = yAxis.ticks ? yAxis.tickSize : 0;
  xAxis.rotation = resolveChartAxisRotation(
    xAxis,
    xLabels,
    p.width,
    !horizontal && area,
  );
  const autoX = xAxis.rotation !== options.axes.x.rotation;
  const left = yAxis.enabled
      ? Math.ceil(
          Math.max(
            0,
            ...yLabels.map(
              (label) =>
                measureChartAxisLabel(
                  label,
                  yAxis.font,
                  "y",
                  yAxis.rotation,
                  yAxis.position,
                ).width,
            ),
          ) +
            yAxis.labelSpacing +
            yTick,
        )
      : 0,
    bottom = xAxis.enabled
      ? Math.ceil(
          Math.max(
            0,
            ...xLabels.map(
              (label) =>
                measureChartAxisLabel(
                  label,
                  xAxis.font,
                  "x",
                  xAxis.rotation,
                  xAxis.position,
                  autoX,
                ).height,
            ),
          ) +
            xAxis.labelSpacing +
            xTick,
        )
      : 0;
  const ySpace =
      left +
      (yAxis.titleEnabled
        ? Math.ceil(yAxis.titleFont.fontSize * 1.15) +
          (yAxis.titleSpacing ?? 10)
        : 0),
    xSpace =
      bottom +
      (xAxis.titleEnabled
        ? Math.ceil(xAxis.titleFont.fontSize * 1.15) +
          (xAxis.titleSpacing ?? 10)
        : 0);
  if (yAxis.position !== "right") p.x += ySpace;
  if (xAxis.position === "top") p.y += xSpace;
  p.width -= ySpace;
  p.height -= xSpace;
  if (options.navigator.enabled)
    p.height -=
      options.navigator.height + 10 + (options.navigator.miniChart ? 17 : 0);
  scene.plot = p;
  const range = horizontal ? [p.x, p.x + p.width] : [p.y + p.height, p.y],
    map = (value: number) =>
      range[numberAxis.reverse ? 1 : 0] +
      ((value - visibleDomain.min) /
        (visibleDomain.max - visibleDomain.min || 1)) *
        (range[numberAxis.reverse ? 0 : 1] - range[numberAxis.reverse ? 1 : 0]);
  const categoryStart = horizontal ? p.y : p.x,
    categoryEnd = horizontal ? p.y + p.height : p.x + p.width,
    span = categoryEnd - categoryStart,
    view = options.zoom[horizontal ? "rangeY" : "rangeX"];
  const min = view ? toNumber(view[0]) : categoryDomain.min,
    max = view ? toNumber(view[1]) : categoryDomain.max,
    minRatio = view
      ? (min - categoryDomain.min) /
        (categoryDomain.max - categoryDomain.min || 1)
      : options.navigator.enabled
        ? options.navigator.min
        : 0,
    maxRatio = view
      ? (max - categoryDomain.min) /
        (categoryDomain.max - categoryDomain.min || 1)
      : options.navigator.enabled
        ? options.navigator.max
        : 1,
    expanded = span / Math.max(0.001, maxRatio - minRatio),
    start = categoryStart - minRatio * expanded,
    end = start + expanded,
    categoryStep = expanded / Math.max(1, labels.length),
    categoryInset = (expanded - categoryStep * (labels.length - 0.3)) / 2,
    categoryBand = categoryStep * 0.7;
  const center = (index: number) =>
    continuous
      ? start +
        (categoryReverse
          ? 1 -
            (categories[index] - categoryDomain.min) /
              (categoryDomain.max - categoryDomain.min || 1)
          : (categories[index] - categoryDomain.min) /
            (categoryDomain.max - categoryDomain.min || 1)) *
          (end - start)
      : area
        ? start +
          (labels.length > 1 ? index / (labels.length - 1) : 0.5) *
            (end - start)
        : start + categoryInset + categoryStep * index + categoryBand / 2;
  const grid =
      numberAxis.gridColor ??
      String(
        options.themeParams.gridLineColor ??
          (options.background === "#ffffff" ? "#e6e6e6" : "#515153"),
      ),
    line =
      categoryAxis.lineColor ??
      String(
        options.themeParams.axisColor ??
          (options.background === "#ffffff" ? "#bfbfbf" : "#c1c1c2"),
      );
  const tick = (axis: typeof xAxis, coordinate: number, x: boolean) => {
    if (!axis.ticks) return;
    const side = x
        ? xAxis.position === "top"
          ? p.y
          : p.y + p.height
        : yAxis.position === "right"
          ? p.x + p.width
          : p.x,
      delta =
        axis.tickSize *
        (x
          ? xAxis.position === "top"
            ? -1
            : 1
          : yAxis.position === "right"
            ? 1
            : -1);
    scene.nodes.push({
      kind: "path",
      d: x
        ? `M${coordinate},${side}v${delta}`
        : `M${side},${coordinate}h${delta}`,
      paint: {
        stroke: axis.tickColor ?? axis.lineColor ?? line,
        strokeWidth: axis.tickWidth ?? 1,
      },
    });
  };
  if (numberAxis.line)
    scene.nodes.push({
      kind: "path",
      d: horizontal
        ? `M${p.x},${xAxis.position === "top" ? p.y : p.y + p.height}H${p.x + p.width}`
        : `M${yAxis.position === "right" ? p.x + p.width : p.x},${p.y}V${p.y + p.height}`,
      paint: {
        stroke: numberAxis.lineColor ?? line,
        strokeWidth: numberAxis.lineWidth ?? 1,
      },
    });
  for (const value of visibleDomain.ticks) {
    const coordinate = Math.floor(map(value));
    if (
      coordinate < (horizontal ? p.x : p.y) - 1 ||
      coordinate > (horizontal ? p.x + p.width : p.y + p.height) + 1
    )
      continue;
    if (numberAxis.grid)
      scene.nodes.push({
        kind: "path",
        d: horizontal
          ? `M${coordinate + ((numberAxis.gridWidth ?? 1) % 2 ? 0.5 : 0)},${p.y}V${p.y + p.height}`
          : `M${p.x},${coordinate + ((numberAxis.gridWidth ?? 1) % 2 ? 0.5 : 0)}H${p.x + p.width}`,
        paint: {
          stroke: grid,
          strokeWidth: numberAxis.gridWidth ?? 1,
          dash:
            numberAxis.gridDashLength === undefined
              ? []
              : [numberAxis.gridDashLength],
        },
      });
    tick(numberAxis, coordinate, horizontal);
    if (numberAxis.enabled)
      sceneText(
        scene,
        chartAxisText(value, numberAxis),
        horizontal
          ? coordinate
          : yAxis.position === "right"
            ? Math.floor(p.x + p.width) + numberAxis.labelSpacing + yTick
            : Math.floor(p.x) - numberAxis.labelSpacing - yTick,
        horizontal
          ? xAxis.position === "top"
            ? Math.floor(p.y) - numberAxis.labelSpacing - xTick
            : Math.floor(p.y + p.height) + numberAxis.labelSpacing + xTick
          : coordinate,
        numberAxis.font,
        chartAxisLabelAlignment(
          horizontal ? "x" : "y",
          numberAxis.rotation,
          numberAxis.position,
          numberAxis === xAxis && autoX,
        ).align,
        chartAxisLabelAlignment(
          horizontal ? "x" : "y",
          numberAxis.rotation,
          numberAxis.position,
          numberAxis === xAxis && autoX,
        ).baseline,
        numberAxis.rotation,
      );
  }
  if (categoryAxis.line)
    scene.nodes.push({
      kind: "path",
      d: horizontal
        ? `M${yAxis.position === "right" ? p.x + p.width : p.x},${p.y}V${p.y + p.height}`
        : `M${p.x},${xAxis.position === "top" ? p.y : p.y + p.height}H${p.x + p.width}`,
      paint: { stroke: line, strokeWidth: categoryAxis.lineWidth ?? 1 },
    });
  const displayedCategories = continuous
    ? categoryDomain.ticks.map((value) => ({
        label: categoryText(value),
        position:
          start +
          (categoryReverse
            ? 1 -
              (value - categoryDomain.min) /
                (categoryDomain.max - categoryDomain.min || 1)
            : (value - categoryDomain.min) /
              (categoryDomain.max - categoryDomain.min || 1)) *
            (end - start),
      }))
    : labels.map((label, index) => ({ label, position: center(index) }));
  const omitTimeEdges =
    !horizontal &&
    categoryAxis.type === "time" &&
    displayedCategories.length > 2 &&
    displayedCategories.at(-1)!.position +
      measureChartAxisLabel(
        displayedCategories.at(-1)!.label,
        categoryAxis.font,
        "x",
        categoryAxis.rotation,
        categoryAxis.position,
      ).spanWidth /
        2 >
      categoryEnd;
  for (const [
    labelIndex,
    { label, position },
  ] of displayedCategories.entries()) {
    const coordinate = Math.floor(position);
    if (coordinate < categoryStart - 1 || coordinate > categoryEnd + 1)
      continue;
    if (categoryAxis.grid)
      scene.nodes.push({
        kind: "path",
        d: horizontal
          ? `M${p.x},${coordinate + ((categoryAxis.gridWidth ?? 1) % 2 ? 0.5 : 0)}H${p.x + p.width}`
          : `M${coordinate + ((categoryAxis.gridWidth ?? 1) % 2 ? 0.5 : 0)},${p.y}V${p.y + p.height}`,
        paint: {
          stroke: categoryAxis.gridColor ?? grid,
          strokeWidth: categoryAxis.gridWidth ?? 1,
          dash:
            categoryAxis.gridDashLength === undefined
              ? []
              : [categoryAxis.gridDashLength],
        },
      });
    tick(categoryAxis, coordinate, !horizontal);
    if (
      categoryAxis.enabled &&
      !(
        omitTimeEdges &&
        (labelIndex === 0 || labelIndex === displayedCategories.length - 1)
      )
    )
      sceneText(
        scene,
        label,
        horizontal
          ? yAxis.position === "right"
            ? Math.floor(p.x + p.width) + categoryAxis.labelSpacing + yTick
            : Math.floor(p.x) - categoryAxis.labelSpacing - yTick
          : coordinate,
        horizontal
          ? coordinate
          : xAxis.position === "top"
            ? Math.floor(p.y) - categoryAxis.labelSpacing - xTick
            : Math.floor(p.y + p.height) + categoryAxis.labelSpacing + xTick,
        categoryAxis.font,
        chartAxisLabelAlignment(
          horizontal ? "y" : "x",
          categoryAxis.rotation,
          categoryAxis.position,
          categoryAxis === xAxis && autoX,
        ).align,
        chartAxisLabelAlignment(
          horizontal ? "y" : "x",
          categoryAxis.rotation,
          categoryAxis.position,
          categoryAxis === xAxis && autoX,
        ).baseline,
        categoryAxis.rotation,
      );
  }
  if (xAxis.titleEnabled)
    sceneText(
      scene,
      xAxis.title || "Axis Title",
      p.x + p.width / 2,
      xAxis.position === "top"
        ? p.y - bottom - (xAxis.titleSpacing ?? 10)
        : p.y + p.height + bottom + (xAxis.titleSpacing ?? 10),
      xAxis.titleFont,
      "center",
      xAxis.position === "top" ? "bottom" : "top",
    );
  if (yAxis.titleEnabled)
    sceneText(
      scene,
      yAxis.title || "Axis Title",
      yAxis.position === "right"
        ? p.x + p.width + left + (yAxis.titleSpacing ?? 10)
        : p.x - left - (yAxis.titleSpacing ?? 10),
      p.y + p.height / 2,
      yAxis.titleFont,
      "center",
      yAxis.position === "right" ? "top" : "bottom",
      yAxis.position === "right" ? 90 : -90,
    );
  scene.axisBounds = axisHitBounds(scene.nodes.slice(firstAxisNode), p, model);
  scene.domains = {
    ...scene.domains,
    numericViewport: [visibleDomain.min, visibleDomain.max],
    [horizontal ? "x" : "y"]: [domain.min, domain.max],
    [horizontal ? "y" : "x"]: [categoryDomain.min, categoryDomain.max],
  };
  return {
    p,
    map,
    start,
    end,
    center,
    horizontal,
    domain,
    continuous,
    categoryStep: continuous
      ? (categoryInterval / (categoryDomain.max - categoryDomain.min || 1)) *
        (end - start)
      : (end - start) / Math.max(1, labels.length),
    categoryBandwidth: continuous
      ? (end - start) /
        ((categoryDomain.max - categoryDomain.min) / categoryInterval + 1)
      : (end - start) / Math.max(1, labels.length),
  };
}
