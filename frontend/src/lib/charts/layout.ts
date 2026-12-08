import type { ChartAxis, ChartFont } from "./types";

type TimeInterval = {
  unit:
    | "millisecond"
    | "second"
    | "minute"
    | "hour"
    | "day"
    | "week"
    | "month"
    | "year";
  step: number;
  duration: number;
};
const day = 86400000;
const timeIntervals: TimeInterval[] = (
  [
    ["second", 1000, [1, 5, 15, 30]],
    ["minute", 60000, [1, 5, 15, 30]],
    ["hour", 3600000, [1, 3, 6, 12]],
    ["day", day, [1, 2]],
    ["week", day * 7, [1, 2, 3]],
    ["month", day * 30, [1, 2, 3, 4, 6]],
    ["year", day * 365, [1]],
  ] as [TimeInterval["unit"], number, number[]][]
).flatMap(([unit, duration, steps]) =>
  steps.map((step) => ({ unit, step, duration: duration * step })),
);
function timeInterval(min: number, max: number, count: number): TimeInterval {
  const target = Math.abs(max - min) / Math.max(1, count);
  if (target < 1000) {
    const power = 10 ** Math.floor(Math.log10(Math.max(1, target)));
    const step = [1, 2, 5, 10]
      .map((factor) => factor * power)
      .reduce((a, b) => (Math.abs(a - target) < Math.abs(b - target) ? a : b));
    return { unit: "millisecond", step, duration: step };
  }
  if (target > day * 365) {
    const domain = niceNumericDomain(
      [min / (day * 365), max / (day * 365)],
      false,
      count,
    );
    const step =
      domain.ticks.length > 1 ? domain.ticks[1] - domain.ticks[0] : 1;
    return { unit: "year", step, duration: step * day * 365 };
  }
  return timeIntervals.reduce((a, b) =>
    Math.abs(a.duration - target) < Math.abs(b.duration - target) ? a : b,
  );
}
function floorTime(value: number, interval: TimeInterval) {
  const d = new Date(value),
    { unit, step } = interval;
  if (unit === "millisecond") return Math.floor(value / step) * step;
  d.setMilliseconds(0);
  if (unit === "second") {
    d.setSeconds(Math.floor(d.getSeconds() / step) * step);
    return +d;
  }
  d.setSeconds(0);
  if (unit === "minute") {
    d.setMinutes(Math.floor(d.getMinutes() / step) * step);
    return +d;
  }
  d.setMinutes(0);
  if (unit === "hour") {
    d.setHours(Math.floor(d.getHours() / step) * step);
    return +d;
  }
  d.setHours(0);
  if (unit === "day") return +d;
  if (unit === "week") {
    d.setDate(d.getDate() - d.getDay());
    const epoch = +new Date(1970, 0, 4),
      weeks = Math.round((+d - epoch) / (day * 7));
    d.setDate(d.getDate() - (((weeks % step) + step) % step) * 7);
    return +d;
  }
  d.setDate(1);
  if (unit === "month") return +d;
  d.setMonth(0);
  d.setFullYear(Math.floor(d.getFullYear() / step) * step);
  return +d;
}
function nextTime(value: number, interval: TimeInterval) {
  const d = new Date(value),
    { unit, step } = interval;
  if (unit === "year") d.setFullYear(d.getFullYear() + step);
  else if (unit === "month") d.setMonth(d.getMonth() + step);
  else if (unit === "week") d.setDate(d.getDate() + step * 7);
  else if (unit === "day") d.setDate(d.getDate() + step);
  else return value + interval.duration;
  return +d;
}
export function niceTimeDomain(
  values: number[],
  count = 5,
  minimum?: number,
  maximum?: number,
) {
  let min = minimum ?? Math.min(...values),
    max = maximum ?? Math.max(...values);
  if (!Number.isFinite(min) || !Number.isFinite(max)) {
    min = 0;
    max = day;
  }
  if (min === max) max = min + day;
  let interval = timeInterval(min, max, count);
  for (const _ of [0, 1, 2, 3]) {
    interval = timeInterval(min, max, count);
    const low = floorTime(min, interval);
    let high = low;
    while (high < max) high = nextTime(high, interval);
    const nextMin = minimum ?? low,
      nextMax = maximum ?? high;
    if (nextMin === min && nextMax === max) break;
    min = nextMin;
    max = nextMax;
  }
  const ticks: number[] = [];
  if (count === 2) ticks.push(min, max);
  else
    for (
      let tick = floorTime(min, interval);
      tick <= max;
      tick = nextTime(tick, interval)
    )
      if (tick >= min) ticks.push(tick);
  return { min, max, ticks };
}

