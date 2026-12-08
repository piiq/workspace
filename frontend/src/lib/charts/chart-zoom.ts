import type { ChartModel } from "./types";
const unrestricted = new Set([
  "rangeBar",
  "rangeArea",
  "boxPlot",
  "waterfall",
  "heatmap",
]);
export function chartZoomHasMinimum(
  element: HTMLDivElement | null,
  model: ChartModel,
  range: [number, number],
) {
  if (unrestricted.has(model.chartType)) return true;
  const chart = element as any,
    horizontal = model.options!.direction === "horizontal",
    axis = chart?._fullLayout?.[horizontal ? "yaxis" : "xaxis"],
    minimum = model.options!.zoom.minVisibleItems;
  if (!axis || !minimum) return true;
  let count = 0;
  for (const trace of chart._fullData ?? []) {
    if (trace.visible === false || trace.visible === "legendonly") continue;
    for (const [index, raw] of (
      trace[horizontal ? "y" : "x"] ?? []
    ).entries()) {
      if (trace[horizontal ? "x" : "y"]?.[index] == null) continue;
      const x = axis.type === "date" ? +new Date(raw) : Number(raw),
        width =
          trace.type === "bar"
            ? Number(
                Array.isArray(trace.width)
                  ? trace.width[index]
                  : (trace.width ?? 0),
              )
            : 0;
      if (
        x - width / 2 >= range[0] - 1e-10 &&
        x + width / 2 <= range[1] + 1e-10
      ) {
        count++;
        if (count >= minimum) return true;
      }
    }
  }
  return count >= minimum;
}
