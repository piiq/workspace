import type { ChartCrosshairStyle } from "./ChartCrosshair";
import { categoryText } from "./data";
import type { ChartColumn, ChartFont, ChartModel, ChartRow, ChartTheme } from "./types";
export type Box = { x: number; y: number; width: number; height: number };
export type SceneMark = {
  row: ChartRow;
  field: string;
  value: number;
  detail?: Record<string, unknown>;
};
export type Paint = {
  fill?: string;
  stroke?: string;
  strokeWidth?: number;
  fillOpacity?: number;
  strokeOpacity?: number;
  dash?: number[];
  dashOffset?: number;
  shadow?: { color: string; blur: number; x: number; y: number };
  gradient?: {
    x1: number;
    y1: number;
    x2: number;
    y2: number;
    stops: { offset: number; color: string }[];
  };
};
export type Primitive = (
  | {
      kind: "path";
      d: string;
      paint: Paint;
      mark?: number;
      clip?: Box;
      transform?: string;
    }
  | {
      kind: "text";
      text: string;
      x: number;
      y: number;
      font: ChartFont;
      align: CanvasTextAlign;
      baseline: CanvasTextBaseline;
      rotation?: number;
      opacity?: number;
    }
) & { motion?: (elapsed: number) => Primitive; clip?: Box };
export type ChartScene = {
  width: number;
  height: number;
  plot: Box;
  axisBounds?: Partial<Record<"x" | "y", Box>>;
  nodes: Primitive[];
  marks: SceneMark[];
  background?: string;
  backgroundImage?: ChartTheme["backgroundImage"];
  animation?: {
    enabled: boolean;
    duration: number;
    type: string;
    rows: ChartRow[];
  };
  interaction?: {
    nearest: "category" | "item" | "exact";
    horizontal: boolean;
    crosshair?: ChartCrosshairStyle & {
      labels: (mark: SceneMark, point: { x: number; y: number }) => [string, string];
    };
  };
  domains?: Record<string, unknown>;
};
export function textLineOffsets(node: Extract<Primitive, { kind: "text" }>) {
  const lines = node.text.split("\n");
  const height = Math.ceil(node.font.fontSize * 1.15);
  const modifier =
    node.baseline === "middle"
      ? 0.5
      : ["bottom", "ideographic"].includes(node.baseline)
        ? 1
        : 0;
  const origin = modifier * height * (1 - lines.length);
  return lines.map((text, index) => ({
    text,
    offset: origin + index * height,
  }));
}
export const point = (
  cx: number,
  cy: number,
  radius: number,
  angle: number,
): [number, number] => [cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius];
export const rectPath = (x: number, y: number, width: number, height: number) =>
  `M${x},${y}h${width}v${height}h${-width}Z`;
export const polygonPath = (points: number[][]) =>
  `${points.map(([x, y], index) => `${index ? "L" : "M"}${x},${y}`).join("")}Z`;
