/** Use Workspace's crisp bar edges without Plotly's minimum two-pixel span. */
export function alignChartBars(element: HTMLElement, progress = 1) {
  const layout = (element as any)._fullLayout;
  if (!layout) return;
  for (const group of element.querySelectorAll<SVGGElement>(".barlayer .trace")) {
    const items = (group as any).__data__ as any[] | undefined;
    const trace = items?.[0]?.trace;
    if (!trace || trace.marker?.cornerradius) continue;
    const horizontal = trace.orientation === "h";
    const xaxis = layout[`xaxis${(trace.xaxis ?? "x").slice(1)}`];
    const yaxis = layout[`yaxis${(trace.yaxis ?? "y").slice(1)}`];
    const inset = (Number(trace.marker?.line?.width) || 0) / 2;
    for (const point of group.querySelectorAll<SVGGElement>(".point")) {
      const item = (point as any).__data__;
      const path = point.querySelector("path");
      if (!item || !path || item.isBlank) continue;
      const project = (axis: any, value: number) => {
        const low = axis.r2l(axis.range[0]);
        const high = axis.r2l(axis.range[1]);
        return (
          ((axis._id[0] === "y" ? high - value : value - low) / (high - low)) *
          axis._length
        );
      };
      const grow = (axis: any, value: number) => {
        const zero = project(axis, 0);
        return zero + (project(axis, value) - zero) * progress;
      };
      const categoryAxis = horizontal ? yaxis : xaxis;
      const groups = layout.meta?.continuousBarGroups;
      const categoryDomain = layout.meta?.categoryDomain;
      const interval = layout.meta?.categoryInterval;
      const fullSpan = categoryDomain?.[1] - categoryDomain?.[0];
      const visibleSpan =
        categoryAxis.r2l(categoryAxis.range[1]) -
        categoryAxis.r2l(categoryAxis.range[0]);
      const band =
        groups && interval && fullSpan
          ? (categoryAxis._length * fullSpan) /
            Math.abs(visibleSpan) /
            (fullSpan / interval + 1)
          : undefined;
      const groupWidth = band === undefined ? undefined : Math.floor(band / groups);
      const groupIndex = groups
        ? Math.round(
            (Number(trace.offset) - layout.meta.barOffset) / layout.meta.barStep,
          )
        : 0;
      const categoryStart =
        groupWidth === undefined
          ? undefined
          : project(categoryAxis, item.p) -
            groupWidth / 2 +
            Math.round((band! - groupWidth * groups) / 2) +
            groupIndex * groupWidth;
      const ax = horizontal
        ? grow(xaxis, item.s0)
        : (categoryStart ?? project(xaxis, item.p0));
      const bx = horizontal
        ? grow(xaxis, item.s1)
        : categoryStart === undefined
          ? project(xaxis, item.p1)
          : categoryStart + groupWidth!;
      const ay = horizontal
        ? (categoryStart ?? project(yaxis, item.p0))
        : grow(yaxis, item.s0);
      const by = horizontal
        ? categoryStart === undefined
          ? project(yaxis, item.p1)
          : categoryStart + groupWidth!
        : grow(yaxis, item.s1);
      const x0 = Math.round(Math.min(ax, bx)) + inset;
      const y0 = Math.round(Math.min(ay, by)) + inset;
      const width =
        ax === bx
          ? 0
          : Math.max(
              1,
              Math.round(Math.max(ax, bx)) - Math.round(Math.min(ax, bx)) - inset * 2,
            );
      const height =
        ay === by
          ? 0
          : Math.max(
              1,
              Math.round(Math.max(ay, by)) - Math.round(Math.min(ay, by)) - inset * 2,
            );
      path.setAttribute("d", `M${x0},${y0}h${width}v${height}h${-width}Z`);
    }
  }
}
/** Preserve fractional chart bounds when Plotly rounds its paper and margins. */
export function preciseChartLayout(
  source: Record<string, any>,
  size: { width: number; height: number },
) {
  const original = source.margin;
  if (!original || !source.xaxis || !source.yaxis) return source;
  const left = Number(original.l ?? 0);
  const top = Number(original.t ?? 0);
  const width = Math.max(1, size.width - left - Number(original.r ?? 0));
  const height = Math.max(1, size.height - top - Number(original.b ?? 0));
  if ([left, top, width, height, size.width, size.height].every(Number.isInteger))
    return source;
  const l = Math.floor(left);
  const t = Math.floor(top);
  const w = Math.ceil(left - l + width);
  const h = Math.ceil(top - t + height);
  const xDomain = [(left - l) / w, (left - l + width) / w];
  const yDomain = [1 - (top - t + height) / h, 1 - (top - t) / h];
  const layout = {
    ...source,
    margin: {
      ...original,
      l,
      t,
      r: Math.round(size.width) - l - w,
      b: Math.round(size.height) - t - h,
    },
  };
  for (const [key, axis] of Object.entries(source)) {
    if (!/^[xy]axis\d*$/.test(key) || !axis || typeof axis !== "object") continue;
    const direction = key[0];
    const settings = axis as Record<string, any>;
    layout[key] = {
      ...settings,
      domain: direction === "x" ? xDomain : yDomain,
    };
    if (settings.anchor === "free" && [0, 1].includes(settings.position)) {
      const domain = direction === "x" ? yDomain : xDomain;
      layout[key].position = domain[settings.position];
    }
  }
  return layout;
}
