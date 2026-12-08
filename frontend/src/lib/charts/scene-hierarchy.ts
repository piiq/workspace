import { axisHitBounds } from "./axis-hit-bounds";
import { formatExportCell } from "~/lib/table/grid-cells";
import { categoryText } from "./data";
import { measureChartAxisLabel, niceNumericDomain } from "./layout";
import { columnLabel, defaultSeries } from "./model";
import {
  point,
  rectPath,
  sceneMark,
  sceneText,
  type Box,
  type ChartScene,
} from "./scene";
import type { ChartColumn, ChartFont, ChartModel, ChartRow } from "./types";

type HierarchyNode = {
  label: string;
  row: ChartRow;
  value: number;
  index: number;
  children: HierarchyNode[];
};
type Legend = {
  x: number;
  y: number;
  length: number;
  thickness: number;
  vertical: boolean;
  reverse: boolean;
  min: number;
  max: number;
  ticks: number[];
  font: ChartFont;
  color: string;
};
const colors = ["#ffa03a", "#e1cc00", "#459d55"];
function extent(values: number[]) {
  let min = Infinity,
    max = -Infinity;
  for (const value of values) {
    min = Math.min(min, value);
    max = Math.max(max, value);
  }
  return { min, max };
}
let measurement: CanvasRenderingContext2D | undefined;
function context(font: ChartFont) {
  measurement ??= document.createElement("canvas").getContext("2d")!;
  measurement.font = `${font.fontStyle ?? "normal"} ${font.fontWeight ?? 400} ${font.fontSize}px ${font.fontFamily}`;
  return measurement;
}
const lineHeight = (size: number) => Math.ceil(size * 1.15);
const linear = (value: number) =>
  value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
const srgb = (value: number) =>
  value <= 0.0031308 ? value * 12.92 : 1.055 * value ** (1 / 2.4) - 0.055;
