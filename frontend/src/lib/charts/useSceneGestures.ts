import { type RefObject, useEffect, useRef } from "react";
import { chartHasCartesianAxes } from "./model";
import { ChartPanMotion } from "./pan-motion";
import type { ChartScene } from "./scene";
import { chartInteractionColors } from "./theme-colors";
import type { ChartModel } from "./types";

export function useSceneGestures(
  host: RefObject<HTMLDivElement>,
  scene: RefObject<ChartScene | undefined>,
  model: RefObject<ChartModel>,
  change: (next: ChartModel) => ChartScene | void,
  onStart: () => void,
  enabled: boolean,
) {
  const changeRef = useRef(change);
  const started = useRef(onStart);
  changeRef.current = change;
  started.current = onStart;
  useEffect(() => {
    const element = host.current;
    if (!element || !enabled) return;
    const controller = new AbortController();
    const signal = controller.signal;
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
      | undefined;
    let selection: HTMLDivElement | undefined;
    let suppressClick = false;
    const range = (axis: "x" | "y") => {
      const current = model.current!;
      const options = current.options!;
      const domain = scene.current?.domains?.[axis] as [number, number] | undefined;
      if (!domain || !domain.every(Number.isFinite)) return;
      const full = domain[1] - domain[0];
      const values =
        options.zoom[axis === "x" ? "rangeX" : "rangeY"]?.map(Number) ??
        (axis === "x"
          ? [
              domain[0] +
                (options.navigator.enabled ? options.navigator.min : 0) * full,
              domain[0] +
                (options.navigator.enabled ? options.navigator.max : 1) * full,
            ]
          : domain);
      return { domain, values, span: values[1] - values[0], full };
    };
    const pan = new ChartPanMotion((dx, dy) => {
      const current = model.current!;
      const options = current.options!;
      const s = scene.current;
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
        const pixels = axis === "x" ? s.plot.width : s.plot.height;
        const axisOptions = options.axes[axis];
        const sign = axis === "y" && axisOptions.type !== "category" ? -1 : 1;
        const min = Math.max(
          r.domain[0],
          Math.min(
            r.domain[1] - r.span,
            r.values[0] +
              (delta / pixels) * r.span * sign * (axisOptions.reverse ? -1 : 1),
          ),
        );
        if (min !== r.values[0]) {
          zoom[axis === "x" ? "rangeX" : "rangeY"] = [min, min + r.span];
          changed = true;
        }
      }
      if (changed) {
        const x = range("x");
        const values = zoom.rangeX?.map(Number);
        const navigator =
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
      const s = scene.current;
      const current = model.current!;
      const options = current.options!;
      if (
        event.button !== 0 ||
        !s ||
        !options.zoom.enabled ||
        !chartHasCartesianAxes(current.chartType)
      )
        return;
      const box = element.getBoundingClientRect();
      const x = event.clientX - box.left;
      const y = event.clientY - box.top;
      const p = s.plot;
      const axis = (["x", "y"] as const).find((axis) => {
        const b = s.axisBounds?.[axis];
        return b && x >= b.x && x <= b.x + b.width && y >= b.y && y <= b.y + b.height;
      });
      if (axis) {
        event.preventDefault();
        if (axis !== (options.direction === "horizontal" ? "y" : "x")) return;
        event.preventDefault();
        pan.cancel();
        const b = s.axisBounds![axis]!;
        const r = range(axis);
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
        highlight.getContext("2d")?.clearRect(0, 0, highlight.width, highlight.height);
      if (drag.selecting) {
        selection = document.createElement("div");
        selection.className = "workspace-chart-zoom-selection";
        const accent = String(
          options.themeParams.accentColor ?? chartInteractionColors.accent,
        );
        selection.style.cssText = `position:absolute;pointer-events:none;left:${x}px;top:${p.y}px;width:0;height:${p.height}px;background:color-mix(in srgb, ${accent} 25%, transparent);border:1px solid ${accent};z-index:3`;
        element.append(selection);
      } else pan.start(event.clientX, event.clientY);
    };
    const move = (event: PointerEvent) => {
      if (!drag) return;
      if (Math.hypot(event.clientX - drag.x, event.clientY - drag.y) > 3)
        drag.moved = true;
      if (drag.axis) {
        const s = drag.geometry ?? scene.current!;
        const axis = drag.axis;
        const p = s.plot;
        const current = model.current!;
        const options = current.options!;
        const r = range(axis);
        if (!r) return;
        drag.origin ??= {
          x: Math.round(event.clientX - drag.box!.x),
          y: Math.round(event.clientY - drag.box!.y),
        };
        const origin = axis === "x" ? drag.origin.x : drag.origin.y;
        const target = Math.round(
          axis === "x" ? event.clientX - drag.box!.x : event.clientY - drag.box!.y,
        );
        const pixels = axis === "x" ? p.width : p.height;
        const old = drag.values!;
        const oldSpan = old[1] - old[0];
        const span = Math.min(
          r.full,
          Math.max(0, oldSpan + ((target - origin) / pixels) * oldSpan),
        );
        const point = Math.max(
          0,
          Math.min(
            1,
            axis === "x"
              ? (drag.origin.x - p.x) / p.width
              : 1 - (drag.origin.y - p.y) / p.height,
          ),
        );
        const min = Math.max(
          r.domain[0],
          Math.min(
            r.domain[1] - span,
            model.current!.profile === "stock"
              ? old[1] - span
              : old[0] + point * (oldSpan - span),
          ),
        );
        const zoom = {
          ...options.zoom,
          [axis === "x" ? "rangeX" : "rangeY"]: [min, min + span],
        };
        const navigator =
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
      const p = scene.current!.plot;
      const box = element.getBoundingClientRect();
      const a = Math.max(p.x, Math.min(p.x + p.width, drag.x - box.left));
      const b = Math.max(p.x, Math.min(p.x + p.width, event.clientX - box.left));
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
      const s = scene.current!;
      const p = s.plot;
      const box = element.getBoundingClientRect();
      const a = Math.max(0, Math.min(1, (start.x - box.left - p.x) / p.width));
      const b = Math.max(0, Math.min(1, (event.clientX - box.left - p.x) / p.width));
      const r = range("x");
      if (!r || a === b) return;
      const current = model.current!;
      const options = current.options!;
      const min = r.values[0] + Math.min(a, b) * r.span;
      const max = r.values[0] + Math.max(a, b) * r.span;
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
        const b = element.getBoundingClientRect();
        const x = event.clientX - b.left;
        const y = event.clientY - b.top;
        const axis = (["x", "y"] as const).find((axis) => {
          const r = s.axisBounds?.[axis];
          return r && x >= r.x && x <= r.x + r.width && y >= r.y && y <= r.y + r.height;
        });
        element.style.cursor =
          axis &&
          axis === (model.current!.options!.direction === "horizontal" ? "y" : "x")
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
        const current = model.current!;
        const options = current.options!;
        const s = scene.current;
        if (!s || !options.zoom.enabled) return;
        const b = element.getBoundingClientRect();
        const x = event.clientX - b.left;
        const y = event.clientY - b.top;
        const axis = (["x", "y"] as const).find((axis) => {
          const r = s.axisBounds?.[axis];
          return r && x >= r.x && x <= r.x + r.width && y >= r.y && y <= r.y + r.height;
        });
        const p = s.plot;
        if (!axis && (x < p.x || x > p.x + p.width || y < p.y || y > p.y + p.height))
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
