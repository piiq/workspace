import { useEffect, useRef, type RefObject } from "react";
import { chartHasCartesianAxes } from "./model";
import { ChartPanMotion } from "./pan-motion";
import type { ChartScene } from "./scene";
import type { ChartModel } from "./types";

export function useSceneGestures(
  host: RefObject<HTMLDivElement>,
  scene: RefObject<ChartScene | undefined>,
  model: RefObject<ChartModel>,
  change: (next: ChartModel) => ChartScene | void,
  onStart: () => void,
  enabled: boolean,
) {
  const changeRef = useRef(change),
    started = useRef(onStart);
  changeRef.current = change;
  started.current = onStart;
  useEffect(() => {
    const element = host.current;
    if (!element || !enabled) return;
    const controller = new AbortController(),
      signal = controller.signal;
    let drag:
        | {
            x: number;
            y: number;
            selecting: boolean;
            moved: boolean;
            axis?: "x" | "y";
            box?: { x: number; y: number };
            origin?: { x: number; y: number };
            values?: number[];
            geometry?: ChartScene;
          }
        | undefined,
      selection: HTMLDivElement | undefined,
      suppressClick = false;
    const range = (axis: "x" | "y") => {
      const current = model.current!,
        options = current.options!,
        domain = scene.current?.domains?.[axis] as [number, number] | undefined;
      if (!domain || !domain.every(Number.isFinite)) return;
      const full = domain[1] - domain[0],
        values =
          options.zoom[axis === "x" ? "rangeX" : "rangeY"]?.map(Number) ??
          (axis === "x"
            ? [
                domain[0] +
                  (options.navigator.enabled ? options.navigator.min : 0) *
                    full,
                domain[0] +
                  (options.navigator.enabled ? options.navigator.max : 1) *
                    full,
              ]
            : domain);
      return { domain, values, span: values[1] - values[0], full };
    };
    const pan = new ChartPanMotion((dx, dy) => {
      const current = model.current!,
        options = current.options!,
        s = scene.current;
      if (!s) return;
      const zoom = { ...options.zoom };
      let changed = false;
      for (const [axis, delta] of [
        ["x", dx],
        ["y", dy],
      ] as const) {
        if (axis === "y" && !options.zoom.rangeY) continue;
        const r = range(axis);
        if (!r) continue;
        const pixels = axis === "x" ? s.plot.width : s.plot.height,
          axisOptions = options.axes[axis],
          sign = axis === "y" && axisOptions.type !== "category" ? -1 : 1,
          min = Math.max(
            r.domain[0],
            Math.min(
              r.domain[1] - r.span,
              r.values[0] +
                (delta / pixels) *
                  r.span *
                  sign *
                  (axisOptions.reverse ? -1 : 1),
            ),
          );
        if (min !== r.values[0]) {
          zoom[axis === "x" ? "rangeX" : "rangeY"] = [min, min + r.span];
          changed = true;
        }
      }
      if (changed) {
        const x = range("x"),
          values = zoom.rangeX?.map(Number),
          navigator =
            x && values && x.full > 0
              ? {
                  ...options.navigator,
                  min: (values[0] - x.domain[0]) / x.full,
                  max: (values[1] - x.domain[0]) / x.full,
                }
              : options.navigator;
        changeRef.current({
          ...current,
          options: { ...options, zoom, navigator },
        });
      }
    });
    const down = (event: PointerEvent) => {
      const s = scene.current,
        current = model.current!,
        options = current.options!;
      if (
        event.button !== 0 ||
        !s ||
        !options.zoom.enabled ||
        !chartHasCartesianAxes(current.chartType)
      )
        return;
      const box = element.getBoundingClientRect(),
        x = event.clientX - box.left,
        y = event.clientY - box.top,
        p = s.plot;
      const axis = (["x", "y"] as const).find((axis) => {
        const b = s.axisBounds?.[axis];
        return (
          b && x >= b.x && x <= b.x + b.width && y >= b.y && y <= b.y + b.height
        );
      });
      if (axis) {
        event.preventDefault();
        if (axis !== (options.direction === "horizontal" ? "y" : "x")) return;
        event.preventDefault();
        pan.cancel();
        const b = s.axisBounds![axis]!,
          r = range(axis);
        if (!r) return;
        drag = {
          x: event.clientX,
          y: event.clientY,
          selecting: false,
          moved: false,
          axis,
          box: { x: b.x + box.x, y: b.y + box.y },
          values: [...r.values],
        };
        started.current();
        return;
      }
      if (x < p.x || x > p.x + p.width || y < p.y || y > p.y + p.height) return;
      event.preventDefault();
      pan.cancel();
      suppressClick = false;
      drag = {
        x: event.clientX,
        y: event.clientY,
        selecting: !!options.zoom.selecting && !event.altKey,
        moved: false,
      };
      started.current();
      element.dataset.sceneDragging = "true";
      const highlight = element.querySelector<HTMLCanvasElement>(
        ".workspace-chart-scene-highlight",
      );
      if (highlight)
        highlight
          .getContext("2d")
          ?.clearRect(0, 0, highlight.width, highlight.height);
      if (drag.selecting) {
        selection = document.createElement("div");
        selection.className = "workspace-chart-zoom-selection";
        const accent = String(options.themeParams.accentColor ?? "#337dba");
        selection.style.cssText = `position:absolute;pointer-events:none;left:${x}px;top:${p.y}px;width:0;height:${p.height}px;background:color-mix(in srgb, ${accent} 25%, transparent);border:1px solid ${accent};z-index:3`;
        element.append(selection);
      } else pan.start(event.clientX, event.clientY);
    };
    const move = (event: PointerEvent) => {
      if (!drag) return;
      if (Math.hypot(event.clientX - drag.x, event.clientY - drag.y) > 3)
        drag.moved = true;
      if (drag.axis) {
        const s = drag.geometry ?? scene.current!,
          axis = drag.axis,
          p = s.plot,
          current = model.current!,
          options = current.options!,
          r = range(axis);
        if (!r) return;
        drag.origin ??= {
          x: Math.round(event.clientX - drag.box!.x),
          y: Math.round(event.clientY - drag.box!.y),
        };
        const origin = axis === "x" ? drag.origin.x : drag.origin.y,
          target = Math.round(
            axis === "x"
              ? event.clientX - drag.box!.x
              : event.clientY - drag.box!.y,
          ),
          pixels = axis === "x" ? p.width : p.height,
          old = drag.values!,
          oldSpan = old[1] - old[0],
          span = Math.min(
            r.full,
            Math.max(0, oldSpan + ((target - origin) / pixels) * oldSpan),
          ),
          point = Math.max(
            0,
            Math.min(
              1,
              axis === "x"
                ? (drag.origin.x - p.x) / p.width
                : 1 - (drag.origin.y - p.y) / p.height,
            ),
          ),
          min = Math.max(
            r.domain[0],
            Math.min(
              r.domain[1] - span,
              model.current!.profile === "stock"
                ? old[1] - span
                : old[0] + point * (oldSpan - span),
            ),
          ),
          zoom = {
            ...options.zoom,
            [axis === "x" ? "rangeX" : "rangeY"]: [min, min + span],
          },
          navigator =
            axis === "x"
              ? {
                  ...options.navigator,
                  min: (min - r.domain[0]) / r.full,
                  max: (min + span - r.domain[0]) / r.full,
                }
              : options.navigator;
        const geometry = changeRef.current({
          ...current,
          options: { ...options, zoom, navigator },
        });
        if (geometry) drag.geometry = geometry;
        return;
      }
      if (!drag.selecting) {
        pan.update(event.clientX, event.clientY);
        return;
      }
      const p = scene.current!.plot,
        box = element.getBoundingClientRect(),
        a = Math.max(p.x, Math.min(p.x + p.width, drag.x - box.left)),
        b = Math.max(p.x, Math.min(p.x + p.width, event.clientX - box.left));
      selection!.style.left = `${Math.min(a, b)}px`;
      selection!.style.width = `${Math.abs(b - a)}px`;
    };
    const finish = (event: PointerEvent) => {
      if (!drag) return;
      const start = drag;
      drag = undefined;
      suppressClick = start.moved;
      delete element.dataset.sceneDragging;
      if (start.axis) return;
      if (!start.selecting) {
        pan.stop();
        return;
      }
      selection?.remove();
      selection = undefined;
      if (!start.moved) return;
      const s = scene.current!,
        p = s.plot,
        box = element.getBoundingClientRect(),
        a = Math.max(0, Math.min(1, (start.x - box.left - p.x) / p.width)),
        b = Math.max(
          0,
          Math.min(1, (event.clientX - box.left - p.x) / p.width),
        ),
        r = range("x");
      if (!r || a === b) return;
      const current = model.current!,
        options = current.options!,
        min = r.values[0] + Math.min(a, b) * r.span,
        max = r.values[0] + Math.max(a, b) * r.span;
      changeRef.current({
        ...current,
        options: {
          ...options,
          zoom: { ...options.zoom, rangeX: [min, max] },
          navigator: {
            ...options.navigator,
            min: (min - r.domain[0]) / r.full,
            max: (max - r.domain[0]) / r.full,
          },
        },
      });
    };
    element.addEventListener(
      "pointermove",
      (event) => {
        if (drag) return;
        const s = scene.current;
        if (!s) return;
        const b = element.getBoundingClientRect(),
          x = event.clientX - b.left,
          y = event.clientY - b.top,
          axis = (["x", "y"] as const).find((axis) => {
            const r = s.axisBounds?.[axis];
            return (
              r &&
              x >= r.x &&
              x <= r.x + r.width &&
              y >= r.y &&
              y <= r.y + r.height
            );
          });
        element.style.cursor =
          axis &&
          axis ===
            (model.current!.options!.direction === "horizontal" ? "y" : "x")
            ? axis === "x"
              ? "ew-resize"
              : "ns-resize"
            : "";
      },
      { signal },
    );
    element.addEventListener(
      "dblclick",
      (event) => {
        const current = model.current!,
          options = current.options!,
          s = scene.current;
        if (!s || !options.zoom.enabled) return;
        const b = element.getBoundingClientRect(),
          x = event.clientX - b.left,
          y = event.clientY - b.top,
          axis = (["x", "y"] as const).find((axis) => {
            const r = s.axisBounds?.[axis];
            return (
              r &&
              x >= r.x &&
              x <= r.x + r.width &&
              y >= r.y &&
              y <= r.y + r.height
            );
          }),
          p = s.plot;
        if (
          !axis &&
          (x < p.x || x > p.x + p.width || y < p.y || y > p.y + p.height)
        )
          return;
        event.preventDefault();
        event.stopImmediatePropagation();
        pan.cancel();
        const zoom = { ...options.zoom };
        if (axis) zoom[axis === "x" ? "rangeX" : "rangeY"] = undefined;
        else {
          zoom.rangeX = undefined;
          zoom.rangeY = undefined;
        }
        changeRef.current({
          ...current,
          options: {
            ...options,
            zoom,
            navigator:
              !axis || axis === "x"
                ? { ...options.navigator, min: 0, max: 1 }
                : options.navigator,
          },
        });
      },
      { signal, capture: true },
    );
    element.addEventListener("pointerdown", down, { signal });
    window.addEventListener("pointermove", move, { signal });
    window.addEventListener("pointerup", finish, { signal });
    element.addEventListener(
      "click",
      (event) => {
        if (suppressClick) {
          event.preventDefault();
          event.stopPropagation();
          suppressClick = false;
        }
      },
      { signal, capture: true },
    );
    return () => {
      controller.abort();
      pan.cancel();
      selection?.remove();
      delete element.dataset.sceneDragging;
    };
  }, [host, scene, model, enabled]);
}
