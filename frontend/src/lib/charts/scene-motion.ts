import { sectorPath, type ChartScene, type Primitive } from "./scene";
import { radialColumnPath } from "./scene-polar";
import type { ChartModel, ChartRow } from "./types";

const clamp = (value: number) => Math.max(0, Math.min(1, value));
const ease = (value: number) => Math.sin((clamp(value) * Math.PI) / 2);
function scaled(
  node: Primitive,
  x: number,
  y: number,
  sx: number,
  sy: number,
): Primitive {
  if (node.kind === "text")
    return {
      ...node,
      x: x + (node.x - x) * sx,
      y: y + (node.y - y) * sy,
      font: { ...node.font, fontSize: node.font.fontSize * Math.min(sx, sy) },
      opacity: sx && sy ? node.opacity : 0,
    };
  return {
    ...node,
    transform: `matrix(${sx} 0 0 ${sy} ${x * (1 - sx)} ${y * (1 - sy)})`,
  };
}
export function attachSceneMotion(
  scene: ChartScene,
  model: ChartModel,
  rows: ChartRow[],
) {
  const options = model.options!,
    type = model.chartType;
  scene.animation = { ...options.animation, type, rows };
  if (
    !options.animation.enabled ||
    ["treemap", "heatmap", "pie", "donut"].includes(type)
  )
    return;
  const p = scene.plot,
    horizontal = options.direction === "horizontal",
    polar = scene.domains?.polar as
      | {
          cx: number;
          cy: number;
          radius: number;
          innerRadius: number;
          angularDomain: [number, number];
        }
      | undefined,
    domain = scene.domains?.[horizontal ? "x" : "y"] as
      | [number, number]
      | undefined,
    manual = horizontal ? options.zoom.rangeX : options.zoom.rangeY,
    bounds = manual?.map(Number) ?? domain,
    axis = horizontal ? options.axes.x : options.axes.y,
    numeric = (value: number) => {
      const ratio =
        (value - (bounds?.[0] ?? 0)) /
        ((bounds?.[1] ?? 1) - (bounds?.[0] ?? 0) || 1);
      return horizontal
        ? p.x + (axis.reverse ? 1 - ratio : ratio) * p.width
        : p.y + (axis.reverse ? ratio : 1 - ratio) * p.height;
    };
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.style.cssText = "position:fixed;left:-10000px;top:0;visibility:hidden";
  document.body.append(svg);
  const boxOf = (node: Extract<Primitive, { kind: "path" }>) => {
    const path = document.createElementNS(
      svg.namespaceURI,
      "path",
    ) as SVGPathElement;
    path.setAttribute("d", node.d);
    svg.append(path);
    return path.getBBox();
  };
  try {
    for (const node of scene.nodes) {
      if (type === "sunburst") {
        if (
          (node.kind === "path" && node.mark !== undefined) ||
          (node.kind === "text" && node.x <= p.x + p.width)
        )
          node.motion = (time) =>
            scaled(
              node,
              p.x + p.width / 2,
              p.y + p.height / 2,
              ease(time / 0.5),
              ease(time / 0.5),
            );
        continue;
      }
      if (node.kind !== "path") continue;
      const mark = node.mark === undefined ? undefined : scene.marks[node.mark];
      if (["funnel", "coneFunnel", "pyramid"].includes(type)) {
        const box = boxOf(node),
          cx = box.x + box.width / 2,
          cy = box.y + box.height / 2;
        node.motion = (time) =>
          scaled(
            node,
            cx,
            cy,
            horizontal ? 1 : ease(time / (type === "pyramid" ? 0.5 : 1)),
            horizontal ? ease(time / (type === "pyramid" ? 0.5 : 1)) : 1,
          );
      } else if (type === "rangeBar" && mark) {
        const box = boxOf(node),
          origin = horizontal ? box.x + box.width / 2 : box.y + box.height / 2;
        node.motion = (time) =>
          scaled(
            node,
            horizontal ? origin : 0,
            horizontal ? 0 : origin,
            horizontal ? ease(time) : 1,
            horizontal ? 1 : ease(time),
          );
      } else if (type === "boxPlot" && mark) {
        const origin = Math.round(numeric(Number(mark.detail?.median)));
        node.motion = (time) =>
          scaled(
            node,
            horizontal ? origin : 0,
            horizontal ? 0 : origin,
            horizontal ? ease(time) : 1,
            horizontal ? 1 : ease(time),
          );
      } else if (
        type === "waterfall" &&
        (mark ||
          (node.clip &&
            node.paint.stroke ===
              (options.series[model.series![0]].connectorColor ?? "#a1a1a1")))
      ) {
        const origin = numeric(0),
          box = boxOf(node),
          ratio =
            mark?.detail?.rawWidth === undefined
              ? 1
              : Number(mark.detail.rawWidth) /
                (horizontal ? box.height : box.width);
        node.motion = (time) =>
          scaled(
            node,
            horizontal ? origin : box.x,
            horizontal ? box.y : origin,
            horizontal ? ease(time) : ratio,
            horizontal ? ratio : ease(time),
          );
      } else if (type === "rangeArea" && node.clip) {
        if (!mark)
          node.motion = (time) => ({
            ...node,
            clip: { ...p, width: p.width * ease(time) },
          });
        else {
          const path = document.createElementNS(svg.namespaceURI, "path");
          path.setAttribute("d", node.d);
          svg.append(path);
          const box = (path as SVGPathElement).getBBox(),
            x = box.x + box.width / 2,
            y = box.y + box.height / 2,
            delay = Math.asin(clamp((x - p.x) / p.width)) / (Math.PI / 2);
          node.motion = (time) =>
            scaled(
              node,
              x,
              y,
              ease((time - delay) / 0.2),
              ease((time - delay) / 0.2),
            );
        }
      } else if (["radarLine", "radarArea"].includes(type) && polar) {
        if (mark)
          node.motion = (time) => ({
            ...node,
            paint: {
              ...node.paint,
              fillOpacity:
                (node.paint.fillOpacity ?? 1) * ease((time - 1) / 0.25),
              strokeOpacity:
                (node.paint.strokeOpacity ?? 1) * ease((time - 1) / 0.25),
            },
          });
        else if (
          node.paint.fill ||
          options.palette.includes(node.paint.stroke ?? "") ||
          options.strokes.includes(node.paint.stroke ?? "")
        ) {
          node.motion = (time) => {
            let index = 0;
            const values =
              node.d.match(/-?\d*\.?\d+(?:e[-+]?\d+)?/gi)?.map(Number) ?? [];
            return {
              ...node,
              d: node.d.replace(/-?\d*\.?\d+(?:e[-+]?\d+)?/gi, () => {
                const i = index++,
                  a = values[i - (i % 2)] - polar.cx,
                  b = values[i - (i % 2) + 1] - polar.cy,
                  angle = Math.atan2(b, a),
                  origin =
                    i % 2
                      ? polar.cy + polar.innerRadius * Math.sin(angle)
                      : polar.cx + polar.innerRadius * Math.cos(angle);
                return String(origin + (values[i] - origin) * clamp(time));
              }),
            };
          };
        }
      } else if (type === "radialColumn" && mark?.detail?.column) {
        const column = mark.detail.column as Parameters<
          typeof radialColumnPath
        >;
        node.motion = (time) => {
          const values = [...column] as typeof column;
          values[2] = column[6] + (column[2] - column[6]) * ease(time);
          values[3] = column[6] + (column[3] - column[6]) * ease(time);
          return { ...node, d: radialColumnPath(...values) };
        };
      } else if (
        ["nightingale", "radialBar"].includes(type) &&
        mark?.detail?.sector &&
        polar
      ) {
        const s = mark.detail.sector as {
          cx: number;
          cy: number;
          inner: number;
          outer: number;
          start: number;
          end: number;
        };
        node.motion = (time) => {
          const v = ease(time),
            origin =
              1.5 * Math.PI +
              ((0 - polar.angularDomain[0]) /
                (polar.angularDomain[1] - polar.angularDomain[0])) *
                Math.PI *
                2;
          return {
            ...node,
            d: sectorPath(
              s.cx,
              s.cy,
              type === "radialBar" ? s.inner : s.inner * v,
              type === "radialBar" ? s.outer : s.outer * v,
              type === "radialBar" ? origin + (s.start - origin) * v : s.start,
              type === "radialBar" ? origin + (s.end - origin) * v : s.end,
            ),
          };
        };
      }
    }
  } finally {
    svg.remove();
  }
}
