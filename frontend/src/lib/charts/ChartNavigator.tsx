import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { lazyLoadPlotly } from "~/components/Charting/utils";
import { miniatureFigure, miniatureScene } from "./miniature";
import { SceneView } from "./SceneView";
import type { ChartColumn, ChartModel, ChartRow } from "./types";

type Props = {
  model: ChartModel;
  rows: ChartRow[];
  columns: ChartColumn[];
  bounds: { left: number; width: number };
  change: (range: { min: number; max: number }) => void;
  onReadiness?: (pending: Promise<void>) => void;
};

export function ChartNavigator({
  model,
  rows,
  columns,
  bounds,
  change,
  onReadiness,
}: Props) {
  const options = model.options!,
    navigator = options.navigator;
  const mini = useRef<HTMLDivElement>(null),
    drag = useRef<{
      kind: "min" | "max" | "range";
      x: number;
      min: number;
      max: number;
    }>();
  const [active, setActive] = useState(false);
  const notifyReadiness = useRef(onReadiness),
    paintedScene = useRef<ReturnType<typeof miniatureScene>>(),
    readiness = useRef<{
      resolve: () => void;
      reject: (reason: unknown) => void;
      scene: ReturnType<typeof miniatureScene>;
    }>();
  notifyReadiness.current = onReadiness;
  const width = Math.max(1, bounds.width),
    height = navigator.height;
  const labelHeight = model.groupedCategory ? 0 : 17;
  const miniatureKey = JSON.stringify([
    model.chartType,
    model.category,
    model.categories,
    model.series,
    model.groupedCategory,
    model.paired,
    model.switchCategorySeries,
    model.seriesChartTypes,
    options.themeParams,
    options.palette,
    options.strokes,
    options.background,
    options.direction,
    Object.fromEntries(
      Object.entries(options.series).map(
        ([field, { visible, labels, markers, ...style }]) => [field, style],
      ),
    ),
  ]);
  const scene = useMemo(
    () =>
      navigator.miniChart
        ? miniatureScene(model, rows, columns, width, height)
        : undefined,
    [miniatureKey, rows, columns, width, height, navigator.miniChart],
  );
  const left = Math.round(width * navigator.min) + 0.5,
    right = Math.round(width * navigator.max) - 0.5;
  const border = String(
    options.themeParams.borderColor ??
      (options.background === "#ffffff" ? "#b7b7b7" : "#48484a"),
  );
  const foreground = options.axes.x.font.color;
  useLayoutEffect(() => {
    if (!notifyReadiness.current) return;
    let resolve!: () => void, reject!: (reason: unknown) => void;
    const pending = new Promise<void>((success, failure) => {
      resolve = success;
      reject = failure;
    });
    readiness.current = { resolve, reject, scene };
    notifyReadiness.current(pending);
    if (!navigator.miniChart || (scene && paintedScene.current === scene))
      resolve();
    return () => {
      resolve();
      readiness.current = undefined;
    };
  }, [miniatureKey, rows, columns, width, height, navigator.miniChart, scene]);
  useEffect(() => {
    const element = mini.current;
    if (!element || !navigator.miniChart || scene) return;
    let disposed = false;
    let purge: (() => void) | undefined;
    const pending = readiness.current;
    const figure = miniatureFigure(model, rows, columns, width, height);
    void lazyLoadPlotly()
      .then(async (imported) => {
        if (disposed) return;
        const api =
          "default" in imported
            ? (imported as unknown as { default: typeof imported }).default
            : imported;
        purge = () => api.purge(element);
        await api.react(
          element,
          figure.data as any,
          {
            ...figure.layout,
            showlegend: false,
            hovermode: false,
            dragmode: false,
          },
          { ...figure.config, staticPlot: true },
        );
        pending?.resolve();
      })
      .catch((error) => {
        if (pending) pending.reject(error);
        else throw error;
      });
    return () => {
      disposed = true;
      if (!element.isConnected) purge?.();
    };
  }, [
    rows,
    miniatureKey,
    columns,
    width,
    height,
    navigator.miniChart,
    scene,
    labelHeight,
  ]);
  const clamp = (min: number, max: number) =>
    change({
      min: Math.max(0, Math.min(max - 0.001, min)),
      max: Math.min(1, Math.max(min + 0.001, max)),
    });
  const pointerDown = (
    event: React.PointerEvent,
    kind: "min" | "max" | "range",
  ) => {
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = {
      kind,
      x: event.clientX,
      min: navigator.min,
      max: navigator.max,
    };
    setActive(true);
  };
  const pointerMove = (event: React.PointerEvent) => {
    const start = drag.current;
    if (!start) return;
    const delta = (event.clientX - start.x) / width;
    if (start.kind === "min") clamp(start.min + delta, start.max);
    else if (start.kind === "max") clamp(start.min, start.max + delta);
    else {
      const span = start.max - start.min,
        min = Math.max(0, Math.min(1 - span, start.min + delta));
      change({ min, max: min + span });
    }
  };
  const keyboard = (
    event: React.KeyboardEvent,
    kind: "min" | "max" | "range",
  ) => {
    const delta =
      event.key === "ArrowLeft" || event.key === "ArrowDown" ? -0.01 : 0.01;
    if (
      ![
        "ArrowLeft",
        "ArrowRight",
        "ArrowDown",
        "ArrowUp",
        "Home",
        "End",
      ].includes(event.key)
    )
      return;
    event.preventDefault();
    if (kind === "min")
      clamp(
        event.key === "Home"
          ? 0
          : event.key === "End"
            ? navigator.max - 0.001
            : navigator.min + delta,
        navigator.max,
      );
    else if (kind === "max")
      clamp(
        navigator.min,
        event.key === "Home"
          ? navigator.min + 0.001
          : event.key === "End"
            ? 1
            : navigator.max + delta,
      );
    else {
      const span = navigator.max - navigator.min,
        min =
          event.key === "Home"
            ? 0
            : event.key === "End"
              ? 1 - span
              : Math.max(0, Math.min(1 - span, navigator.min + delta));
      change({ min, max: min + span });
    }
  };
  const slider = (
    kind: "min" | "max" | "range",
    label: string,
    value: number,
    x: number,
    span: number,
  ) => (
    <input
      key={kind}
      aria-label={label}
      aria-orientation="horizontal"
      type="range"
      min={0}
      max={1}
      step={0.01}
      value={value}
      onChange={() => {}}
      onKeyDown={(event) => keyboard(event, kind)}
      onPointerDown={(event) => pointerDown(event, kind)}
      onPointerMove={pointerMove}
      onPointerUp={() => {
        drag.current = undefined;
        setActive(false);
      }}
      onPointerCancel={() => {
        drag.current = undefined;
        setActive(false);
      }}
      style={{
        left: x,
        width: Math.max(1, span),
        height: kind === "range" ? height : 24,
        top: kind === "range" ? 0 : height / 2 - 12,
        cursor: kind === "range" ? (active ? "grabbing" : "grab") : "ew-resize",
      }}
    />
  );
  return (
    <div
      className="workspace-chart-navigator"
      style={{
        left: bounds.left,
        width,
        height: height + (navigator.miniChart ? labelHeight : 0),
        bottom: options.padding.bottom,
      }}
      role="group"
      aria-label="Navigator"
    >
      {navigator.miniChart && (
        <div
          className="workspace-chart-mini"
          style={{ height: height + labelHeight }}
          aria-hidden="true"
        >
          {scene ? (
            <SceneView
              scene={scene}
              label="Mini-Chart"
              onHover={() => {}}
              onLeave={() => {}}
              onClick={() => {}}
              onReady={() => {
                paintedScene.current = scene;
                if (readiness.current?.scene === scene)
                  readiness.current.resolve();
              }}
            />
          ) : (
            <div
              ref={mini}
              className="workspace-chart-mini-plot"
              style={{ width, height: height + labelHeight }}
            />
          )}
        </div>
      )}
      <svg
        width={width + 12}
        height={height + 8}
        viewBox={`-6 -4 ${width + 12} ${height + 8}`}
        className="workspace-chart-navigator-paint"
        aria-hidden="true"
      >
        <path
          d={`M.5 .5H${left}V${height - 0.5}H.5Z M${right} .5H${width - 0.5}V${height - 0.5}H${right}Z`}
          fill={foreground}
          fillOpacity={0.1}
          stroke={border}
        />
        <rect
          x={left}
          y={0.5}
          width={Math.max(0, right - left)}
          height={Math.max(0, height - 1)}
          rx={4}
          fill="transparent"
          stroke={border}
        />
        {[left, right].map((x, index) => (
          <g
            key={index}
            transform={`translate(${x},${Math.round(height / 2)})`}
          >
            <rect
              x={-5.5}
              y={-11.5}
              width={11}
              height={23}
              rx={4}
              fill={options.background}
              stroke={border}
            />
            <path
              d={[-3, 0, 3]
                .flatMap((y) =>
                  [-1.5, 1.5].map(
                    (x) => `M${x + 1},${y}a1,1 0 1,0 -2,0a1,1 0 1,0 2,0Z`,
                  ),
                )
                .join("")}
              fill={border}
            />
          </g>
        ))}
      </svg>
      <div className="workspace-chart-navigator-proxies">
        {slider("range", "Range", navigator.min, left, right - left)}
        {slider("min", "Minimum", navigator.min, left - 6, 12)}
        {slider("max", "Maximum", navigator.max, right - 6, 12)}
      </div>
    </div>
  );
}