export function markerPath(
  x: number,
  y: number,
  size: number,
  shape: string,
  pixelOrigin = { x: 0, y: 0 },
) {
  if (shape === "circle") {
    const r = size / 2;
    const c = r * 0.5522847498307936;
    return `M${x + r},${y}C${x + r},${y + c} ${x + c},${y + r} ${x},${y + r}C${x - c},${y + r} ${x - r},${y + c} ${x - r},${y}C${x - r},${y - c} ${x - c},${y - r} ${x},${y - r}C${x + c},${y - r} ${x + r},${y - c} ${x + r},${y}Z`;
  }
  if (shape === "square") {
    const ratio = globalThis.devicePixelRatio || 1;
    const left =
      Math.round((x - size / 2 + pixelOrigin.x) * ratio) / ratio - pixelOrigin.x;
    const top =
      Math.round((y - size / 2 + pixelOrigin.y) * ratio) / ratio - pixelOrigin.y;
    const right =
      Math.round((x + size / 2 + pixelOrigin.x) * ratio) / ratio - pixelOrigin.x;
    const bottom =
      Math.round((y + size / 2 + pixelOrigin.y) * ratio) / ratio - pixelOrigin.y;
    return rectPath(left, top, right - left, bottom - top);
  }
  const polygons: Record<string, number[][]> = {
    diamond: [
      [0, -0.5],
      [0.5, 0],
      [0, 0.5],
      [-0.5, 0],
    ],
    triangle: [
      [0, -0.5],
      [0.5, 0.37],
      [-0.5, 0.37],
    ],
    plus: [
      [-1 / 6, -0.5],
      [1 / 6, -0.5],
      [1 / 6, -1 / 6],
      [0.5, -1 / 6],
      [0.5, 1 / 6],
      [1 / 6, 1 / 6],
      [1 / 6, 0.5],
      [-1 / 6, 0.5],
      [-1 / 6, 1 / 6],
      [-0.5, 1 / 6],
      [-0.5, -1 / 6],
      [-1 / 6, -1 / 6],
    ],
    cross: [
      [-0.25, -0.5],
      [0, -0.25],
      [0.25, -0.5],
      [0.5, -0.25],
      [0.25, 0],
      [0.5, 0.25],
      [0.25, 0.5],
      [0, 0.25],
      [-0.25, 0.5],
      [-0.5, 0.25],
      [-0.25, 0],
      [-0.5, -0.25],
    ],
  };
  if (polygons[shape])
    return polygonPath(polygons[shape].map(([a, b]) => [x + a * size, y + b * size]));
  if (shape === "heart") {
    const silhouette =
      "M-.4106969024216348 .0665111107797445C-.4871431195122091 .002365118214145312 -.5181184618646144 -.10109973060740919 -.48949737807887217 -.19670080817777258C-.46087629429313 -.292301885748136 -.37814190996116975 -.3617242771267632 -.27902322853130773 -.37330958943548576C-.17990454710144566 -.38489490174420826 -.08339037356984719 -.33642366199290474 -.033493649053890406 -.2500000000000001L.0584888892202555 -.2856969024216348C.11925373209217338 -.35811362221766563 .2156688115047956 -.39006210014216003 .30765396768561 -.368261217644956C.3996391238664244 -.34646033514775193 .4714603351477519 -.2746391238664245 .49326121764495595 -.1826539676856101C.51506210014216 -.09066881150479573 .4831136222176657 .0057462679078265355 .4106969024216349 .06651111077974445L0 .375Z";
    let index = 0;
    return silhouette.replace(/-?(?:\d*\.)?\d+(?:e[-+]?\d+)?/gi, (value) =>
      String(Number(value) * size + (index++ % 2 ? y : x)),
    );
  }
  return `${arcPath(x, y, size / 2, 0, Math.PI * 2)}Z`;
}
export function arcPath(
  cx: number,
  cy: number,
  radius: number,
  start: number,
  end: number,
  move = true,
) {
  const count = Math.max(1, Math.ceil(Math.abs(end - start) / (Math.PI / 2)));
  const step = (end - start) / count;
  const first = point(cx, cy, radius, start);
  let path = move ? `M${first.join(",")}` : "";
  for (const index of Array.from({ length: count }, (_, index) => index)) {
    const a = start + index * step;
    const b = a + step;
    const k = (4 / 3) * Math.tan(step / 4);
    const p = point(cx, cy, radius, a);
    const q = point(cx, cy, radius, b);
    path += `C${p[0] - Math.sin(a) * radius * k},${p[1] + Math.cos(a) * radius * k} ${q[0] + Math.sin(b) * radius * k},${q[1] - Math.cos(b) * radius * k} ${q[0]},${q[1]}`;
  }
  return path;
}
export function sectorPath(
  cx: number,
  cy: number,
  inner: number,
  outer: number,
  start: number,
  end: number,
  inset = 0,
) {
  if (end < start) [start, end] = [end, start];
  const span = Math.min(Math.PI * 2, end - start);
  if (span <= 0 || outer <= 0 || outer <= inner) return "";
  const outerInset = inset / Math.max(1, outer);
  const innerInset = inner ? inset / Math.max(1, inner) : 0;
  if (outerInset * 2 >= span || (inner && innerInset * 2 >= span)) return "";
  const a = start + outerInset;
  const b = start + span - outerInset;
  const c = start + span - innerInset;
  const d = start + innerInset;
  let path = arcPath(cx, cy, outer, a, b);
  const innerEnd = point(cx, cy, inner, c);
  path += `L${innerEnd.join(",")}`;
  if (inner) path += arcPath(cx, cy, inner, c, d, false);
  return `${path}Z`;
}
export function sceneText(
  scene: ChartScene,
  text: unknown,
  x: number,
  y: number,
  font: ChartFont,
  align: CanvasTextAlign = "center",
  baseline: CanvasTextBaseline = "middle",
  rotation?: number,
) {
  scene.nodes.push({
    kind: "text",
    text: String(text ?? ""),
    x,
    y,
    font,
    align,
    baseline,
    rotation,
  });
}
export function sceneMark(
  scene: ChartScene,
  row: ChartRow,
  field: string,
  value: number,
  detail?: Record<string, unknown>,
) {
  const index = scene.marks.length;
  scene.marks.push({ row, field, value, detail });
  return index;
}
export function paintFor(model: ChartModel, field: string, index: number): Paint {
  const options = model.options!;
  const style = options.series[field];
  return {
    fill: style?.fill ?? options.palette[index % options.palette.length],
    stroke: style?.stroke ?? options.strokes[index % options.strokes.length],
    strokeWidth: style?.strokeWidth ?? 0,
    fillOpacity: style?.fillOpacity ?? 1,
    strokeOpacity: style?.strokeOpacity ?? 1,
    dash:
      style?.lineDashLength !== undefined
        ? [style.lineDashLength]
        : style?.lineDash === "solid"
          ? []
          : style?.lineDash === "dot"
            ? [1, 3]
            : style?.lineDash === "longdash"
              ? [8, 4]
              : [4, 4],
    dashOffset: style?.lineDashOffset,
    shadow: style?.shadow
      ? {
          color: style.shadowColor,
          blur: style.shadowBlur,
          x: style.shadowX,
          y: style.shadowY,
        }
      : undefined,
  };
}
const escapeXml = (value: unknown) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (char) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&apos;",
      })[char]!,
  );