export function niceNumericDomain(
  values: number[],
  includeZero = false,
  count = 5,
  minimum?: number,
  maximum?: number,
  maximumTicks?: number,
) {
  let min = minimum ?? Math.min(...values),
    max = maximum ?? Math.max(...values);
  if (!Number.isFinite(min) || !Number.isFinite(max)) {
    min = 0;
    max = 1;
  }
  if (includeZero) {
    if (minimum === undefined) min = Math.min(0, min);
    if (maximum === undefined) max = Math.max(0, max);
  }
  if (min === max) {
    min = Math.min(0, min);
    max = max || 1;
  }
  const stepFor = (low: number, high: number) => {
    const approximate = (high - low) / Math.max(1, count),
      power = Math.floor(Math.log10(approximate)),
      error = approximate / 10 ** power;
    return (
      (error >= Math.sqrt(50)
        ? 10
        : error >= Math.sqrt(10)
          ? 5
          : error >= Math.sqrt(2)
            ? 2
            : 1) *
      10 ** power
    );
  };
  let step = stepFor(min, max);
  for (const _ of [0, 1, 2, 3, 4]) {
    const low = minimum ?? Math.floor(min / step) * step,
      high = maximum ?? Math.ceil(max / step) * step,
      next = stepFor(low, high);
    min = low;
    max = high;
    if (next === step) break;
    step = next;
  }
  while (
    (max - min) / step >
    (maximumTicks === undefined ? 6 : Math.max(1, maximumTicks - 1))
  ) {
    const power = 10 ** Math.floor(Math.log10(step)),
      factor = step / power;
    step = (factor < 2 ? 2 : factor < 5 ? 5 : 10) * power;
    min = minimum ?? Math.floor(min / step) * step;
    max = maximum ?? Math.ceil(max / step) * step;
  }
  const ticks = Array.from(
    {
      length: Math.max(
        0,
        Math.floor(max / step + 1e-10) - Math.ceil(min / step - 1e-10) + 1,
      ),
    },
    (_, index) =>
      Number(((Math.ceil(min / step - 1e-10) + index) * step).toPrecision(14)),
  );
  return { min, max, ticks };
}
let context: CanvasRenderingContext2D | null | undefined;
export function measureChartLabel(text: string, font: ChartFont) {
  if (context === undefined)
    context =
      typeof document === "undefined"
        ? null
        : document.createElement("canvas").getContext("2d");
  if (!context)
    return { width: text.length * font.fontSize * 0.6, height: font.fontSize };
  context.font = `${font.fontStyle ?? "normal"} ${font.fontWeight ?? 400} ${font.fontSize}px ${font.fontFamily}`;
  context.textAlign = "start";
  context.textBaseline = "alphabetic";
  const lines = text.split(/<br>|\n/),
    metrics = lines.map((line) => context!.measureText(line));
  return {
    width: Math.max(
      0,
      ...metrics.map(
        (metric) =>
          metric.actualBoundingBoxLeft + metric.actualBoundingBoxRight,
      ),
    ),
    height:
      Math.max(
        0,
        ...metrics.map(
          (metric) =>
            metric.actualBoundingBoxAscent + metric.actualBoundingBoxDescent,
        ),
      ) * lines.length,
  };
}
export function measureChartAxisLabel(
  text: string,
  font: ChartFont,
  direction: "x" | "y",
  rotation = 0,
  position: ChartAxis["position"] = direction === "x" ? "bottom" : "left",
  automatic = false,
) {
  const fallback = measureChartLabel(text, font);
  if (!context)
    return {
      ...fallback,
      spanWidth: fallback.width,
      spanHeight: fallback.height,
    };
  const alignment = chartAxisLabelAlignment(
    direction,
    rotation,
    position,
    automatic,
  );
  context.textAlign = alignment.align;
  context.textBaseline = alignment.baseline;
  const metrics = text
    .split(/<br>|\n/)
    .map((line) => context!.measureText(line));
  const first = metrics[0] as TextMetrics & {
      emHeightAscent?: number;
      emHeightDescent?: number;
    },
    last = metrics.at(-1)!,
    lineHeight =
      (first.fontBoundingBoxAscent ?? first.emHeightAscent ?? font.fontSize) +
      (first.fontBoundingBoxDescent ?? first.emHeightDescent ?? 0),
    distance = (metrics.length - 1) * lineHeight,
    left = -Math.max(
      0,
      ...metrics.map((metric) => metric.actualBoundingBoxLeft),
    ),
    top =
      -first.actualBoundingBoxAscent -
      distance *
        (alignment.baseline === "middle"
          ? 0.5
          : alignment.baseline === "bottom"
            ? 1
            : 0),
    width = Math.max(0, ...metrics.map((metric) => metric.width)),
    height =
      first.actualBoundingBoxAscent + last.actualBoundingBoxDescent + distance,
    angle = (rotation * Math.PI) / 180,
    corners = [
      [left, top],
      [left + width, top],
      [left, top + height],
      [left + width, top + height],
    ].map(([x, y]) => ({
      x: x * Math.cos(angle) - y * Math.sin(angle),
      y: x * Math.sin(angle) + y * Math.cos(angle),
    }));
  return {
    width: Math.max(
      0,
      ...corners.map((point) => (position === "right" ? point.x : -point.x)),
    ),
    height: Math.max(
      0,
      ...corners.map((point) => (position === "top" ? -point.y : point.y)),
    ),
    spanWidth:
      Math.max(...corners.map((point) => point.x)) -
      Math.min(...corners.map((point) => point.x)),
    spanHeight:
      Math.max(...corners.map((point) => point.y)) -
      Math.min(...corners.map((point) => point.y)),
  };
}
export function chartAxisLabelAlignment(
  direction: "x" | "y",
  rotation: number,
  position: ChartAxis["position"],
  automatic = false,
) {
  const angle = ((rotation % 360) + 360) % 360;
  if (direction === "y")
    return {
      align: position === "right" ? ("start" as const) : ("end" as const),
      baseline: "middle" as const,
    };
  if (!angle)
    return {
      align: "center" as const,
      baseline: position === "top" ? ("bottom" as const) : ("top" as const),
    };
  return {
    align:
      angle <= 180 === (position !== "top")
        ? ("start" as const)
        : ("end" as const),
    baseline: automatic
      ? position === "top"
        ? ("bottom" as const)
        : ("top" as const)
      : ("middle" as const),
  };
}
export function chartAxisText(value: unknown, axis: ChartAxis) {
  const formatter = (
    axis as ChartAxis & {
      formatter?: (params: Record<string, unknown>) => unknown;
    }
  ).formatter;
  if (formatter) return String(formatter({ value }));
  if (typeof value !== "number" || Math.abs(value) <= 1e6) return String(value);
  const magnitude = Math.min(4, Math.floor(Math.log10(Math.abs(value)) / 3));
  return `${(value / 10 ** (magnitude * 3)).toFixed(2)} ${["", "", "M", "B", "T"][magnitude]}`;
}

