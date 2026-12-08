import { alignChartBars } from "./figure";
import type { ChartModel } from "./types";

const ease = (value: number) =>
  Math.sin((Math.max(0, Math.min(1, value)) * Math.PI) / 2);

/** Initial Cartesian motion: bars grow from zero, paths reveal, XY markers scale. */
export function animatePlot(element: HTMLElement, model: ChartModel) {
  const duration = model.options!.animation.duration,
    full = (element as any)._fullLayout,
    xy = ["scatter", "bubble"].includes(model.chartType),
    cleanup: (() => void)[] = [],
    update: ((progress: number) => void)[] = [],
    svg = element.querySelector("svg.main-svg");
  if (!model.options!.animation.enabled || duration <= 0 || !svg)
    return { finished: Promise.resolve(), cancel() {} };
  update.push((progress) => alignChartBars(element, progress));
  for (const [index, trace] of [
    ...element.querySelectorAll<SVGGElement>(".scatterlayer .trace"),
  ].entries()) {
    if (xy) {
      for (const marker of trace.querySelectorAll<SVGPathElement>(
        "path.point",
      )) {
        const transform = marker.getAttribute("transform") ?? "";
        update.push((progress) =>
          marker.setAttribute("transform", `${transform} scale(${progress})`),
        );
        cleanup.push(() => marker.setAttribute("transform", transform));
      }
    } else {
      const id = `workspace-chart-motion-${model.chartId}-${index}`,
        clip = document.createElementNS(svg.namespaceURI, "clipPath"),
        rect = document.createElementNS(svg.namespaceURI, "rect"),
        previous = trace.getAttribute("clip-path");
      clip.setAttribute("id", id);
      rect.setAttribute("height", String(full.yaxis._length));
      clip.append(rect);
      svg.querySelector("defs")!.append(clip);
      trace.setAttribute("clip-path", `url(#${id})`);
      update.push((progress) =>
        rect.setAttribute("width", String(full.xaxis._length * progress)),
      );
      cleanup.push(() => {
        clip.remove();
        if (previous) trace.setAttribute("clip-path", previous);
        else trace.removeAttribute("clip-path");
      });
    }
  }
  const labels = element.querySelector<SVGGElement>(
    ".workspace-chart-data-labels",
  );
  let frame = 0,
    finish!: () => void,
    stopped = false;
  const finished = new Promise<void>((resolve) => {
      finish = resolve;
    }),
    start = performance.now(),
    paint = (elapsed: number) => {
      for (const draw of update) draw(ease(elapsed));
      if (labels) labels.style.opacity = String(ease((elapsed - 1) / 0.2));
    },
    cancel = () => {
      if (stopped) return;
      stopped = true;
      cancelAnimationFrame(frame);
      for (const restore of cleanup) restore();
      alignChartBars(element);
      if (labels) labels.style.removeProperty("opacity");
      delete element.dataset.animationProgress;
      finish();
    },
    tick = (time: number) => {
      if (stopped) return;
      const elapsed = (time - start) / duration;
      element.dataset.animationProgress = String(Math.min(1, elapsed));
      paint(elapsed);
      if (elapsed < 1.2) frame = requestAnimationFrame(tick);
      else cancel();
    };
  paint(0);
  element.dataset.animationProgress = "0";
  frame = requestAnimationFrame(tick);
  return { finished, cancel };
}