export function serializeScene(scene: ChartScene) {
  const definitions: string[] = [];
  const clips = new Map<string, string>();
  const body = scene.nodes
    .map((node, index) => {
      let clip = "";
      if (node.clip) {
        const key = JSON.stringify(node.clip);
        let id = clips.get(key);
        if (!id) {
          id = `scene-clip-${clips.size}`;
          clips.set(key, id);
          definitions.push(
            `<clipPath id="${id}"><rect x="${node.clip.x}" y="${node.clip.y}" width="${node.clip.width}" height="${node.clip.height}"/></clipPath>`,
          );
        }
        clip = ` clip-path="url(#${id})"`;
      }
      if (node.kind === "text")
        return `<text${clip} x="${node.x}" y="${node.y}" fill="${escapeXml(node.font.color)}" fill-opacity="${node.opacity ?? 1}" font-family="${escapeXml(node.font.fontFamily)}" font-size="${node.font.fontSize}" font-weight="${node.font.fontWeight ?? 400}" font-style="${node.font.fontStyle ?? "normal"}" text-anchor="${node.align === "left" || node.align === "start" ? "start" : node.align === "right" || node.align === "end" ? "end" : "middle"}" dominant-baseline="${node.baseline === "top" ? "text-before-edge" : node.baseline === "bottom" ? "text-after-edge" : node.baseline}"${node.rotation ? ` transform="rotate(${node.rotation},${node.x},${node.y})"` : ""}>${textLineOffsets(
          node,
        )
          .map(
            (line) =>
              `<tspan x="${node.x}" y="${node.y + line.offset}">${escapeXml(line.text)}</tspan>`,
          )
          .join("")}</text>`;
      const p = node.paint;
      let fill = p.fill ?? "none";
      if (p.gradient) {
        const gradient = p.gradient;
        const id = `scene-gradient-${index}`;
        definitions.push(
          `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${gradient.x1}" y1="${gradient.y1}" x2="${gradient.x2}" y2="${gradient.y2}">${gradient.stops.map((stop) => `<stop offset="${stop.offset}" stop-color="${escapeXml(stop.color)}"/>`).join("")}</linearGradient>`,
        );
        fill = `url(#${id})`;
      }
      if (p.shadow && (p.fill || p.gradient)) {
        const id = `scene-shadow-${index}`;
        const geometry = `d="${node.d}"${clip}${node.transform ? ` transform="${node.transform}"` : ""}`;
        definitions.push(
          `<filter id="${id}" filterUnits="userSpaceOnUse" x="0" y="0" width="${scene.width}" height="${scene.height}"><feDropShadow dx="${p.shadow.x}" dy="${p.shadow.y}" stdDeviation="${p.shadow.blur / 2}" flood-color="${escapeXml(p.shadow.color)}"/></filter>`,
        );
        return `<path ${geometry} fill="${escapeXml(fill)}" fill-opacity="${p.fillOpacity ?? 1}" stroke="none" filter="url(#${id})"/>${p.stroke && p.strokeWidth ? `<path ${geometry} fill="none" stroke="${escapeXml(p.stroke)}" stroke-width="${p.strokeWidth}" stroke-opacity="${p.strokeOpacity ?? 1}" stroke-dasharray="${p.dash?.join(" ") ?? ""}" stroke-dashoffset="${p.dashOffset ?? 0}"/>` : ""}`;
      }
      return `<path d="${node.d}" fill="${escapeXml(fill)}" fill-opacity="${p.fillOpacity ?? 1}" stroke="${escapeXml(p.stroke ?? "none")}" stroke-width="${p.strokeWidth ?? 0}" stroke-opacity="${p.strokeOpacity ?? 1}" stroke-dasharray="${p.dash?.join(" ") ?? ""}" stroke-dashoffset="${p.dashOffset ?? 0}"${clip}${node.transform ? ` transform="${node.transform}"` : ""}/>`;
    })
    .join("");
  const image = scene.backgroundImage;
  const imageWidth = image?.width ?? scene.width;
  const imageHeight = image?.height ?? scene.height;
  const imageX =
    image?.left ??
    (image?.right === undefined ? 0 : scene.width - image.right - imageWidth);
  const imageY =
    image?.top ??
    (image?.bottom === undefined ? 0 : scene.height - image.bottom - imageHeight);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${scene.width}" height="${scene.height}" viewBox="0 0 ${scene.width} ${scene.height}"><defs>${definitions.join("")}</defs>${scene.background ? `<rect width="100%" height="100%" fill="${escapeXml(scene.background)}"/>` : ""}${image?.enabled && image.url ? `<image href="${escapeXml(image.url)}" x="${imageX}" y="${imageY}" width="${imageWidth}" height="${imageHeight}" opacity="${image.opacity ?? 1}" preserveAspectRatio="none"/>` : ""}${body}</svg>`;
}