export function layoutCategoryAxisTicks(
  labels: string[],
  axis: ChartAxis,
  span: number,
  range: [number, number],
  direction: "x" | "y" = "x",
) {
  const powerOfTwo = (value: number) =>
      value < 1 ? 0 : 2 ** Math.floor(Math.log2(value)),
    metrics = labels.map((text) => measureChartLabel(text, axis.font)),
    distance = Math.abs(range[1] - range[0]) || 1,
    overlaps = (indices: number[], rotation: number) => {
      const angle = (rotation * Math.PI) / 180,
        padding = axis.labelMinSpacing ?? (rotation ? 0 : 10),
        boxes: { x: number; y: number; width: number; height: number }[] = [];
      for (const index of indices) {
        if (!labels[index]) continue;
        const position = (index * span) / distance,
          box = {
            x:
              position *
              (direction === "x" ? Math.cos(angle) : Math.sin(angle)),
            y:
              position *
              (direction === "x" ? -Math.sin(angle) : Math.cos(angle)),
            width: metrics[index].width,
            height: metrics[index].height,
          };
        if (
          boxes.some(
            (previous) =>
              Math.abs(box.x - previous.x) <
                (box.width + previous.width) / 2 + padding &&
              Math.abs(box.y - previous.y) <
                (box.height + previous.height) / 2 + padding,
          )
        )
          return true;
        boxes.push(box);
      }
      return false;
    };
  let stride = Math.max(
    1,
    powerOfTwo(
      Math.floor(
        labels.length / Math.max(1, Math.ceil(span / axis.font.fontSize)),
      ),
    ),
  );
  while (labels.length) {
    // Category ticks use power-of-two intervals with centered remainder space.
    const inset = powerOfTwo(Math.floor((labels.length % stride) / 2)),
      indices = Array.from(
        { length: Math.ceil((labels.length - inset) / stride) },
        (_, index) => inset + index * stride,
      );
    let rotation = axis.rotation;
    if (axis.enabled && axis.labelAvoidCollisions !== false) {
      if (
        direction === "x" &&
        axis.autoRotate &&
        !axis.rotationExplicit &&
        !rotation &&
        overlaps(indices, rotation)
      )
        rotation = -25;
      if (overlaps(indices, rotation)) {
        stride *= 2;
        continue;
      }
    }
    return { indices, rotation };
  }
  return { indices: [] as number[], rotation: axis.rotation };
}

