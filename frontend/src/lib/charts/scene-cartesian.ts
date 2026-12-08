import { categoryText, seriesValueLabel } from "./data";
import {
  type Box,
  type ChartScene,
  markerPath,
  type Paint,
  type Primitive,
  paintFor,
  polygonPath,
  rectPath,
  sceneCategoryLabel,
  sceneMark,
  sceneText,
} from "./scene";
import { cartesianLayout } from "./scene-axes";
import { seriesColors } from "./theme-colors";
import type { ChartColumn, ChartModel, ChartRow } from "./types";

export { cartesianLayout } from "./scene-axes";

export function pixelAlignRect(x: number, y: number, width: number, height: number) {
  const ratio = typeof devicePixelRatio === "number" ? devicePixelRatio : 1;
  const align = (value: number) => Math.round(value * ratio) / ratio;
  const size = (start: number, length: number) =>
    length === 0
      ? 0
      : length < 1
        ? Math.ceil(length * ratio) / ratio
        : align(start + length) - align(start);
  return {
    x: align(x),
    y: align(y),
    width: size(x, width),
    height: size(y, height),
    opacity: Math.min(1, width * ratio) * Math.min(1, height * ratio),
  };
}

export function styledRectNode(
  box: Box,
  paint: Paint,
  mark: number,
  clip: Box,
  radius = 0,
): Primitive {
  let { x, y, width, height } = box;
  if (!width || !height)
    return {
      kind: "path",
      d: rectPath(x, y, width, height),
      paint: {},
      mark,
      clip,
    };
  const stroke = paint.stroke ? (paint.strokeWidth ?? 0) : 0;
  if (stroke && stroke < width && stroke < height) {
    x += stroke / 2;
    y += stroke / 2;
    width -= stroke;
    height -= stroke;
    radius = Math.max(0, radius - stroke);
  } else if (stroke) {
    const left = Math.max(clip.x, x);
    const top = Math.max(clip.y, y);
    const right = Math.min(clip.x + clip.width, x + width);
    const bottom = Math.min(clip.y + clip.height, y + height);
    return {
      kind: "path",
      d: rectPath(x, y, width, height),
      paint: {
        ...paint,
        fill: undefined,
        gradient: undefined,
        shadow: undefined,
      },
      mark,
      clip: {
        x: left,
        y: top,
        width: Math.max(0, right - left),
        height: Math.max(0, bottom - top),
      },
    };
  }
  const r = Math.min(Math.max(0, radius), width / 2, height / 2);
  const right = x + width;
  const bottom = y + height;
  const d = r
    ? `M${x + r},${y}H${right - r}A${r},${r} 0 0 1 ${right},${y + r}V${bottom - r}A${r},${r} 0 0 1 ${right - r},${bottom}H${x + r}A${r},${r} 0 0 1 ${x},${bottom - r}V${y + r}A${r},${r} 0 0 1 ${x + r},${y}Z`
    : rectPath(x, y, width, height);
  return { kind: "path", d, paint, mark, clip };
}

export function waterfallItemStyle(model: ChartModel, value: number) {
  const field = model.series![0];
  const style = model.options!.series[field];
  const item = style.items?.[value < 0 ? "negative" : "positive"];
  const stock =
    model.profile === "stock"
      ? (model.options!.themeParams[value < 0 ? "altDown" : "altUp"] as
          | { fill?: string; stroke?: string }
          | undefined)
      : undefined;
  return {
    ...style,
    ...stock,
    ...item,
    labelFont: { ...style.labelFont, ...item?.labelFont },
  };
}