export function sceneCategoryLabel(
  row: ChartRow,
  model: ChartModel,
  columns: ChartColumn[],
  field = model.category ?? "__category__",
) {
  const column = columns.find((column) => (column.field ?? column.colId) === field);
  const raw = row[field];
  const date = /date|time/i.test(String(column?.cellDataType ?? column?.type ?? ""));
  const value = date && typeof raw === "number" ? new Date(raw) : raw;
  const axis =
    model.options!.axes[model.options!.direction === "horizontal" ? "y" : "x"];
  const formatter = (
    axis as typeof axis & {
      formatter?: (params: Record<string, unknown>) => unknown;
    }
  ).formatter;
  if (formatter) {
    const getColumn = (field: string) => {
      const column = columns.find((column) => (column.field ?? column.colId) === field);
      return column ? { getColDef: () => column } : undefined;
    };
    return categoryText(
      formatter({
        value,
        boundSeries: [{ key: field }],
        context: {
          api: {
            getColumn,
            getColumnDef: (field: string) => getColumn(field)?.getColDef(),
          },
        },
      }),
    );
  }
  if (typeof column?.valueFormatter === "function")
    return String(column.valueFormatter({ value, colDef: column, data: row }));
  return value instanceof Date
    ? value.toISOString().slice(0, 19).replace("T", " ").replace(" 00:00:00", "")
    : categoryText(value);
}