export function resolveChartAxisRotation(
  axis: ChartAxis,
  labels: string[],
  span: number,
  area = false,
) {
  if (
    !axis.autoRotate ||
    axis.rotationExplicit ||
    axis.rotation !== 0 ||
    labels.length < 2
  )
    return axis.rotation;
  const step = span / Math.max(1, area ? labels.length - 1 : labels.length),
    widths = labels.map(
      (label) =>
        measureChartAxisLabel(label, axis.font, "x", 0, axis.position)
          .spanWidth,
    );
  return widths.some(
    (width, index) => index > 0 && (width + widths[index - 1]) / 2 + 5 > step,
  )
    ? -25
    : 0;
}

export function chartAxisSpace(
  axis: ChartAxis,
  texts: string[],
  direction: "x" | "y",
  span: number,
  area = false,
) {
  const rotation =
    direction === "x"
      ? resolveChartAxisRotation(axis, texts, span, area)
      : axis.rotation;
  return (
    (axis.enabled
      ? Math.ceil(
          Math.max(
            0,
            ...texts.map(
              (text) =>
                measureChartAxisLabel(
                  text,
                  axis.font,
                  direction,
                  rotation,
                  axis.position,
                  rotation !== axis.rotation,
                )[direction === "x" ? "height" : "width"],
            ),
          ) +
            axis.labelSpacing +
            (axis.ticks ? axis.tickSize : 0),
        )
      : 0) +
    (axis.titleEnabled
      ? Math.ceil(axis.titleFont.fontSize * 1.15) + (axis.titleSpacing ?? 10)
      : 0)
  );
}
