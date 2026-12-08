import type { Box, Primitive } from "./scene";
import type { ChartModel } from "./types";
let canvas: CanvasRenderingContext2D | undefined;
export function axisHitBounds(
  nodes: Primitive[],
  plot: Box,
  model: ChartModel,
): Partial<Record<"x" | "y", Box>> {
  canvas ??= document.createElement("canvas").getContext("2d")!;
  const result: Partial<Record<"x" | "y", Box>> = {};
  const add = (axis: "x" | "y", box: Box) => {
    const a = result[axis];
    if (!a) {
      result[axis] = box;
      return;
    }
    const x = Math.min(a.x, box.x),
      y = Math.min(a.y, box.y);
    result[axis] = {
      x,
      y,
      width: Math.max(a.x + a.width, box.x + box.width) - x,
      height: Math.max(a.y + a.height, box.y + box.height) - y,
    };
  };
  for (const axis of ["x", "y"] as const) {
    const options = model.options!.axes[axis];
    if (!options.enabled) continue;
    add(
      axis,
      axis === "x"
        ? {
            x: plot.x,
            y: options.position === "top" ? plot.y : plot.y + plot.height,
            width: plot.width,
            height: 0,
          }
        : {
            x: options.position === "right" ? plot.x + plot.width : plot.x,
            y: plot.y,
            width: 0,
            height: plot.height,
          },
    );
  }
  for (const node of nodes) {
    if (node.kind !== "text") continue;
    const axis =
      (node.x < plot.x || node.x > plot.x + plot.width) &&
      node.y >= plot.y &&
      node.y <= plot.y + plot.height
        ? "y"
        : node.y < plot.y || node.y > plot.y + plot.height
          ? "x"
          : undefined;
    if (!axis || !model.options!.axes[axis].enabled) continue;
    canvas.font = `${node.font.fontStyle ?? "normal"} ${node.font.fontWeight ?? 400} ${node.font.fontSize}px ${node.font.fontFamily}`;
    const metrics = canvas.measureText(node.text) as TextMetrics & {
        emHeightAscent?: number;
        emHeightDescent?: number;
      },
      height =
        (metrics.fontBoundingBoxAscent ??
          metrics.emHeightAscent ??
          node.font.fontSize) +
        (metrics.fontBoundingBoxDescent ?? metrics.emHeightDescent ?? 0),
      width = metrics.width,
      x =
        node.align === "center"
          ? -width / 2
          : node.align === "right" || node.align === "end"
            ? -width
            : 0,
      y =
        node.baseline === "middle"
          ? -height / 2
          : node.baseline === "bottom"
            ? -height
            : 0,
      a = ((node.rotation ?? 0) * Math.PI) / 180,
      corners = [
        [x, y],
        [x + width, y],
        [x, y + height],
        [x + width, y + height],
      ].map(([px, py]) => ({
        x: node.x + px * Math.cos(a) - py * Math.sin(a),
        y: node.y + px * Math.sin(a) + py * Math.cos(a),
      })),
      left = Math.min(...corners.map((p) => p.x)),
      top = Math.min(...corners.map((p) => p.y));
    add(axis, {
      x: left,
      y: top,
      width: Math.max(...corners.map((p) => p.x)) - left,
      height: Math.max(...corners.map((p) => p.y)) - top,
    });
  }
  return result;
}
export function plotAxisHitBounds(
  element: HTMLDivElement,
  model: ChartModel,
): Partial<Record<"x" | "y", Box>> {
  const full = (element as any)._fullLayout;
  if (!full?.xaxis || !full?.yaxis) return {};
  const p = {
      x: full.xaxis._offset,
      y: full.yaxis._offset,
      width: full.xaxis._length,
      height: full.yaxis._length,
    },
    nodes: Primitive[] = [];
  for (const direction of ["x", "y"] as const) {
    const axis = full[`${direction}axis`],
      style = model.options!.axes[direction];
    for (const tick of axis._vals ?? []) {
      const coordinate =
        Math.floor(axis.l2p(tick.x)) + (direction === "x" ? p.x : p.y);
      nodes.push({
        kind: "text",
        text: String(tick.text).replace(/<[^>]+>/g, ""),
        font: style.font,
        x:
          direction === "x"
            ? coordinate
            : style.position === "right"
              ? p.x + p.width + style.labelSpacing
              : p.x - style.labelSpacing,
        y:
          direction === "y"
            ? coordinate
            : style.position === "top"
              ? p.y - style.labelSpacing
              : p.y + p.height + style.labelSpacing,
        align:
          direction === "x"
            ? "center"
            : style.position === "right"
              ? "left"
              : "right",
        baseline:
          direction === "y"
            ? "middle"
            : style.position === "top"
              ? "bottom"
              : "top",
        rotation: style.rotation,
      });
    }
  }
  return axisHitBounds(nodes, p, model);
}