function oklch(hex: string) {
  const [r, g, b] = [1, 3, 5].map((index) =>
      linear(Number.parseInt(hex.slice(index, index + 2), 16) / 255),
    ),
    l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b),
    m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b),
    s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b),
    a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    z = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    Math.hypot(a, z),
    ((Math.atan2(z, a) * 180) / Math.PI + 360) % 360,
  ];
}
const colorStops = colors.map(oklch);
function heatColor(ratio: number) {
  if (ratio <= 0) return colors[0];
  if (ratio >= 1) return colors[2];
  const position = ratio * 2,
    index = Math.min(1, Math.floor(position)),
    amount = position - index,
    from = colorStops[index],
    to = colorStops[index + 1],
    hue =
      to[2] - from[2] > 180
        ? to[2] - 360
        : to[2] - from[2] < -180
          ? to[2] + 360
          : to[2],
    light = from[0] * (1 - amount) + to[0] * amount,
    chroma = from[1] * (1 - amount) + to[1] * amount,
    angle = ((from[2] * (1 - amount) + hue * amount) * Math.PI) / 180,
    a = chroma * Math.cos(angle),
    b = chroma * Math.sin(angle),
    l = (light + 0.3963377774 * a + 0.2158037573 * b) ** 3,
    m = (light - 0.1055613458 * a - 0.0638541728 * b) ** 3,
    s = (light - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return `#${[
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ]
    .map((value) =>
      Math.round(Math.max(0, Math.min(1, srgb(value))) * 255)
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;
}
function gradientLegend(
  scene: ChartScene,
  model: ChartModel,
  values: number[],
): Legend | undefined {
  const options = model.options!,
    settings = options.gradientLegend;
  if (!settings.enabled || !values.length) return;
  const { min, max } = extent(values),
    vertical = ["left", "right"].includes(settings.position),
    length = Math.min(
      settings.length,
      vertical ? scene.plot.height : scene.plot.width,
    ),
    ticks = niceNumericDomain(
      [min, max],
      false,
      Math.min(5, Math.max(1, Math.floor(length / 15))),
    ).ticks.filter((value) => value >= min && value <= max),
    font = settings.font,
    ctx = context(font),
    textWidth = Math.max(
      0,
      ...ticks.map((value) => ctx.measureText(String(value)).width),
    ),
    position = (value: number) =>
      (min === max
        ? 0.5
        : vertical !== settings.reverse
          ? 1 - (value - min) / (max - min)
          : (value - min) / (max - min)) * length,
    metrics = ticks.map((value) => ({
      width: ctx.measureText(String(value)).width,
      position: position(value),
    })),
    labelHeight = lineHeight(font.fontSize),
    low = Math.min(
      0,
      ...metrics.map(
        (item) => item.position - (vertical ? labelHeight / 2 : item.width / 2),
      ),
    ),
    high = Math.max(
      length,
      ...metrics.map(
        (item) => item.position + (vertical ? labelHeight / 2 : item.width / 2),
      ),
    ),
    width = vertical ? settings.thickness + 13 + textWidth : high - low,
    height = vertical ? high - low : settings.thickness + 13 + labelHeight,
    p = scene.plot,
    x =
      settings.position === "left"
        ? p.x
        : settings.position === "right"
          ? p.x + p.width - width
          : p.x + (p.width - width) / 2,
    y =
      settings.position === "top"
        ? p.y
        : settings.position === "bottom"
          ? p.y + p.height - height
          : p.y + (p.height - height) / 2,
    legend = {
      x,
      y,
      length,
      thickness: settings.thickness,
      vertical,
      reverse: settings.reverse,
      min,
      max,
      ticks,
      font,
      color: font.color,
    };
  if (vertical) {
    if (settings.position === "left") p.x += width + settings.spacing;
    p.width -= width + settings.spacing;
  } else {
    if (settings.position === "top") p.y += height + settings.spacing;
    p.height -= height + settings.spacing;
  }
  return legend;
}
function paintLegend(scene: ChartScene, legend: Legend | undefined) {
  if (!legend) return;
  const { x, y, thickness, length, vertical, ticks, min, max, font, reverse } =
    legend;
  scene.nodes.push({
    kind: "path",
    d: rectPath(
      x,
      y,
      vertical ? thickness : length,
      vertical ? length : thickness,
    ),
    paint: {
      gradient: {
        x1: x,
        y1: y + (vertical ? length : 0),
        x2: x + (vertical ? 0 : length),
        y2: y,
        stops: Array.from({ length: 201 }, (_, index) => ({
          offset: index / 200,
          color: heatColor(index / 200),
        })),
      },
    },
  });
  for (const value of ticks) {
    const ratio = min === max ? 0.5 : (value - min) / (max - min),
      coordinate = (vertical !== reverse ? 1 - ratio : ratio) * length;
    sceneText(
      scene,
      String(value),
      vertical ? x + thickness + 13 : x + coordinate,
      vertical ? y + coordinate : y + thickness + 13,
      font,
      vertical ? "left" : "center",
      vertical ? "middle" : "top",
    );
  }
}
function squarify(values: number[], bounds: Box): Box[] {
  const items = values
      .map((value, index) => ({ value, index }))
      .filter((item) => item.value > 0)
      .sort((a, b) => b.value - a.value),
    result = values.map(() => ({
      x: bounds.x,
      y: bounds.y,
      width: 0,
      height: 0,
    })),
    partition = { ...bounds };
  let stack = 0,
    first = 0,
    best = Infinity,
    remaining = items.reduce((sum, item) => sum + item.value, 0),
    index = 0;
  while (index < items.length) {
    const value = items[index].value,
      vertical = partition.width < partition.height;
    stack += value;
    const thickness = vertical ? partition.height : partition.width,
      length = vertical ? partition.width : partition.height,
      a = (length * items[first].value) / stack,
      b = (thickness * stack) / remaining,
      difference = Math.abs(1 - Math.max(a, b) / Math.min(a, b));
    if (difference < best) {
      best = difference;
      index++;
      continue;
    }
    stack -= value;
    const fitted = (thickness * stack) / remaining;
    let position = vertical ? partition.x : partition.y;
    for (const item of items.slice(first, index)) {
      const span = (length * item.value) / stack;
      result[item.index] = {
        x: vertical ? position : partition.x,
        y: vertical ? partition.y : position,
        width: vertical ? span : fitted,
        height: vertical ? fitted : span,
      };
      remaining -= item.value;
      position += span;
    }
    if (vertical) {
      partition.y += fitted;
      partition.height -= fitted;
    } else {
      partition.x += fitted;
      partition.width -= fitted;
    }
    first = index;
    stack = 0;
    best = Infinity;
  }
  const vertical = partition.width < partition.height;
  let position = vertical ? partition.x : partition.y;
  for (const item of items.slice(first)) {
    const fraction = item.value / remaining,
      width = partition.width * (vertical ? fraction : 1),
      height = partition.height * (vertical ? 1 : fraction);
    result[item.index] = {
      x: vertical ? position : partition.x,
      y: vertical ? partition.y : position,
      width,
      height,
    };
    position += vertical ? width : height;
  }
  return result;
}
function fitLabel(
  text: string,
  font: ChartFont,
  width: number,
  height: number,
  minimum: number,
  wrap: boolean,
) {
  for (const fontSize of Array.from(
    { length: Math.max(1, font.fontSize - minimum + 1) },
    (_, index) => font.fontSize - index,
  )) {
    const candidate = { ...font, fontSize },
      ctx = context(candidate),
      lines: string[] = [];
    let line = "",
      failed = false;
    for (const word of wrap ? text.split(/\s+/) : [text]) {
      const next = line ? `${line} ${word}` : word;
      if (ctx.measureText(next).width <= width) line = next;
      else if (line && wrap) {
        lines.push(line);
        line = word;
      } else {
        failed = true;
        break;
      }
    }
    if (line) lines.push(line);
    const h = lineHeight(fontSize);
    if (
      !failed &&
      lines.length * h <= height &&
      lines.every((value) => ctx.measureText(value).width <= width)
    )
      return {
        font: candidate,
        lines,
        height: lines.length * h,
        width: Math.max(
          0,
          ...lines.map((value) => ctx.measureText(value).width),
        ),
      };
    if (
      fontSize === minimum &&
      h <= height &&
      width > ctx.measureText("…").width
    ) {
      let shortened = text;
      while (shortened && ctx.measureText(`${shortened}…`).width > width)
        shortened = shortened.slice(0, -1);
      return {
        font: candidate,
        lines: [`${shortened}…`],
        height: h,
        width: ctx.measureText(`${shortened}…`).width,
      };
    }
  }
}
function hierarchy(
  rows: ChartRow[],
  dimensions: string[],
  field: string,
): HierarchyNode[] {
  let index = 0;
  const weight = (row: ChartRow) =>
    typeof row[field] === "number" && Number.isFinite(row[field])
      ? Math.max(0, row[field])
      : 1;
  const build = (data: ChartRow[], level: number): HierarchyNode[] => {
    if (level >= dimensions.length)
      return data.map((row) => ({
        label: "",
        row,
        value: weight(row),
        children: [],
        index: index++,
      }));
    const groups = new Map<string, ChartRow[]>();
    for (const row of data) {
      const label = categoryText(row[dimensions[level]]),
        group = groups.get(label) ?? [];
      group.push(row);
      groups.set(label, group);
    }
    return [...groups].map(([label, group], groupIndex) => {
      const row = group.at(-1)!,
        children = level < dimensions.length - 1 ? build(group, level + 1) : [];
      return {
        label,
        row,
        children,
        value: children.length
          ? children.reduce((sum, child) => sum + child.value, 0)
          : weight(row),
        index: level === 0 ? groupIndex : index++,
      };
    });
  };
  return build(rows, 0);
}
function sunburstPath(
  cx: number,
  cy: number,
  inner: number,
  outer: number,
  start: number,
  end: number,
  inset: number,
) {
  const inside = inner > 0 ? inner + inset : 0,
    outside = Math.max(0, outer - inset),
    span = end - start;
  if (outside <= inside || span <= 0 || span < (2 * inset) / outside) return "";
  let d = "";
  const arc = (radius: number, from: number, to: number) => {
    const [x, y] = point(cx, cy, radius, from);
    d += `${d ? "L" : "M"}${x},${y}`;
    const count = Math.max(1, Math.ceil(Math.abs(to - from) / (Math.PI / 2))),
      step = (to - from) / count,
      factor = (4 / 3) * Math.tan(step / 4);
    for (const index of Array.from({ length: count }, (_, index) => index)) {
      const a = from + step * index,
        b = from + step * (index + 1),
        [px, py] = point(cx, cy, radius, a),
        [qx, qy] = point(cx, cy, radius, b);
      d += `C${px - factor * radius * Math.sin(a)},${py + factor * radius * Math.cos(a)},${qx + factor * radius * Math.sin(b)},${qy - factor * radius * Math.cos(b)},${qx},${qy}`;
    }
  };
  if (span >= Math.PI * 2 - 1e-6) {
    arc(outside, start, end);
    if (inside > inset) {
      const [x, y] = point(cx, cy, inside, end);
      d += `M${x},${y}`;
      arc(inside, end, start);
    }
    return d + "Z";
  }
  const exceeded = inside < inset || span < (2 * inset) / inside;
  if (exceeded) {
    const x =
        span < Math.PI / 2
          ? (inset * (1 + Math.cos(span))) / Math.sin(span)
          : NaN,
      radius = Math.max(
        inside,
        x > 0 && x < outside ? Math.hypot(inset, x) : inset,
      ),
      [px, py] = point(cx, cy, radius, (start + end) / 2);
    d = `M${px},${py}`;
  }
  arc(outside, start + inset / outside, end - inset / outside);
  if (!exceeded && inside > inset)
    arc(inside, end - inset / inside, start + inset / inside);
  return d + "Z";
}
export function drawHierarchyScene(
  scene: ChartScene,
  rows: ChartRow[],
  model: ChartModel,
  columns: ChartColumn[],
) {
  const options = model.options!,
    fields = model.series ?? [],
    field = fields[0] ?? "__hierarchy_count__",
    size = Number(options.themeParams.fontSize ?? 12),
    style = options.series[field] ?? {
      ...defaultSeries(options.background !== "#ffffff"),
      strokeWidth: 0,
      sectorSpacing: 2,
      labels: true,
      labelFont: {
        ...options.axes.x.font,
        fontSize: size * (model.chartType === "sunburst" ? 14 / 12 : 1.5),
        color: options.background,
      },
    };
  if (style.visible === false) return;
  if (model.chartType === "heatmap")
    return drawHeatmap(scene, rows, model, columns);
  const dimensions =
      model.groupedCategory && !model.switchCategorySeries
        ? []
        : model.categories?.length
          ? model.categories
          : [model.category!],
    nodes = hierarchy(rows, dimensions, field),
    leaves = (items: HierarchyNode[]): HierarchyNode[] =>
      items.flatMap((node) =>
        node.children.length ? leaves(node.children) : [node],
      ),
    colorField = fields[1],
    colorValues = colorField
      ? leaves(nodes).flatMap((node) =>
          typeof node.row[colorField] === "number" &&
          Number.isFinite(node.row[colorField])
            ? [node.row[colorField]]
            : [],
        )
      : [],
    { min, max } = extent(colorValues),
    legend = colorField ? gradientLegend(scene, model, colorValues) : undefined,
    fill = (node: HierarchyNode, inherited?: string): string =>
      colorField &&
      !node.children.length &&
      typeof node.row[colorField] === "number" &&
      Number.isFinite(node.row[colorField])
        ? heatColor(
            min < max
              ? (node.row[colorField] - min) / (max - min)
              : node.row[colorField],
          )
        : (inherited ?? options.palette[node.index % options.palette.length]),
    mark = (node: HierarchyNode, color: string, depth: number) =>
      sceneMark(scene, node.row, field, node.value, {
        title: node.label,
        colorValue: colorField ? node.row[colorField] : undefined,
        gradientLegend: legend,
        fill: color,
        hierarchyDepth: depth,
        hierarchyGroup: node.children.length > 0,
      });
  if (model.chartType === "sunburst") {
    const p = scene.plot,
      radius = Math.min(p.width, p.height) / 2,
      cx = p.x + p.width / 2,
      cy = p.y + p.height / 2,
      ring = radius / Math.max(1, dimensions.length),
      inset = (style.sectorSpacing ?? 2) / 2;
    const render = (
      items: HierarchyNode[],
      start: number,
      end: number,
      depth: number,
      inherited?: string,
    ) => {
      const total = items.reduce((sum, node) => sum + node.value, 0) || 1;
      let cursor = start;
      for (const node of items) {
        const finish = cursor + (node.value / total) * (end - start),
          color = fill(node, inherited),
          d = sunburstPath(
            cx,
            cy,
            depth * ring,
            (depth + 1) * ring,
            cursor,
            finish,
            inset,
          );
        if (node.value > 0 && d)
          scene.nodes.push({
            kind: "path",
            d,
            paint: {
              fill: color,
              fillOpacity: style.fillOpacity,
              stroke: style.stroke,
              strokeWidth: style.strokeWidth,
              strokeOpacity: style.strokeOpacity,
            },
            mark: mark(node, color, depth),
          });
        if (node.label && node.value > 0 && style.labels) {
          const inner = depth * ring + inset,
            outer = (depth + 1) * ring - inset,
            delta = finish - cursor,
            theta = (cursor + finish) / 2,
            full = delta >= Math.PI * 2 - 1e-8;
          for (const size of Array.from(
            { length: Math.max(1, style.labelFont.fontSize - 9 + 1) },
            (_, i) => style.labelFont.fontSize - i,
          )) {
            const font = { ...style.labelFont, fontSize: size },
              height = lineHeight(size),
              padded = height + 6,
              parallelWidth = Math.min(
                2 * Math.sqrt(Math.max(0, outer ** 2 - (inner + padded) ** 2)),
                delta < Math.PI ? 2 * inner * Math.tan(delta / 2) : Infinity,
              ),
              perpendicularWidth =
                depth === 0
                  ? Math.sqrt(Math.max(0, outer ** 2 - (padded / 2) ** 2)) -
                    padded / (2 * Math.tan(delta / 2))
                  : delta < Math.PI / 4
                    ? Math.sqrt(
                        Math.max(
                          0,
                          outer ** 2 - (inner * Math.tan(delta / 2)) ** 2,
                        ),
                      ) - inner
                    : 0,
              parallel = parallelWidth >= perpendicularWidth,
              available = full
                ? 2 * Math.sqrt(Math.max(0, outer ** 2 - (padded / 2) ** 2))
                : Math.max(parallelWidth, perpendicularWidth),
              fitted = fitLabel(
                node.label,
                font,
                available - 6,
                height,
                size,
                false,
              );
            if (!fitted || (fitted.lines[0].endsWith("…") && size > 9))
              continue;
            const text = fitted.lines[0],
              width = fitted.width,
              distance = full
                ? 0
                : parallel
                  ? Math.min(
                      outer - (ring - height) * 0.58,
                      Math.sqrt(
                        Math.max(0, (outer - 3) ** 2 - (width / 2) ** 2),
                      ),
                    )
                  : depth === 0
                    ? (height / (2 * Math.tan(delta / 2)) +
                        Math.sqrt(
                          Math.max(0, outer ** 2 - (height / 2) ** 2),
                        )) /
                      2
                    : (inner + outer) / 2,
              [x, y] = point(cx, cy, distance, theta),
              top = Math.sin(theta) >= 0,
              right = Math.cos(theta) >= 0,
              rotation = full
                ? 0
                : ((parallel
                    ? theta + (top ? -Math.PI / 2 : Math.PI / 2)
                    : theta + (right ? 0 : Math.PI)) *
                    180) /
                  Math.PI;
            sceneText(
              scene,
              text,
              x,
              full ? y - height / 2 : y,
              font,
              "center",
              full ? "top" : parallel ? (top ? "bottom" : "top") : "middle",
              rotation,
            );
            break;
          }
        }
        if (node.children.length)
          render(node.children, cursor, finish, depth + 1, color);
        cursor = finish;
      }
    };
    render(nodes, -Math.PI / 2, Math.PI * 1.5, 0);
  } else {
    const firstNode = scene.nodes.length,
      settings = style as typeof style & {
        groupPadding?: number;
        groupGap?: number;
        groupSpacing?: number;
        tilePadding?: number;
        tileGap?: number;
        tileSpacing?: number;
        groupFont?: ChartFont;
      },
      render = (
        items: HierarchyNode[],
        bounds: Box,
        depth = 0,
        inherited?: string,
      ) => {
        const boxes = squarify(
          items.map((node) => node.value),
          bounds,
        );
        for (const [index, node] of items.entries()) {
          if (node.value <= 0) continue;
          const group = !!node.children.length,
            gap = group
              ? (settings.groupGap ?? settings.groupSpacing ?? 2)
              : (settings.tileGap ?? settings.tileSpacing ?? 1),
            box = boxes[index],
            left = box.x > bounds.x + 1e-8 ? gap / 2 : 0,
            right =
              box.x + box.width < bounds.x + bounds.width - 1e-8 ? gap / 2 : 0,
            top = box.y > bounds.y + 1e-8 ? gap / 2 : 0,
            bottom =
              box.y + box.height < bounds.y + bounds.height - 1e-8
                ? gap / 2
                : 0,
            rect = {
              x: box.x + left,
              y: box.y + top,
              width: Math.max(0, box.width - left - right),
              height: Math.max(0, box.height - top - bottom),
            },
            color = fill(node, inherited),
            strokeWidth = group ? 1 : style.strokeWidth,
            groupFills =
              options.background === "#ffffff"
                ? ["#fff", "#e0e5ea", "#c1ccd5", "#a3b4c1", "#859cad"]
                : ["#192834", "#253746", "#324859", "#3f596c", "#4d6a80"],
            groupStrokes =
              options.background === "#ffffff"
                ? ["#fff", "#c5cbd1", "#a4b1bd", "#8498a9", "#648096"]
                : ["#192834", "#3b5164", "#496275", "#577287", "#668399"],
            paint = group ? groupFills[Math.min(depth, 4)] : color;
          scene.nodes.push({
            kind: "path",
            d: rectPath(
              Math.round(rect.x) + strokeWidth / 2,
              Math.round(rect.y) + strokeWidth / 2,
              Math.max(
                0,
                Math.round(rect.x + rect.width) -
                  Math.round(rect.x) -
                  strokeWidth,
              ),
              Math.max(
                0,
                Math.round(rect.y + rect.height) -
                  Math.round(rect.y) -
                  strokeWidth,
              ),
            ),
            paint: {
              fill: paint,
              fillOpacity: style.fillOpacity,
              stroke: group ? groupStrokes[Math.min(depth, 4)] : style.stroke,
              strokeWidth,
              strokeOpacity: style.strokeOpacity,
            },
            mark: mark(node, paint, depth),
          });
          if (group) {
            const padding = settings.groupPadding ?? 4,
              font = settings.groupFont ?? {
                ...options.axes.x.font,
                fontSize: Number(options.themeParams.fontSize ?? 12),
                color: String(
                  options.themeParams.textColor ?? options.axes.x.font.color,
                ),
              },
              h = lineHeight(font.fontSize),
              header =
                node.label &&
                font.fontSize <= rect.width / 3 &&
                font.fontSize <= rect.height / 3
                  ? h + 4
                  : 0;
            if (header)
              sceneText(
                scene,
                node.label,
                rect.x + padding,
                rect.y + padding + h / 2,
                font,
                "left",
                "middle",
              );
            render(
              node.children,
              {
                x: rect.x + padding,
                y: rect.y + padding + header,
                width: Math.max(0, rect.width - padding * 2),
                height: Math.max(0, rect.height - padding * 2 - header),
              },
              depth + 1,
              color,
            );
          } else if (node.label && style.labels) {
            const padding = settings.tilePadding ?? 3,
              fitted = fitLabel(
                node.label,
                style.labelFont,
                rect.width - padding * 2,
                rect.height - padding * 2,
                10,
                true,
              );
            if (fitted)
              for (const [line, text] of fitted.lines.entries())
                sceneText(
                  scene,
                  text,
                  rect.x + rect.width / 2,
                  rect.y +
                    rect.height / 2 +
                    (line - (fitted.lines.length - 1) / 2) *
                      lineHeight(fitted.font.fontSize),
                  fitted.font,
                );
          }
        }
      };
    render(nodes, scene.plot);
    const rendered = scene.nodes.splice(firstNode);
    scene.nodes.push(
      ...rendered
        .filter((node) => node.kind === "path")
        .sort(
          (a, b) =>
            Number(
              scene.marks[a.kind === "path" ? a.mark! : 0]?.detail
                ?.hierarchyDepth ?? 0,
            ) -
            Number(
              scene.marks[b.kind === "path" ? b.mark! : 0]?.detail
                ?.hierarchyDepth ?? 0,
            ),
        ),
      ...rendered.filter((node) => node.kind === "text"),
    );
  }
  paintLegend(scene, legend);
}
function drawHeatmap(
  scene: ChartScene,
  rows: ChartRow[],
  model: ChartModel,
  columns: ChartColumn[],
) {
  const options = model.options!,
    fields = model.series!,
    category = model.category!,
    labels = [...new Set(fields.map((field) => columnLabel(columns, field)))],
    rowLabels = rows.map((row) => categoryText(row[category])),
    values = rows.flatMap((row) =>
      fields
        .filter(
          (field) => row[field] != null && Number.isFinite(Number(row[field])),
        )
        .map((field) => Number(row[field])),
    ),
    { min, max } = extent(values),
    legend = gradientLegend(scene, model, values),
    p = scene.plot,
    xAxis = options.axes.x,
    yAxis = options.axes.y,
    left = yAxis.enabled
      ? Math.ceil(
          Math.max(
            0,
            ...rowLabels.map(
              (label) =>
                measureChartAxisLabel(label, yAxis.font, "y", yAxis.rotation)
                  .width,
            ),
          ) + yAxis.labelSpacing,
        )
      : 0,
    bottom = xAxis.enabled
      ? Math.ceil(
          Math.max(
            0,
            ...labels.map(
              (label) =>
                measureChartAxisLabel(label, xAxis.font, "x", xAxis.rotation)
                  .height,
            ),
          ) + xAxis.labelSpacing,
        )
      : 0;
  p.x += left;
  p.width -= left;
  p.height -= bottom;
  if (yAxis.titleEnabled) {
    const size = lineHeight(yAxis.titleFont.fontSize) + 25;
    p.x += size;
    p.width -= size;
    sceneText(
      scene,
      yAxis.title,
      p.x - left - size,
      p.y + p.height / 2,
      yAxis.titleFont,
      "center",
      "middle",
      -90,
    );
  }
  if (xAxis.titleEnabled) {
    const size = lineHeight(xAxis.titleFont.fontSize) + 25;
    p.height -= size;
    sceneText(
      scene,
      xAxis.title,
      p.x + p.width / 2,
      p.y + p.height + bottom + 25,
      xAxis.titleFont,
      "center",
      "top",
    );
  }
  const xDomain: [number, number] = [-0.5, labels.length - 0.5],
    yDomain: [number, number] = [-0.5, rows.length - 0.5],
    xRange = options.zoom.rangeX?.map(Number) ?? [
      (options.navigator.enabled ? options.navigator.min : 0) * labels.length - 0.5,
      (options.navigator.enabled ? options.navigator.max : 1) * labels.length - 0.5,
    ],
    yRange = options.zoom.rangeY?.map(Number) ?? yDomain,
    width = p.width / (xRange[1] - xRange[0]),
    height = p.height / (yRange[1] - yRange[0]),
    xOffset = -(xRange[0] + 0.5) * width,
    yOffset = -(yRange[0] + 0.5) * height,
    axisColor = String(
      options.themeParams.axisColor ??
        (options.background === "#ffffff" ? "#bfbfbf" : "#c1c1c2"),
    );
  scene.domains = { ...scene.domains, x: xDomain, y: yDomain };
  const firstAxisNode=scene.nodes.length;
  if (yAxis.line)
    scene.nodes.push({
      kind: "path",
      d: `M${p.x},${p.y}V${p.y + p.height}`,
      paint: { stroke: yAxis.lineColor ?? axisColor, strokeWidth: 1 },
    });
  if (xAxis.line)
    scene.nodes.push({
      kind: "path",
      d: `M${p.x},${p.y + p.height}H${p.x + p.width}`,
      paint: { stroke: xAxis.lineColor ?? axisColor, strokeWidth: 1 },
    });
  if (yAxis.enabled)
    for (const [index, label] of rowLabels.entries()) {
      const y = Math.floor(p.y) + Math.floor(yOffset + (index + 0.5) * height);
      if (y < p.y || y > p.y + p.height) continue;
      sceneText(
        scene,
        label,
        p.x - yAxis.labelSpacing,
        y,
        yAxis.font,
        "right",
        "middle",
        yAxis.rotation,
      );
    }
  if (xAxis.enabled)
    for (const [index, label] of labels.entries()) {
      const x = Math.floor(p.x) + Math.floor(xOffset + (index + 0.5) * width);
      if (x < p.x || x > p.x + p.width) continue;
      sceneText(
        scene,
        label,
        x,
        p.y + p.height + xAxis.labelSpacing,
        xAxis.font,
        "center",
        "top",
        xAxis.rotation,
      );
    }
  scene.axisBounds=axisHitBounds(scene.nodes.slice(firstAxisNode),p,model);
  const bodyLabels: { text: string; x: number; y: number; font: ChartFont }[] =
    [];
  for (const [index, row] of rows.entries())
    for (const field of fields) {
      const column = labels.indexOf(columnLabel(columns, field));
      const missing =
          row[field] == null || !Number.isFinite(Number(row[field])),
        value = Number(row[field]),
        style = options.series[field],
        fill = missing
          ? "transparent"
          : min === max
            ? colors[1]
            : heatColor((value - min) / (max - min)),
        x = Math.floor(p.x + xOffset + column * width),
        y = Math.floor(p.y + yOffset + index * height),
        mark = missing
          ? undefined
          : sceneMark(scene, row, field, value, {
              colorValue: value,
              gradientLegend: legend,
              fill,
            });
      scene.nodes.push({
        kind: "path",
        d: rectPath(x, y, Math.ceil(width), Math.ceil(height)),
        paint: {
          fill,
          stroke: style.stroke ?? options.background,
          strokeWidth: style.strokeWidth,
          strokeOpacity: style.strokeOpacity,
          fillOpacity: style.fillOpacity,
        },
        mark,
        clip: { ...p },
      });
      if (style.labels && !missing) {
        const text = formatExportCell(value, { type: "float" }, 0),
          fitted = fitLabel(
            text,
            style.labelFont,
            width - 6,
            height - 6,
            style.labelFont.fontSize,
            true,
          );
        if (fitted)
          bodyLabels.push({
            text: fitted.lines.join("\n"),
            x: Math.floor(p.x) + xOffset + (column + 0.5) * width,
            y: Math.floor(p.y) + yOffset + (index + 0.5) * height,
            font: style.labelFont,
          });
      }
    }
  for (const label of bodyLabels) {
    sceneText(scene, label.text, label.x, label.y, label.font);
    const node = scene.nodes.at(-1)!;
    if (node.kind === "text") node.clip = { ...p };
  }
  paintLegend(scene, legend);
}
