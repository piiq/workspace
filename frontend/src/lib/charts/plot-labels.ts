import { seriesValueLabel, transposeChartRows } from "./data";
import { measureChartLabel } from "./layout";
import { markerPath } from "./scene";
import type { ChartModel, ChartRow } from "./types";

/** Cartesian labels use the same padding and anchors as Workspace's chart editor. */
export function renderPlotLabels(
  element: HTMLElement,
  sourceModel: ChartModel,
  rows: ChartRow[] = [],
) {
  const model = transposeChartRows(rows, sourceModel).model;
  element.querySelector(".workspace-chart-data-labels")?.remove();
  const plot = element as any,
    svg = element.querySelector("svg.main-svg");
  if (!svg || !plot._fullLayout) return;
  const layer = document.createElementNS("http://www.w3.org/2000/svg", "g");
  layer.classList.add("workspace-chart-data-labels");
  layer.style.pointerEvents = "none";
  const placed: DOMRect[] = [];
  for (const [index, points] of (plot.calcdata ?? []).entries()) {
    const trace = plot._fullData[index],
      field = trace.customdata?.[0]?.field,
      style = model.options!.series[field],
      xAxis = plot._fullLayout[`xaxis${(trace.xaxis ?? "x").slice(1)}`],
      yAxis = plot._fullLayout[`yaxis${(trace.yaxis ?? "y").slice(1)}`];
    if (!xAxis || !yAxis) continue;
    const project = (axis: any, value: number, vertical = false) => {
      const min = axis.r2l(axis.range[0]),
        max = axis.r2l(axis.range[1]);
      return (
        ((vertical ? max - value : value - min) / (max - min)) * axis._length
      );
    };
    const traceElement = [
      ...element.querySelectorAll<SVGGElement>(
        ".barlayer .trace,.scatterlayer .trace",
      ),
    ].find((group) => (group as any).__data__?.[0]?.trace?.uid === trace.uid);
    if (traceElement) {
      traceElement.style.filter = style?.shadow
        ? `drop-shadow(${style.shadowX}px ${style.shadowY}px ${style.shadowBlur}px ${style.shadowColor})`
        : "";
      if (trace.type === "bar")
        for (const path of traceElement.querySelectorAll<SVGPathElement>(
          ".point path",
        )) {
          path.style.strokeDasharray =
            style?.lineDashLength === undefined
              ? ""
              : String(style.lineDashLength);
          path.style.strokeDashoffset =
            style?.lineDashOffset === undefined
              ? ""
              : String(style.lineDashOffset);
        }
      if (trace.type === "scatter")
        for (const [index, path] of [
          ...traceElement.querySelectorAll<SVGPathElement>("path.point"),
        ].entries()) {
          const size = Array.isArray(trace.marker.size)
            ? trace.marker.size[index]
            : trace.marker.size;
          const point = (path as any).__data__ ?? points[index];
          path.setAttribute(
            "d",
            markerPath(0, 0, Number(size), style?.markerShape ?? "circle", {
              x: project(xAxis, point.x),
              y: project(yAxis, point.y, true),
            }),
          );
        }
    }
    if (!style?.labels || trace.visible !== true) continue;
    const bar = trace.type === "bar",
      xy = ["scatter", "bubble"].includes(model.chartType),
      horizontal = trace.orientation === "h";
    for (const [pointIndex, point] of points.entries()) {
      const datum = trace.customdata?.[pointIndex],
        raw = trace.text?.[pointIndex],
        text = seriesValueLabel(
          model,
          datum?.row ?? {},
          field,
          xy
            ? datum?.row?.[model.category!]
            : trace.meta?.workspaceHistogram
              ? point.s
              : datum?.row?.[field],
          model.chartType.startsWith("normalized") &&
            typeof datum?.row?.[field] === "number"
            ? datum.row[field].toLocaleString("en-US", {
                maximumFractionDigits: 2,
              })
            : raw == null
              ? ""
              : String(raw),
        );
      if (text == null || text === "" || point.isBlank) continue;
      let x = project(xAxis, point.x),
        y = project(yAxis, point.y, true),
        anchor = "middle",
        baseline = "text-after-edge";
      const padding = style.labelPadding ?? 8;
      if (bar) {
        const middle = (point.p0 + point.p1) / 2,
          inside =
            style.labelPlacement.startsWith("inside") ||
            trace.meta?.workspaceHistogram,
          start = project(horizontal ? xAxis : yAxis, point.s0, !horizontal),
          end = project(horizontal ? xAxis : yAxis, point.s1, !horizontal),
          positive = end < start,
          coordinate = inside
            ? style.labelPlacement === "inside-start"
              ? start + (positive ? -padding : padding)
              : style.labelPlacement === "inside-end"
                ? end + (positive ? padding : -padding)
                : (start + end) / 2
            : end + (positive ? -padding : padding);
        if (horizontal) {
          x = coordinate;
          y = project(yAxis, middle, true);
          baseline = "central";
          anchor = inside ? "middle" : positive ? "end" : "start";
        } else {
          x = project(xAxis, middle);
          y = coordinate;
          baseline = inside
            ? "central"
            : positive
              ? "text-after-edge"
              : "text-before-edge";
        }
      } else {
        y -= xy
          ? (Number(point.ms ?? trace.marker?.size) || 0) / 2 + padding
          : padding + 2;
      }
      if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
      const label = document.createElementNS(layer.namespaceURI, "text");
      label.textContent = String(text);
      label.setAttribute("x", String(x + xAxis._offset));
      label.setAttribute("y", String(y + yAxis._offset));
      label.setAttribute("text-anchor", anchor);
      label.setAttribute("dominant-baseline", baseline);
      label.setAttribute("fill", style.labelFont.color);
      label.setAttribute("font-family", style.labelFont.fontFamily);
      label.setAttribute("font-size", String(style.labelFont.fontSize));
      label.setAttribute(
        "font-weight",
        String(style.labelFont.fontWeight ?? "normal"),
      );
      label.setAttribute("font-style", style.labelFont.fontStyle ?? "normal");
      if (xy) {
        const measure = measureChartLabel(String(text), style.labelFont),
          box = new DOMRect(
            x - measure.width / 2,
            y - measure.height,
            measure.width,
            measure.height,
          );
        if (
          box.y < 0 ||
          box.y + box.height > yAxis._length ||
          placed.some(
            (other) =>
              box.x < other.right &&
              box.right > other.x &&
              box.y < other.bottom &&
              box.bottom > other.y,
          )
        )
          continue;
        placed.push(box);
      }
      layer.append(label);
    }
  }
  svg.append(layer);
}
