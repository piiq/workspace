import { layoutGroupedCategoryAxis } from "./grouped-axis";
import { chartColors, chartInteractionColors } from "./theme-colors";
import type { ChartModel } from "./types";

export function renderPlotGroupedAxis(element: HTMLElement, model: ChartModel) {
  element
    .querySelectorAll(".workspace-chart-grouped-axis,.workspace-chart-grouped-grid")
    .forEach((node) => node.remove());
  const plot = element as HTMLElement & { _fullLayout?: Record<string, any> };
  const layout = plot._fullLayout;
  const grouped = layout?.meta?.groupedCategory;
  const svg = element.querySelector("svg.main-svg");
  if (!model.groupedCategory || !grouped || !svg) return;
  const horizontal = model.options!.direction === "horizontal";
  const direction = horizontal ? "y" : "x";
  const axis = model.options!.axes[direction];
  const x = layout!.xaxis;
  const y = layout!.yaxis;
  const active = horizontal ? y : x;
  const span = active._length;
  const result = layoutGroupedCategoryAxis(grouped.labels, axis, span, direction);
  const side = axis.position ?? (horizontal ? "left" : "bottom");
  const left = horizontal && side === "right" ? x._offset + x._length : x._offset;
  const top = !horizontal && side === "bottom" ? y._offset + y._length : y._offset;
  const ns = "http://www.w3.org/2000/svg";
  const layer = document.createElementNS(ns, "g");
  const gridLayer = document.createElementNS(ns, "g");
  layer.classList.add("workspace-chart-grouped-axis");
  layer.style.pointerEvents = "none";
  layer.setAttribute("transform", `translate(${left},${top})`);
  gridLayer.classList.add("workspace-chart-grouped-grid");
  gridLayer.style.pointerEvents = "none";
  gridLayer.setAttribute("transform", `translate(${left},${top})`);
  const project = (index: number) => Number(active.l2p(index));
  const line = (
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    kind: "axis" | "tick" | "grid" = "axis",
  ) => {
    const node = document.createElementNS(ns, "line");
    node.dataset.axisPart = kind;
    for (const [name, value] of Object.entries({ x1, y1, x2, y2 }))
      node.setAttribute(name, String(value));
    node.setAttribute(
      "stroke",
      String(
        (kind === "grid"
          ? (axis.gridColor ?? model.options!.themeParams.gridLineColor)
          : kind === "tick"
            ? (axis.tickColor ?? chartInteractionColors.tick)
            : undefined) ??
          axis.lineColor ??
          String(model.options!.themeParams.axisColor ?? chartColors.dark.plotAxis),
      ),
    );
    node.setAttribute(
      "stroke-width",
      String(
        (kind === "grid"
          ? axis.gridWidth
          : kind === "tick"
            ? axis.tickWidth
            : axis.lineWidth) ?? 1,
      ),
    );
    if (kind === "grid" && axis.gridDashLength !== undefined)
      node.setAttribute(
        "stroke-dasharray",
        `${axis.gridDashLength},${axis.gridDashLength}`,
      );
    (kind === "grid" ? gridLayer : layer).append(node);
  };
  if (axis.line) line(0, 0, horizontal ? 0 : span, horizontal ? span : 0);
  for (const [index, tick] of result.ticks.entries()) {
    const position = Math.round(project(index - 0.5));
    if (position < 0 || position > span) continue;
    if (axis.grid) {
      const length = horizontal ? x._length : y._length;
      const sign = side === "bottom" || side === "right" ? -1 : 1;
      line(
        horizontal ? 0 : position,
        horizontal ? position : 0,
        horizontal ? sign * length : position,
        horizontal ? position : sign * length,
        "grid",
      );
    }
    if (!axis.ticks) continue;
    const sign = side === "top" || side === "left" ? -1 : 1;
    line(
      horizontal ? 0 : position,
      horizontal ? position : 0,
      horizontal ? sign * tick.size : position,
      horizontal ? position : sign * tick.size,
      "tick",
    );
  }
  for (const label of result.labels) {
    if (!label.text.trim()) continue;
    const position = project((label.start + label.end) / 2);
    const labelX = horizontal ? label.x : position;
    const labelY = horizontal ? position : label.y;
    if (position < 0 || position > span) continue;
    const node = document.createElementNS(ns, "text");
    node.textContent = label.text;
    for (const [name, value] of Object.entries({
      x: labelX,
      y: labelY,
      fill: label.font.color,
      "font-family": label.font.fontFamily,
      "font-size": label.font.fontSize,
      "font-weight": label.font.fontWeight ?? 400,
      "font-style": label.font.fontStyle ?? "normal",
      "text-anchor": "middle",
      "dominant-baseline": "middle",
    }))
      node.setAttribute(name, String(value));
    if (label.rotation)
      node.setAttribute("transform", `rotate(${label.rotation},${labelX},${labelY})`);
    layer.append(node);
  }
  if (axis.titleEnabled && axis.title) {
    const node = document.createElementNS(ns, "text");
    const sign = side === "top" || side === "left" ? -1 : 1;
    const offset = sign * (result.thickness + (axis.titleSpacing ?? 25));
    const titleX = horizontal ? offset : span / 2;
    const titleY = horizontal ? span / 2 : offset;
    node.classList.add("workspace-chart-grouped-title");
    node.textContent = axis.title;
    for (const [name, value] of Object.entries({
      x: titleX,
      y: titleY,
      fill: axis.titleFont.color,
      "font-family": axis.titleFont.fontFamily,
      "font-size": axis.titleFont.fontSize,
      "font-weight": axis.titleFont.fontWeight ?? 400,
      "font-style": axis.titleFont.fontStyle ?? "normal",
      "text-anchor": "middle",
      "dominant-baseline": sign < 0 ? "text-after-edge" : "text-before-edge",
    }))
      node.setAttribute(name, String(value));
    if (horizontal)
      node.setAttribute("transform", `rotate(${sign * 90},${titleX},${titleY})`);
    layer.append(node);
  }
  svg.insertBefore(gridLayer, svg.querySelector(":scope > .cartesianlayer"));
  svg.append(layer);
}