export type StatisticalGroup = {
  row: ChartRow;
  label: string;
  categoryValue: unknown;
  values: Record<string, number[]>;
};
export function statisticalGroups(
  rows: ChartRow[],
  model: ChartModel,
): StatisticalGroup[] {
  const groups = new Map<string, StatisticalGroup>();
  const category = model.category!;
  for (const row of rows) {
    const label = model.switchCategorySeries ? "1" : categoryText(row[category]);
    const group = groups.get(label) ?? {
      row: { ...row, [category]: label },
      categoryValue: row[category],
      label,
      values: Object.fromEntries((model.series ?? []).map((field) => [field, []])),
    };
    for (const field of model.series ?? []) {
      const value = row[field];
      if (
        value !== null &&
        value !== undefined &&
        value !== "" &&
        Number.isFinite(Number(value))
      )
        group.values[field].push(Number(value));
    }
    groups.set(label, group);
  }
  for (const group of groups.values())
    for (const values of Object.values(group.values)) values.sort((a, b) => a - b);
  return [...groups.values()];
}
function groupsGeometry(
  count: number,
  seriesCount: number,
  start: number,
  end: number,
  padding = 0.1,
) {
  const step = (end - start) / Math.max(1, count);
  const categoryWidth = step * 0.7;
  const groupRange = categoryWidth;
  const groupStep =
    seriesCount === 1
      ? Math.floor(groupRange)
      : Math.floor(groupRange / (seriesCount - padding));
  const width = seriesCount === 1 ? groupStep : Math.round(groupStep * (1 - padding));
  const offset =
    seriesCount === 1
      ? 0
      : Math.round((groupRange - groupStep * (seriesCount - padding)) / 2);
  return {
    width: width >= 1 ? width : categoryWidth / Math.max(1, seriesCount),
    position: (index: number, series: number) =>
      Math.floor(start) +
      Math.round((index + 0.15) * step) +
      offset +
      series * groupStep,
    rawPosition: (index: number, series: number) =>
      start + (index + 0.15) * step + offset + series * groupStep,
    center: (index: number) => Math.floor(start) + Math.floor((index + 0.5) * step),
  };
}
export function drawStatisticalScene(
  scene: ChartScene,
  rows: ChartRow[],
  model: ChartModel,
  columns: ChartColumn[],
) {
  const type = model.chartType;
  const series = (model.series ?? []).filter(
    (field) => model.options!.series[field]?.visible !== false,
  );
  const groups = statisticalGroups(rows, model).map((group) => ({
    ...group,
    label: model.switchCategorySeries
      ? "1"
      : sceneCategoryLabel(group.row, model, columns),
  }));
  const options = model.options!;
  const horizontal = options.direction === "horizontal";
  const area = type === "rangeArea";
  if ((horizontal ? options.axes.y : options.axes.x).reverse) groups.reverse();
  const groupValues = groups.map((group) =>
    series.flatMap((field) => group.values[field] ?? []),
  );
  const values = groupValues.flat();
  const layout = cartesianLayout(
    scene,
    model,
    groups.map((group) => group.label),
    values,
    area,
    groups.map((group) => group.categoryValue),
    groupValues,
  );
  const { p, map, start, end, center } = layout;
  const bands = layout.continuous
    ? {
        width: layout.categoryBandwidth / Math.max(1, series.length),
        position: (category: number, seriesIndex: number) =>
          Math.round(center(category)) -
          layout.categoryBandwidth / 2 +
          (seriesIndex * layout.categoryBandwidth) / Math.max(1, series.length),
        rawPosition: (category: number, seriesIndex: number) =>
          center(category) -
          layout.categoryBandwidth / 2 +
          (seriesIndex * layout.categoryBandwidth) / Math.max(1, series.length),
      }
    : groupsGeometry(
        groups.length,
        series.length,
        start,
        end,
        type === "boxPlot" ? 0.2 : 0.1,
      );
  for (const [index, field] of series.entries()) {
    const style = options.series[field];
    const paint = paintFor(model, field, index);
    const samples = groups
      .map((group, index) => ({ group, index, values: group.values[field] }))
      .filter((sample) => sample.values.length);
    if (area) {
      let previous = -2;
      const segments: (typeof samples)[] = [];
      for (const sample of samples) {
        if (sample.index !== previous + 1) segments.push([]);
        segments.at(-1)!.push(sample);
        previous = sample.index;
      }
      for (const segment of segments) {
        if (segment.length < 2) continue;
        const top = segment.map((sample) => [
          center(sample.index),
          map(sample.values.at(-1)!),
        ]);
        const bottom = segment
          .toReversed()
          .map((sample) => [center(sample.index), map(sample.values[0])]);
        scene.nodes.push({
          kind: "path",
          d: polygonPath([...top, ...bottom]),
          paint,
          clip: p,
        });
      }
    }
    for (const sample of samples) {
      const { group, index: categoryIndex, values } = sample;
      const min = values[0];
      const max = values.at(-1)!;
      const low = area ? map(min) : Math.round(map(min));
      const high = area ? map(max) : Math.round(map(max));
      const position = bands.position(categoryIndex, index);
      const size = type === "boxPlot" ? Math.round(bands.width) : bands.width;
      const mark = sceneMark(scene, group.row, field, area ? max : min, {
        min,
        max,
      });
      if (type === "rangeBar") {
        const at = low === high ? bands.rawPosition(categoryIndex, index) : position;
        const raw = horizontal
          ? {
              x: Math.min(low, high),
              y: at,
              width: Math.max(style.strokeWidth, Math.abs(high - low)),
              height: size,
            }
          : {
              x: at,
              y: Math.min(low, high),
              width: size,
              height: Math.max(style.strokeWidth, Math.abs(high - low)),
            };
        const box = layout.continuous
          ? pixelAlignRect(raw.x, raw.y, raw.width, raw.height)
          : { ...raw, opacity: 1 };
        scene.nodes.push(
          styledRectNode(
            box,
            raw.width && raw.height
              ? {
                  ...paint,
                  fillOpacity: (paint.fillOpacity ?? 1) * box.opacity,
                  strokeOpacity: (paint.strokeOpacity ?? 1) * box.opacity,
                }
              : {},
            mark,
            p,
            style.cornerRadius,
          ),
        );
        if (style.labels) {
          const padding = style.labelPadding ?? 6;
          const inside = style.labelPlacement === "inside";
          const at =
            series.length === 1 && horizontal
              ? center(categoryIndex)
              : position + size / 2;
          const direction = Math.sign(high - low) || 1;
          for (const [bound, endpoint, first] of [
            [min, low, true],
            [max, high, false],
          ] as const) {
            const towards = (first ? direction : -direction) * (inside ? 1 : -1);
            const point = endpoint + towards * padding;
            sceneText(
              scene,
              seriesValueLabel(model, group.row, field, bound, String(bound)),
              horizontal ? point : at,
              horizontal ? at : point,
              style.labelFont,
              horizontal ? (towards > 0 ? "left" : "right") : "center",
              horizontal ? "middle" : towards > 0 ? "top" : "bottom",
            );
          }
        }
      } else if (area) {
        if (style.labels)
          for (const [bound, point, baseline] of [
            [max, high - 10, "bottom"],
            [min, low + 10, "top"],
          ] as const)
            sceneText(
              scene,
              seriesValueLabel(model, group.row, field, bound, String(bound)),
              center(categoryIndex),
              point,
              style.labelFont,
              "center",
              baseline,
            );
        for (const value of [min, max])
          scene.nodes.push({
            kind: "path",
            d: markerPath(
              center(categoryIndex),
              map(value),
              style.markerSize,
              style.markerShape,
            ),
            paint: style.markers
              ? {
                  fill: paint.fill,
                  stroke: paint.stroke,
                  strokeWidth: style.markerStrokeWidth,
                }
              : {},
            mark,
            clip: p,
          });
      } else {
        const quantile = (q: number) => {
          const index = (values.length - 1) * q;
          const lo = Math.floor(index);
          return values[lo] + (values[Math.ceil(index)] - values[lo]) * (index - lo);
        };
        const q1 = quantile(0.25);
        const median = quantile(0.5);
        const q3 = quantile(0.75);
        const at = position + size / 2;
        const capStart = Math.floor(at - (size * style.capRatio) / 2);
        const capEnd = Math.ceil(at + (size * style.capRatio) / 2);
        const middle = Math.floor(at);
        const lower = Math.min(low, high);
        const upper = Math.max(low, high);
        const boxTop = Math.min(Math.round(map(q1)), Math.round(map(q3)));
        const boxBottom = Math.max(Math.round(map(q1)), Math.round(map(q3)));
        const whiskerWidth = Math.min(style.whiskerWidth, size);
        const swap = (x: number, y: number) => (horizontal ? [y, x] : [x, y]);
        const line = (x1: number, y1: number, x2: number, y2: number) => {
          const [a, b] = swap(x1, y1);
          const [c, d] = swap(x2, y2);
          scene.nodes.push({
            kind: "path",
            d: `M${a},${b}L${c},${d}`,
            paint: {
              stroke: style.whiskerColor ?? paint.stroke,
              strokeWidth: whiskerWidth,
              strokeOpacity: style.whiskerOpacity ?? style.strokeOpacity,
              dash:
                style.whiskerDashLength === undefined
                  ? paint.dash
                  : [style.whiskerDashLength],
              dashOffset: style.whiskerDashOffset,
            },
            mark,
            clip: p,
          });
        };
        line(middle, Math.round(lower + whiskerWidth / 2), middle, boxTop);
        line(middle, boxBottom, middle, Math.round(upper - whiskerWidth / 2));
        line(capStart, lower, capEnd, lower);
        line(capStart, upper, capEnd, upper);
        const stroke = style.strokeWidth;
        const hasBox = boxTop !== boxBottom;
        const rect = (
          x: number,
          y: number,
          width: number,
          height: number,
          paint: ReturnType<typeof paintFor>,
        ) =>
          scene.nodes.push({
            kind: "path",
            d: horizontal
              ? rectPath(y, x, height, width)
              : rectPath(x, y, width, height),
            paint,
            mark,
            clip: p,
          });
        if (hasBox) {
          rect(
            at - size / 2 + stroke,
            boxTop + stroke,
            Math.max(0, size - stroke * 2),
            Math.max(0, boxBottom - boxTop - stroke * 2),
            {
              fill: style.fill ?? mixColor(options.background, paint.fill!, 0.3),
              fillOpacity: style.fillOpacity,
            },
          );
          rect(
            at - size / 2 + stroke / 2,
            boxTop + stroke / 2,
            Math.max(0, size - stroke),
            Math.max(0, boxBottom - boxTop - stroke),
            {
              stroke: paint.stroke,
              strokeWidth: stroke,
              strokeOpacity: style.strokeOpacity,
            },
          );
          const medianStart = Math.max(
            Math.round(map(median) - stroke / 2),
            boxTop + stroke,
          );
          const medianEnd = Math.min(
            Math.round(map(median) + stroke / 2),
            boxBottom - stroke,
          );
          if (medianStart < medianEnd)
            rect(
              at - size / 2 + stroke,
              medianStart,
              Math.max(0, size - stroke * 2),
              medianEnd - medianStart,
              { fill: paint.stroke, fillOpacity: style.strokeOpacity },
            );
        }
        Object.assign(scene.marks[mark].detail!, { q1, median, q3 });
        scene.marks[mark].value = median;
      }
    }
  }
}
function mixColor(background: string, foreground: string, amount: number) {
  const rgb = (value: string) =>
    /^#[0-9a-f]{6}$/i.test(value)
      ? [1, 3, 5].map((offset) => Number.parseInt(value.slice(offset, offset + 2), 16))
      : [21, 21, 24];
  const a = rgb(background);
  const b = rgb(foreground);
  return `#${a
    .map((value, index) =>
      Math.round(value * (1 - amount) + b[index] * amount)
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;
}

export function drawWaterfallScene(
  scene: ChartScene,
  rows: ChartRow[],
  model: ChartModel,
) {
  const options = model.options!;
  const field = model.series![0];
  const style = options.series[field];
  const horizontal = options.direction === "horizontal";
  const categoryAxis = horizontal ? options.axes.y : options.axes.x;
  const reverse = categoryAxis.reverse;
  const categoricalReverse = reverse && categoryAxis.type === "category";
  const labelRows = categoricalReverse ? [...rows].reverse() : rows;
  let total = 0;
  const segments = rows.map((row) => {
    const value = Number(row[field]) || 0;
    const from = total;
    total += value;
    return { row, value, from, to: total };
  });
  const values = [0, ...segments.flatMap((segment) => [segment.from, segment.to])];
  const layout = cartesianLayout(
    scene,
    model,
    labelRows.map((row) => categoryText(row[model.category!])),
    values,
    false,
    rows.map((row) => row[model.category!]),
  );
  const { p, map, start, end, center } = layout;
  const step = (end - start) / Math.max(1, rows.length);
  const width = layout.continuous ? layout.categoryBandwidth : step * 0.7;
  const renderedWidth = Math.round(width);
  const nodes: ChartScene["nodes"] = [];
  const connectors: string[] = [];
  for (const [index, segment] of segments.entries()) {
    const pos = layout.continuous
      ? Math.round(center(index))
      : Math.floor(start) +
        Math.round(
          ((categoricalReverse ? rows.length - 1 - index : index) + 0.15) * step,
        );
    const before = Math.round(map(segment.from));
    const after = Math.round(map(segment.to));
    const mark = sceneMark(scene, segment.row, field, segment.value, {
      from: segment.from,
      to: segment.to,
      rawWidth: width,
    });
    const itemStyle = waterfallItemStyle(model, segment.value);
    const paint = paintFor(
      {
        ...model,
        options: {
          ...options,
          series: { ...options.series, [field]: itemStyle },
        },
      },
      field,
      segment.value < 0 ? 1 : 0,
    );
    const raw = horizontal
      ? {
          x: Math.min(before, after),
          y: pos,
          width: Math.max(itemStyle.strokeWidth, Math.abs(after - before)),
          height: width,
        }
      : {
          x: pos,
          y: Math.min(before, after),
          width,
          height: Math.max(itemStyle.strokeWidth, Math.abs(after - before)),
        };
    const box = layout.continuous
      ? pixelAlignRect(raw.x, raw.y, raw.width, raw.height)
      : {
          ...raw,
          width: horizontal ? raw.width : renderedWidth,
          height: horizontal ? renderedWidth : raw.height,
          opacity: 1,
        };
    nodes.push(
      styledRectNode(
        box,
        raw.width && raw.height
          ? {
              ...paint,
              fillOpacity: (paint.fillOpacity ?? 1) * box.opacity,
              strokeOpacity: (paint.strokeOpacity ?? 1) * box.opacity,
            }
          : {},
        mark,
        p,
        itemStyle?.cornerRadius ?? style.cornerRadius,
      ),
    );
    if (index < segments.length - 1) {
      const next = layout.continuous
        ? Math.round(center(index + 1))
        : Math.floor(start) +
          Math.round(
            ((categoricalReverse ? rows.length - 2 - index : index + 1) + 0.15) * step,
          );
      const valuePosition = after + (Math.floor(style.connectorWidth ?? 2) % 2) / 2;
      const from = reverse ? pos : pos + width;
      const to = reverse ? next + width : next;
      connectors.push(
        horizontal
          ? `M${valuePosition},${from}L${valuePosition},${to}`
          : `M${from},${valuePosition}L${to},${valuePosition}`,
      );
    }
    if (itemStyle.labels) {
      const placement =
        itemStyle.labelPlacement === "inside"
          ? "inside-center"
          : itemStyle.labelPlacement === "outside"
            ? "outside-end"
            : itemStyle.labelPlacement;
      const upward =
        segment.value >= 0 !== (horizontal ? options.axes.x : options.axes.y).reverse;
      const direction = (upward ? 1 : -1) * (horizontal ? 1 : -1);
      const end = placement.endsWith("end");
      const outside = placement.startsWith("outside");
      const alignment = (outside ? 1 : -1) * (end ? 1 : -1);
      const spacing =
        Number((itemStyle.labelFont as unknown as { spacing?: number }).spacing ?? 0) +
        Number(itemStyle.labelPadding ?? 6);
      const formatter = (
        itemStyle as unknown as {
          labelFormatter?: (params: Record<string, unknown>) => unknown;
        }
      ).labelFormatter;
      const text =
        formatter?.({
          value: segment.value,
          datum: segment.row,
          itemId: segment.value < 0 ? "negative" : "positive",
          xKey: model.category,
          xValue: segment.row[model.category!],
          yKey: field,
          yValue: segment.value,
        }) ?? segment.value;
      let x = raw.x + raw.width / 2;
      let y = raw.y + raw.height / 2;
      let align: CanvasTextAlign = "center";
      let baseline: CanvasTextBaseline = "middle";
      if (placement !== "inside-center") {
        if (horizontal) {
          x =
            (upward ? raw.x : raw.x + raw.width) +
            raw.width * direction * (end ? 1 : 0) +
            spacing * alignment * direction;
          align = alignment === direction ? "left" : "right";
        } else {
          y =
            (upward ? raw.y + raw.height : raw.y) +
            raw.height * direction * (end ? 1 : 0) +
            spacing * alignment * direction;
          baseline = alignment === direction ? "top" : "bottom";
        }
      }
      sceneText(scene, String(text), x, y, itemStyle.labelFont, align, baseline);
    }
  }
  scene.nodes.push(
    {
      kind: "path",
      d: connectors.join(""),
      paint: {
        stroke: style.connectorColor ?? seriesColors.waterfallConnector,
        strokeWidth: style.connectorWidth ?? 2,
        strokeOpacity: style.connectorOpacity ?? 1,
        dash:
          style.connectorDashLength === undefined ? [] : [style.connectorDashLength],
      },
      clip: p,
    },
    ...nodes,
  );
}
