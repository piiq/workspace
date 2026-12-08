import { cloneDeep } from "lodash";
import { useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { gridIcon } from "../table/grid-icons";
import {
  applyTableTheme,
  defaultTheme,
  inheritTableTheme,
  type TableTheme,
} from "../table/theme";
import "./chart-advanced.css";
import {
  ControlCheck,
  ControlColor,
  ControlNumber,
  ControlToggle,
} from "./ChartControlFields";
import type { ChartModel } from "./types";

type Props = {
  model: ChartModel;
  change: (next: ChartModel) => void;
  close: () => void;
  anchor?: HTMLElement | null;
  theme?: TableTheme;
};
type Rectangle = { x: number; y: number; width: number; height: number };
const sides = [
  "top-left",
  "top",
  "top-right",
  "right",
  "bottom-right",
  "bottom",
  "bottom-left",
  "left",
];
const nonCartesian = new Set([
  "pie",
  "donut",
  "treemap",
  "sunburst",
  "radarLine",
  "radarArea",
  "nightingale",
  "radialColumn",
  "radialBar",
  "funnel",
  "coneFunnel",
  "pyramid",
]);

export function ChartAdvanced({ model, change, close, anchor, theme }: Props) {
  const [portal] = useState(() => {
      const element = document.createElement("div"),
        source =
          anchor ??
          (document.activeElement instanceof HTMLElement
            ? document.activeElement
            : null);
      if (theme) applyTableTheme(element, theme);
      else if (source?.closest(".workspace-table-theme"))
        inheritTableTheme(element, source);
      else
        applyTableTheme(
          element,
          defaultTheme(
            document.documentElement.classList.contains("dark") ||
              document.documentElement.dataset.theme === "dark"
              ? "dark"
              : "light",
          ),
        );
      return { element };
    }),
    popup = useRef<HTMLDivElement>(null),
    content = useRef<HTMLDivElement>(null),
    previousFocus = useRef<HTMLElement | null>(null),
    active = useRef<ChartModel>(model),
    drag = useRef<{
      side: string;
      x: number;
      y: number;
      rect: Rectangle;
      started?: boolean;
    }>(),
    [rectangle, setRectangle] = useState<Rectangle>(() => ({
      x: Math.max(0, (document.body.clientWidth - 300) / 2),
      y: Math.max(0, (document.body.clientHeight - 400) / 2),
      width: 300,
      height: 400,
    }));
  active.current = model;
  const options = model.options!,
    cartesian = !nonCartesian.has(model.chartType),
    crosshair = options.crosshair ?? {
      label: false,
      snap: true,
      color: "#7a7a7b",
    };
  const update = (callback: (next: ChartModel) => void) => {
    const next = {
      ...active.current,
      options: cloneDeep(active.current.options),
    };
    callback(next);
    active.current = next;
    change(next);
  };
  useLayoutEffect(() => {
    document.body.append(portal.element);
    const source =
      anchor ??
      (document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null);
    previousFocus.current = source?.matches("button")
      ? source
      : (source?.querySelector<HTMLElement>('[aria-label="Chart menu"]') ??
        source);
    content.current?.querySelector<HTMLInputElement>("input")?.focus();
    return () => {
      portal.element.remove();
      if (previousFocus.current?.isConnected)
        previousFocus.current.focus({ preventScroll: true });
    };
  }, []);
  const keyboard = (event: React.KeyboardEvent) => {
    if (event.key === "Escape") {
      if (event.defaultPrevented) return;
      event.preventDefault();
      event.stopPropagation();
      close();
    }
    if (event.key !== "Tab" || event.defaultPrevented) return;
    const elements = [
      ...content.current!.querySelectorAll<HTMLElement>(
        "input,button,[tabindex='0']",
      ),
    ].filter(
      (element) =>
        element.checkVisibility() && !element.hasAttribute("disabled"),
    );
    if (!elements.length) return;
    event.preventDefault();
    const index = elements.indexOf(document.activeElement as HTMLElement),
      next =
        elements[
          (index + (event.shiftKey ? -1 : 1) + elements.length) %
            elements.length
        ];
    next.focus();
  };
  const start = (event: React.PointerEvent, side: string) => {
    if (
      event.button !== 0 ||
      (side === "move" && (event.target as Element).closest("button"))
    )
      return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = {
      side,
      x: event.clientX,
      y: event.clientY,
      rect: rectangle,
    };
  };
  const move = (event: React.PointerEvent) => {
    const current = drag.current;
    if (!current) return;
    const dx = event.clientX - current.x,
      dy = event.clientY - current.y,
      parent = document.body,
      rect = { ...current.rect };
    if (!current.started && Math.abs(dx) <= 4 && Math.abs(dy) <= 4) return;
    current.started = true;
    if (current.side === "move") {
      rect.x = Math.max(
        0,
        Math.min(parent.clientWidth - rect.width, rect.x + dx),
      );
      rect.y = Math.max(
        0,
        Math.min(parent.clientHeight - rect.height, rect.y + dy),
      );
    } else {
      if (current.side.includes("right"))
        rect.width = Math.max(
          250,
          Math.min(parent.clientWidth - rect.x, rect.width + dx),
        );
      if (current.side.includes("bottom"))
        rect.height = Math.max(
          250,
          Math.min(parent.clientHeight - rect.y, rect.height + dy),
        );
      if (current.side.includes("left")) {
        const x = Math.max(0, Math.min(rect.x + rect.width - 250, rect.x + dx));
        rect.width += rect.x - x;
        rect.x = x;
      }
      if (current.side.includes("top")) {
        const y = Math.max(
          0,
          Math.min(rect.y + rect.height - 250, rect.y + dy),
        );
        rect.height += rect.y - y;
        rect.y = y;
      }
    }
    setRectangle(rect);
  };
  const group = (
    title: string,
    value: boolean,
    changed: (next: ChartModel, value: boolean) => void,
    children: React.ReactNode,
  ) => (
    <section className="chart-advanced-section" data-advanced-group={title}>
      <div className="chart-advanced-heading">
        <ControlToggle
          label={title}
          value={value}
          onChange={(value) => update((next) => changed(next, value))}
        />
      </div>
      {value && <div className="chart-advanced-items">{children}</div>}
    </section>
  );
  return createPortal(
    <div
      ref={popup}
      role="dialog"
      aria-label="Advanced Settings"
      tabIndex={-1}
      className="workspace-chart-advanced"
      style={{
        left: rectangle.x,
        top: rectangle.y,
        width: rectangle.width,
        height: rectangle.height,
      }}
      onKeyDown={keyboard}
      onPointerMove={move}
      onPointerUp={() => {
        drag.current = undefined;
      }}
    >
      <header onPointerDown={(event) => start(event, "move")}>
        <span>Advanced Settings</span>
        <button
          aria-label="Close"
          type="button"
          onClick={close}
          dangerouslySetInnerHTML={{ __html: gridIcon("cross") }}
        />
      </header>
      <div ref={content} className="chart-advanced-content">
        {cartesian &&
          group(
            "Navigator",
            options.navigator.enabled,
            (next, value) => {
              next.options!.navigator.enabled = value;
            },
            <>
              <ControlNumber
                label="Height"
                numberLabel="Height"
                value={options.navigator.height}
                min={10}
                max={60}
                onChange={(height) =>
                  update((next) => {
                    next.options!.navigator.height = height;
                  })
                }
              />
              <ControlCheck
                label="Mini-Chart"
                value={options.navigator.miniChart}
                onChange={(miniChart) =>
                  update((next) => {
                    next.options!.navigator.miniChart = miniChart;
                  })
                }
              />
            </>,
          )}
        {cartesian &&
          group(
            "Zoom",
            options.zoom.enabled,
            (next, value) => {
              next.options!.zoom.enabled = value;
            },
            <>
              <ControlCheck
                label="Selecting"
                value={options.zoom.selecting ?? false}
                onChange={(value) =>
                  update((next) => {
                    next.options!.zoom.selecting = value;
                  })
                }
              />
              <ControlCheck
                label="Scrolling"
                value={options.zoom.scrolling ?? true}
                onChange={(value) =>
                  update((next) => {
                    next.options!.zoom.scrolling = value;
                  })
                }
              />
              <ControlNumber
                label="Scrolling Step"
                numberLabel="Scrolling Step"
                value={options.zoom.step}
                min={0.01}
                max={1}
                step={0.01}
                disabled={options.zoom.scrolling === false}
                onChange={(value) =>
                  update((next) => {
                    next.options!.zoom.step = value;
                  })
                }
              />
            </>,
          )}
        {group(
          "Animation",
          options.animation.enabled,
          (next, value) => {
            next.options!.animation.enabled = value;
          },
          <label className="chart-control-field chart-control-number">
            <span>Duration (ms)</span>
            <span className="chart-control-slider-row">
              <input
                aria-label="Duration (ms)"
                type="number"
                min={0}
                step="any"
                value={
                  options.animation.durationCustom
                    ? options.animation.duration
                    : ""
                }
                onChange={(event) => {
                  const value = event.target.value;
                  update((next) => {
                    next.options!.animation.duration = Math.max(
                      0,
                      Number(value),
                    );
                    next.options!.animation.durationCustom = value !== "";
                  });
                }}
              />
            </span>
          </label>,
        )}
        {cartesian &&
          group(
            "Crosshair",
            options.axes.x.crosshair || options.axes.y.crosshair,
            (next, value) => {
              next.options!.axes.x.crosshair = value;
              next.options!.axes.y.crosshair = value;
            },
            <>
              <ControlCheck
                label="Label"
                value={crosshair.label}
                onChange={(label) =>
                  update((next) => {
                    next.options!.crosshair = { ...crosshair, label };
                  })
                }
              />
              <ControlCheck
                label="Snap to Node"
                value={crosshair.snap}
                onChange={(snap) =>
                  update((next) => {
                    next.options!.crosshair = { ...crosshair, snap };
                  })
                }
              />
              <ControlColor
                label="Color"
                value={crosshair.color}
                onChange={(color) =>
                  update((next) => {
                    next.options!.crosshair = { ...crosshair, color };
                  })
                }
              />
            </>,
          )}
      </div>
      {sides.map((side) => (
        <div
          key={side}
          aria-hidden="true"
          className={`chart-advanced-resize resize-${side}`}
          data-resizer={side}
          onPointerDown={(event) => start(event, side)}
        />
      ))}
    </div>,
    portal.element,
  );
}
