import { toPng } from "html-to-image";
import { isEqual, merge } from "lodash";
import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { lazyLoadPlotly } from "~/components/Charting/utils";
import { gridIcon } from "../table/grid-icons";
import { menu as openChartMenu } from "../table/ui";
import { plotAxisHitBounds } from "./axis-hit-bounds";
import { chartZoomHasMinimum } from "./chart-zoom";
import "./chart.css";
import { ChartAdvanced } from "./ChartAdvanced";
import { useChartControlTheme } from "./ChartControlFields";
import { ChartControls } from "./ChartControls";
import { ChartCrosshair, type ChartCrosshairInput } from "./ChartCrosshair";
import { ChartLegend, deriveChartLegendItems } from "./ChartLegend";
import { ChartNavigator } from "./ChartNavigator";
import { ChartTooltipContent } from "./ChartTooltip";
import { ChartZoomToolbar } from "./ChartZoomToolbar";
import {
  categoryText,
  ChartPerspectiveSession,
  transposeChartRows,
} from "./data";
import {
  alignChartBars,
  createChartFigure,
  preciseChartLayout,
} from "./figure";
import { chartAxisText } from "./layout";
import {
  applyLegacyChartOptions,
  chartHasCartesianAxes,
  inferColumns,
  modelFromRenderOptions,
  normalizeModel,
  transitionChartType,
} from "./model";
import { renderPlotGroupedAxis } from "./plot-grouped-axis";
import { renderPlotLabels } from "./plot-labels";
import { animatePlot } from "./plot-motion";
import { sceneCategoryLabel, serializeScene, type ChartScene } from "./scene";
import { SceneView } from "./SceneView";
import { createSpecializedScene } from "./specialized";
import {
  combineChartTooltips,
  renderChartTooltip,
  type ChartTooltip,
} from "./tooltip";
import type {
  ChartColumn,
  ChartInput,
  ChartModel,
  ChartOptions,
  ChartRef,
  ChartRenderOptions,
  ChartRow,
} from "./types";
import { useSceneGestures } from "./useSceneGestures";

type PlotElement = HTMLDivElement & {
  on?: (name: string, handler: (event: any) => void) => void;
  removeAllListeners?: (name?: string) => void;
  _fullLayout?: Record<string, any>;
};
function getPlotCrosshair(
  element: PlotElement,
  sourceModel: ChartModel,
  sourceRows: ChartRow[],
  columns: ChartColumn[],
  mouse?: { clientX: number; clientY: number },
  point?: any,
): ChartCrosshairInput | undefined {
  const { model, rows } = transposeChartRows(sourceRows, sourceModel),
    options = model.options!,
    bounds = element.getBoundingClientRect(),
    full = element._fullLayout,
    xAxis = point?.xaxis ?? full?.xaxis,
    yAxis = point?.yaxis ?? full?.yaxis;
  if (!xAxis || !yAxis) return;
  const item = (element as any).calcdata?.[point?.curveNumber]?.[
      point?.pointNumber
    ],
    bar = point?.fullData?.type === "bar",
    horizontal = point?.fullData?.orientation === "h",
    xValue = bar
      ? horizontal
        ? item?.s1
        : (item?.p0 + item?.p1) / 2
      : item?.x,
    yValue = bar
      ? horizontal
        ? (item?.p0 + item?.p1) / 2
        : item?.s1
      : item?.y,
    snap = options.crosshair?.snap !== false,
    x = snap
      ? xAxis._offset + xAxis.l2p(xValue ?? xAxis.d2l(point?.x))
      : (mouse?.clientX ?? bounds.left) - bounds.left,
    y = snap
      ? yAxis._offset + yAxis.l2p(yValue ?? yAxis.d2l(point?.y))
      : (mouse?.clientY ?? bounds.top) - bounds.top,
    plot = {
      x: xAxis._offset,
      y: yAxis._offset,
      width: xAxis._length,
      height: yAxis._length,
    };
  if (
    !Number.isFinite(x) ||
    !Number.isFinite(y) ||
    x < plot.x ||
    x > plot.x + plot.width ||
    y < plot.y ||
    y > plot.y + plot.height
  )
    return;
  const label = (direction: "x" | "y", axis: any, coordinate: number) => {
    const settings = options.axes[direction];
    if (settings.type === "category") {
      const index = Math.max(
          0,
          Math.min(
            rows.length - 1,
            Math.round(axis.p2l(coordinate - axis._offset)),
          ),
        ),
        row = snap
          ? (point?.customdata?.row ?? rows[point?.pointNumber])
          : rows[index];
      return row ? sceneCategoryLabel(row, model, columns) : "";
    }
    let value = snap ? point?.[direction] : axis.p2d(coordinate - axis._offset);
    if (settings.type === "time") value = new Date(value);
    const renderer = (settings as any).crosshairLabelRenderer,
      rendered = renderer?.({ value });
    return rendered == null
      ? chartAxisText(value, settings)
      : String(typeof rendered === "object" ? (rendered.text ?? "") : rendered);
  };
  return {
    plot,
    point: { x, y },
    settings: {
      x: options.axes.x.crosshair,
      y: options.axes.y.crosshair,
      snap,
      xPosition: xAxis.side ?? options.axes.x.position,
      yPosition: yAxis.side ?? options.axes.y.position,
      label: options.crosshair?.label ?? false,
      color: options.crosshair?.color ?? "#7a7a7b",
      background: options.background,
      foreground: String(
        options.themeParams.foregroundColor ?? options.axes.x.font.color,
      ),
      labelBackground: options.themeParams.crosshairLabelBackgroundColor as
        | string
        | undefined,
      labelColor: options.themeParams.crosshairLabelTextColor as
        | string
        | undefined,
      font: {
        fontFamily: String(
          options.themeParams.fontFamily ?? "Verdana, sans-serif",
        ),
        fontSize: Number(options.themeParams.fontSize ?? 12),
        fontWeight: (options.themeParams.fontWeight as string | number) ?? 400,
        color: options.axes.x.font.color,
      },
    },
    labels: [label("x", xAxis, x), label("y", yAxis, y)],
  };
}

function deferred() {
  let done!: () => void, fail!: (error: unknown) => void;
  const promise = new Promise<void>((resolve, reject) => {
    done = resolve;
    fail = reject;
  });
  const result = {
    promise,
    settled: false,
    resolve() {
      result.settled = true;
      done();
    },
    reject(error: unknown) {
      result.settled = true;
      fail(error);
    },
  };
  return result;
}

function selectedTheme(
  input: ChartInput,
  model: Partial<ChartModel> | undefined,
) {
  const name = model?.chartThemeName;
  if (name && input.themes?.[name]) return input.themes[name];
  if (!name) return input.theme;
  const dark = name.includes("dark");
  if (typeof input.theme === "string" || !input.theme)
    return dark ? "dark" : "light";
  return {
    ...input.theme,
    baseTheme: dark ? "dark" : "light",
    params: {
      ...input.theme.params,
      backgroundColor: dark ? "#151518" : "#ffffff",
      textColor: dark ? "#fff" : "#181d1f",
    },
  };
}
const emptyRows: ChartRow[] = [];
export const WorkspaceChart = forwardRef<ChartRef, ChartInput>(
  function WorkspaceChart(input, ref) {
    const root = useRef<HTMLDivElement>(null),
      presentation = useRef<HTMLDivElement>(null),
      plot = useRef<PlotElement>(null),
      pointerPosition = useRef<{ x: number; y: number }>(),
      sceneElement = useRef<HTMLDivElement>(null),
      sceneRef = useRef<ChartScene>(),
      plotGestureScene = useRef<ChartScene>(),
      legendScene = useRef<ChartScene>(),
      lastValidScene = useRef<ChartScene>(),
      lastPaintKind = useRef<"none" | "scene" | "plotly">("none"),
      lastPresentation = useRef<{
        model: ChartModel;
        data: ChartRow[];
        columns: ChartColumn[];
      }>(),
      plotly = useRef<Awaited<ReturnType<typeof lazyLoadPlotly>>>(),
      plotRenderQueue = useRef<Promise<void>>(Promise.resolve()),
      ready = useRef(deferred()),
      miniReadiness = useRef<Promise<void>>(Promise.resolve()),
      renderVersion = useRef(0),
      preparedVersion = useRef(0),
      tooltip = useRef<HTMLDivElement>(null),
      perspectiveSession = useRef(new ChartPerspectiveSession());
    const preparedContext = useRef<{ source: ChartRow[]; key: string }>();
    useChartControlTheme(root, input.uiTheme, input.uiThemeSource);
    const [override, setOverride] = useState<{
        data: ChartRow[];
        columns?: ChartColumn[];
      }>(),
      source = override?.data ?? input.data ?? emptyRows,
      columns = useMemo(
        () =>
          override?.columns?.length
            ? override.columns
            : input.columns?.length
              ? input.columns
              : inferColumns(source),
        [override?.columns, input.columns, source],
      ),
      [model, setModel] = useState(() =>
        normalizeModel(
          input.model,
          columns,
          source,
          selectedTheme(input, input.model),
        ),
      ),
      modelRef = useRef(model),
      inputRef = useRef(input),
      [data, setData] = useState<ChartRow[]>([]),
      dataRef = useRef(data),
      [preparing, setLoading] = useState(true),
      [error, setError] = useState(""),
      [hover, setHover] = useState<ChartTooltip & { x: number; y: number }>(),
      [crosshair, setCrosshair] = useState<ChartCrosshairInput>(),
      [settings, setSettings] = useState(input.settingsOpen ?? false),
      [advanced, setAdvanced] = useState(false),
      [size, setSize] = useState({ width: 600, height: 400 }),
      measuredSize = useRef(size),
      [navigatorBounds, setNavigatorBounds] = useState({
        left: 20,
        width: 560,
        bottom: 380,
      }),
      [legendContext, setLegendContext] = useState<{
        field: string;
        index?: number;
        x: number;
        y: number;
      }>();
    inputRef.current = input;
    const markReady = useCallback((completed: ChartModel) => {
      const gate = ready.current;
      queueMicrotask(() => {
        const settle = async () => {
          while (
            modelRef.current === completed &&
            ready.current === gate &&
            !gate.settled
          ) {
            const miniature =
                completed.options!.navigator.enabled &&
                completed.options!.navigator.miniChart &&
                chartHasCartesianAxes(completed.chartType),
              pending = miniature ? miniReadiness.current : undefined;
            await pending;
            await new Promise<void>((resolve) =>
              requestAnimationFrame(() => resolve()),
            );
            if (modelRef.current !== completed || ready.current !== gate)
              return;
            if (pending && pending !== miniReadiness.current) continue;
            const area = plot.current?.parentElement?.getBoundingClientRect(),
              currentScene = sceneRef.current,
              layout = currentScene ?? plot.current?._fullLayout;
            if (
              area?.width &&
              area?.height &&
              layout &&
              (Math.abs(layout.width - area.width) >= 1 ||
                Math.abs(layout.height - area.height) >= 1)
            )
              continue;
            if (
              currentScene &&
              sceneElement.current?.querySelector("canvas")?.dataset.ready !==
                "true"
            )
              continue;
            gate.resolve();
            root.current?.setAttribute("data-ready", "true");
            return;
          }
        };
        void settle().catch((error) => {
          if (modelRef.current !== completed || ready.current !== gate) return;
          setError(error instanceof Error ? error.message : String(error));
          gate.reject(error);
        });
      });
    }, []);
    useLayoutEffect(() => {
      const element = tooltip.current;
      if (!element) return;
      element.setAttribute("popover", "manual");
      if (!hover) {
        if (element.matches(":popover-open")) element.hidePopover();
        return;
      }
      const scheme = root.current
        ? getComputedStyle(root.current).colorScheme
        : "normal";
      element.style.colorScheme =
        scheme === "normal"
          ? modelRef.current.chartThemeName?.includes("light")
            ? "light"
            : "dark"
          : scheme;
      if (!element.matches(":popover-open")) element.showPopover();
      const bounds = element.getBoundingClientRect(),
        style = getComputedStyle(element),
        width =
          bounds.width -
          parseFloat(style.borderLeftWidth) -
          parseFloat(style.borderRightWidth),
        height =
          bounds.height -
          parseFloat(style.borderTopWidth) -
          parseFloat(style.borderBottomWidth);
      let overlay = { left: 0, top: 0, right: innerWidth, bottom: innerHeight };
      for (
        let parent = root.current;
        parent;
        parent = parent.parentElement as HTMLDivElement | null
      ) {
        const overflow = (parent as any)
          .computedStyleMap?.()
          .get("overflow-y")
          ?.toString();
        if (
          parent !== document.fullscreenElement &&
          overflow !== "auto" &&
          overflow !== "scroll"
        )
          continue;
        const box = parent.getBoundingClientRect();
        overlay = {
          left: Math.max(0, box.left),
          top: Math.max(0, box.top),
          right: Math.min(innerWidth, box.right),
          bottom: Math.min(innerHeight, box.bottom),
        };
        break;
      }
      const x = hover.x - width / 2,
        y = hover.y - height - 8,
        left = Math.max(overlay.left, Math.min(overlay.right - width - 1, x)),
        top = Math.max(overlay.top, Math.min(overlay.bottom - height, y));
      element.style.left = "0px";
      element.style.top = "0px";
      element.style.translate = `${left}px ${top}px`;
      element.dataset.side = "bottom";
      element.dataset.arrow = String(left === x && top === y);
    }, [hover]);
    modelRef.current = model;
    dataRef.current = data;
    const notify = useCallback(
      (next: ChartModel, explicit?: Partial<ChartModel>) => {
        const normalized = normalizeModel(
          transitionChartType(
            modelRef.current,
            next,
            selectedTheme(inputRef.current, next),
            explicit?.options,
          ),
          columns,
          source,
          selectedTheme(inputRef.current, next),
        );
        if (ready.current.settled) ready.current = deferred();
        modelRef.current = normalized;
        setModel(normalized);
        inputRef.current.onModelChange?.(normalized);
      },
      [columns, source],
    );
    const changeSettings = useCallback((open: boolean) => {
      setSettings(open);
      root.current?.dispatchEvent(
        new CustomEvent("workspace-chart-settings", {
          detail: { open },
          bubbles: true,
        }),
      );
    }, []);
    const dataKey = JSON.stringify([
      model.category,
      model.categories,
      model.series,
      model.aggFunc,
      model.unlinkChart,
      model.switchCategorySeries,
    ]);
    const loading =
      preparing ||
      preparedContext.current?.source !== source ||
      preparedContext.current?.key !== dataKey;
    useEffect(() => {
      const normalized = normalizeModel(
        {
          ...modelRef.current,
          ...input.model,
          chartId: input.model?.chartId ?? modelRef.current.chartId,
        },
        columns,
        source,
        selectedTheme(input, input.model ?? modelRef.current),
      );
      if (!isEqual(normalized, modelRef.current)) {
        if (ready.current.settled) ready.current = deferred();
        modelRef.current = normalized;
        setModel(normalized);
      }
    }, [input.model, input.theme]);
    useEffect(() => {
      if (input.settingsOpen !== undefined) setSettings(input.settingsOpen);
    }, [input.settingsOpen]);
    useEffect(() => {
      const version = ++preparedVersion.current;
      setLoading(true);
      setError("");
      const frozen = modelRef.current.unlinkChart && modelRef.current.snapshot,
        rows = frozen ? modelRef.current.snapshot! : source;
      root.current?.setAttribute("data-ready", "false");
      void perspectiveSession.current
        .run(
          rows,
          frozen || modelRef.current.prepared
            ? { ...modelRef.current, aggFunc: "none" }
            : modelRef.current,
        )
        .then((result) => {
          if (version !== preparedVersion.current) return;
          preparedContext.current = { source, key: dataKey };
          setData(result);
          setLoading(false);
        })
        .catch((error) => {
          if (version !== preparedVersion.current) return;
          setError(error instanceof Error ? error.message : String(error));
          setLoading(false);
          ready.current.reject(error);
        });
      return () => {
        preparedVersion.current++;
      };
    }, [source, dataKey]);
    const measure = useCallback(() => {
      const element = plot.current;
      if (!element) return;
      const rect = (element.parentElement ?? element).getBoundingClientRect();
      const next = {
        width: Math.max(1, rect.width),
        height: Math.max(1, rect.height),
      };
      if (
        Math.abs(measuredSize.current.width - next.width) < 0.5 &&
        Math.abs(measuredSize.current.height - next.height) < 0.5
      )
        return;
      measuredSize.current = next;
      setSize(next);
    }, []);
    useEffect(() => {
      const element = presentation.current;
      if (!element) return;
      const observer = new ResizeObserver(measure);
      if (plot.current?.parentElement)
        observer.observe(plot.current.parentElement);
      observer.observe(element);
      if (plot.current) observer.observe(plot.current);
      measure();
      return () => observer.disconnect();
    }, [measure, settings, model.options?.legend.position]);
    const exportChart = useCallback(
      async (format: "png" | "svg", name = "chart") => {
        await ready.current.promise;
        const element = presentation.current;
        if (!element || !plot.current || (!plotly.current && !sceneRef.current))
          throw new Error("Chart is not ready to export.");
        const hidden = element.dataset.empty === "true";
        if (hidden) delete element.dataset.empty;
        try {
          let uri: string;
          if (format === "png")
            uri = await toPng(element, {
              pixelRatio: devicePixelRatio || 1,
              filter: (node) =>
                !(node instanceof Element) ||
                !node.closest(
                  ".workspace-chart-toolbar,.workspace-chart-zoom,.workspace-chart-context,.workspace-chart-tooltip,.workspace-chart-nav-inputs,.workspace-chart-scene-highlight,.workspace-chart-crosshair,.workspace-chart-native-legend button,.workspace-chart-empty,.workspace-chart-loading,.workspace-chart-error",
                ),
            });
          else {
            uri = sceneRef.current
              ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(serializeScene(sceneRef.current))}`
              : await plotly.current!.toImage(plot.current, {
                  format: "svg",
                  width: size.width,
                  height: size.height,
                });
            const raw = decodeURIComponent(uri.slice(uri.indexOf(",") + 1)),
              document = new DOMParser().parseFromString(raw, "image/svg+xml"),
              svg = document.documentElement,
              bounds = element.getBoundingClientRect(),
              plotBounds = (
                sceneRef.current ? sceneElement.current! : plot.current
              ).getBoundingClientRect();
            svg.setAttribute("width", String(bounds.width));
            svg.setAttribute("height", String(bounds.height));
            svg.setAttribute("viewBox", `0 0 ${bounds.width} ${bounds.height}`);
            const group = document.createElementNS(
              "http://www.w3.org/2000/svg",
              "g",
            );
            group.setAttribute(
              "transform",
              `translate(${plotBounds.x - bounds.x},${plotBounds.y - bounds.y})`,
            );
            while (svg.firstChild) group.append(svg.firstChild);
            if (!sceneRef.current) {
              for (const labels of plot.current.querySelectorAll(
                ".workspace-chart-data-labels,.workspace-chart-grouped-axis,.workspace-chart-grouped-grid",
              ))
                if (labels.matches(".workspace-chart-grouped-grid"))
                  group.insertBefore(
                    document.importNode(labels, true),
                    group.querySelector(":scope > .cartesianlayer"),
                  );
                else group.append(document.importNode(labels, true));
            }
            svg.append(group);
            const legend = element.querySelector<HTMLElement>(
              ".workspace-chart-native-legend",
            );
            if (legend && legendScene.current) {
              const legendDocument = new DOMParser().parseFromString(
                  serializeScene(legendScene.current),
                  "image/svg+xml",
                ),
                legendGroup = document.createElementNS(
                  "http://www.w3.org/2000/svg",
                  "g",
                ),
                rect = legend.getBoundingClientRect();
              legendGroup.setAttribute(
                "transform",
                `translate(${rect.x - bounds.x},${rect.y - bounds.y})`,
              );
              for (const child of [
                ...legendDocument.documentElement.childNodes,
              ])
                legendGroup.append(document.importNode(child, true));
              svg.append(legendGroup);
            }
            uri = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(svg))}`;
          }
          const link = document.createElement("a");
          link.download = `${name}.${format}`;
          link.href = uri;
          link.click();
        } finally {
          if (hidden && element.querySelector(".workspace-chart-empty"))
            element.dataset.empty = "true";
        }
      },
      [size],
    );
    const handle = useMemo<ChartRef>(
      () => ({
        chartId: model.chartId!,
        get chartElement() {
          return root.current!;
        },
        get ready() {
          return ready.current.promise;
        },
        update(next) {
          const options = next.chartThemeOverrides
            ? merge({}, modelRef.current.options!, next.options ?? {})
            : next.options;
          if (next.chartThemeOverrides)
            applyLegacyChartOptions(
              options as ChartOptions,
              next.chartType ?? modelRef.current.chartType,
              next.chartThemeOverrides,
              next.series ?? modelRef.current.series ?? [],
            );
          notify(
            {
              ...modelRef.current,
              ...next,
              ...(options ? { options } : {}),
              ...(next.unlinkChart && !modelRef.current.unlinkChart
                ? { snapshot: JSON.parse(JSON.stringify(dataRef.current)) }
                : {}),
              ...(next.chartThemeOverrides
                ? { chartOptions: next.chartThemeOverrides }
                : {}),
            },
            next,
          );
        },
        setData(rows, newColumns, projection) {
          if (ready.current.settled) ready.current = deferred();
          setLoading(true);
          setOverride({ data: rows, columns: newColumns });
          const next = normalizeModel(
            { ...modelRef.current, ...projection },
            newColumns ?? columns,
            rows,
            selectedTheme(inputRef.current, modelRef.current),
          );
          modelRef.current = next;
          setModel(next);
        },
        getModel() {
          return modelRef.current;
        },
        getData() {
          return dataRef.current;
        },
        openSettings(open = true) {
          changeSettings(open);
        },
        export: exportChart,
        destroyChart() {
          plot.current && plotly.current?.purge(plot.current);
        },
      }),
      [model.chartId, notify, exportChart, columns],
    );
    useImperativeHandle(ref, () => handle, [handle]);
    useEffect(() => {
      input.onReady?.(handle);
    }, [handle.chartId]);
    const minimum =
        model.chartType === "bubble"
          ? 3
          : model.chartType === "scatter"
            ? 2
            : ["treemap", "sunburst"].includes(model.chartType)
              ? 0
              : 1,
      empty = !data.length || (model.series?.length ?? 0) < minimum;
    const candidateScene = useMemo(
      () => createSpecializedScene(data, model, columns, size),
      [data, model, columns, size],
    );
    if (!loading && !empty) {
      lastValidScene.current = candidateScene;
      lastPaintKind.current = candidateScene ? "scene" : "plotly";
      lastPresentation.current = { model, data, columns };
    }
    const scene =
      (loading || empty) && lastPaintKind.current !== "none"
        ? lastPaintKind.current === "scene"
          ? lastValidScene.current
          : undefined
        : candidateScene;
    sceneRef.current = scene;
    const figure = useMemo(
      () => createChartFigure(data, model, columns, size),
      [data, model, columns, size],
    );
    useEffect(() => {
      const element = plot.current;
      if (!element || loading) return;
      const version = ++renderVersion.current;
      let active = true,
        motion: ReturnType<typeof animatePlot> | undefined;
      if (empty) {
        ready.current.resolve();
        root.current?.setAttribute("data-ready", "true");
        return;
      }
      if (scene) {
        setNavigatorBounds((previous) =>
          previous.left === scene.plot.x &&
          previous.width === scene.plot.width &&
          previous.bottom === scene.plot.y + scene.plot.height
            ? previous
            : {
                left: scene.plot.x,
                width: scene.plot.width,
                bottom: scene.plot.y + scene.plot.height,
              },
        );
        return;
      }
      root.current?.setAttribute("data-ready", "false");
      void lazyLoadPlotly()
        .then(async (imported) => {
          const api =
            "default" in imported
              ? (imported as unknown as { default: typeof imported }).default
              : imported;
          plotly.current = api;
          const initial =
            element._fullLayout?.uirevision !== figure.layout.uirevision;
          const layout: Record<string, any> = preciseChartLayout(
            { ...figure.layout, showlegend: false },
            size,
          );
          if (
            element._fullLayout &&
            Object.keys(layout)
              .filter((key) => /^[xy]axis\d*$/.test(key))
              .some((key) => !element._fullLayout![key])
          )
            layout.transition = undefined;
          const rendered = plotRenderQueue.current.then(async () => {
            if (!active || version !== renderVersion.current) return false;
            // Data transitions emit relayout events without a user viewport edit.
            element.removeAllListeners?.("plotly_relayout");
            await api.react(element, figure.data as any, layout, figure.config);
            return true;
          });
          plotRenderQueue.current = rendered.then(
            () => {},
            () => {},
          );
          if (!(await rendered)) return;
          if (!active || version !== renderVersion.current) return;
          alignChartBars(element);
          renderPlotLabels(element, modelRef.current, dataRef.current);
          renderPlotGroupedAxis(element, modelRef.current);
          if (initial) {
            motion = animatePlot(element, modelRef.current);
            await motion.finished;
            if (!active || version !== renderVersion.current) return;
          }
          element.removeAllListeners?.("plotly_afterplot");
          element.on?.("plotly_afterplot", () => {
            alignChartBars(element);
            renderPlotLabels(element, modelRef.current, dataRef.current);
            renderPlotGroupedAxis(element, modelRef.current);
          });
          element.removeAllListeners?.("plotly_relayout");
          const synchronizePlotViewport = (event: Record<string, unknown>) => {
            if (
              !(
                "xaxis.range" in event ||
                "xaxis.range[0]" in event ||
                event["xaxis.autorange"] === true
              )
            )
              return;
            const current = modelRef.current,
              options = current.options!,
              axis = element._fullLayout?.xaxis,
              domain = element._fullLayout?.meta?.workspaceDomains?.xaxis as
                | [number, number]
                | undefined;
            if (!axis || !domain || !domain.every(Number.isFinite)) return;
            const full = domain[1] - domain[0];
            if (full <= 0) return;
            const rawRange =
                (event["xaxis.range"] as unknown[] | undefined) ??
                (event["xaxis.range[0]"] !== undefined
                  ? [event["xaxis.range[0]"], event["xaxis.range[1]"]]
                  : axis.range),
              input = rawRange.map((value: unknown) =>
                axis.type === "date"
                  ? +new Date(value as string)
                  : Number(value),
              ),
              span = Math.min(full, Math.abs(input[1] - input[0])),
              min = Math.max(
                domain[0],
                Math.min(domain[1] - span, Math.min(...input)),
              ),
              range: [number, number] = [min, min + span],
              previous = options.zoom.rangeX?.map(Number);
            if (
              previous &&
              range.every(
                (value, index) => Math.abs(value - previous[index]) < 1e-8,
              )
            )
              return;
            notify({
              ...current,
              options: {
                ...options,
                zoom: { ...options.zoom, rangeX: range },
                navigator: {
                  ...options.navigator,
                  min: (min - domain[0]) / full,
                  max: (min + span - domain[0]) / full,
                },
              },
            });
          };
          element.on?.("plotly_relayout", synchronizePlotViewport);
          element.removeAllListeners?.("plotly_click");
          element.on?.("plotly_click", (event) => {
            const datum = event.points?.[0]?.customdata;
            if (datum?.row)
              inputRef.current.onDatumClick?.(datum.row, datum.field);
          });
          element.removeAllListeners?.("plotly_hover");
          element.removeAllListeners?.("plotly_unhover");
          element.on?.("plotly_hover", (event) => {
            const point = event.points?.[0],
              datum = point?.customdata;
            const mouse = event.event as MouseEvent | undefined,
              bounds = element.getBoundingClientRect(),
              currentModel = {
                ...transposeChartRows(dataRef.current, modelRef.current).model,
                switchCategorySeries: false,
              },
              options = currentModel.options!;
            setCrosshair(
              getPlotCrosshair(
                element,
                modelRef.current,
                dataRef.current,
                columns,
                mouse,
                point,
              ),
            );
            if (!datum?.row || !options.tooltip) {
              setHover(undefined);
              return;
            }
            const style = options.series[datum.field] as any;
            if (style?.tooltip === false) {
              setHover(undefined);
              return;
            }
            const current = currentModel,
              multiple =
                current.options!.tooltipMode === "shared" &&
                !["scatter", "bubble", "histogram"].includes(current.chartType),
              fields = multiple
                ? (current.series ?? []).filter(
                    (field) =>
                      current.options!.series[field]?.visible !== false &&
                      current.options!.series[field]?.tooltip !== false &&
                      datum.row[field] != null,
                  )
                : [datum.field];
            setHover({
              ...combineChartTooltips(
                fields.map((field) =>
                  renderChartTooltip(
                    current,
                    columns,
                    datum.row,
                    field,
                    datum.index ?? point.pointNumber,
                    datum,
                  ),
                ),
              ),
              x: mouse?.clientX ?? bounds.left,
              y: mouse?.clientY ?? bounds.top,
            });
          });
          element.on?.("plotly_unhover", () => {
            setHover(undefined);
            setCrosshair(undefined);
          });
          const axis = element._fullLayout?.xaxis;
          if (axis)
            setNavigatorBounds((previous) =>
              previous.left === axis._offset &&
              previous.width === axis._length &&
              previous.bottom ===
                element._fullLayout!.yaxis._offset +
                  element._fullLayout!.yaxis._length
                ? previous
                : {
                    left: axis._offset,
                    width: axis._length,
                    bottom:
                      element._fullLayout!.yaxis._offset +
                      element._fullLayout!.yaxis._length,
                  },
            );
          setError("");
          markReady(model);
        })
        .catch((error) => {
          if (!active) return;
          setError(error instanceof Error ? error.message : String(error));
          ready.current.reject(error);
        });
      return () => {
        active = false;
        motion?.cancel();
      };
    }, [figure, scene, loading, empty]);
    useEffect(
      () => () => {
        renderVersion.current++;
        void perspectiveSession.current.dispose();
        if (plot.current && plotly.current) plotly.current.purge(plot.current);
      },
      [],
    );
    const zoom = useCallback(
      (factor: number, anchor = 0.5) => {
        const scene = sceneRef.current,
          current = modelRef.current;
        if (current.options!.direction === "horizontal") {
          const options = current.options!,
            domain = (scene?.domains?.y ??
              plot.current?._fullLayout?.meta?.workspaceDomains?.yaxis) as
              | [number, number]
              | undefined;
          if (!domain || !options.zoom.rangeY) return;
          const full = domain[1] - domain[0],
            range = options.zoom.rangeY.map(Number),
            old = range[1] - range[0],
            span = Math.min(full, old / factor),
            point = range[0] + old * anchor,
            min = Math.max(
              domain[0],
              Math.min(domain[1] - span, point - span * anchor),
            );
          if (
            span < old &&
            !chartZoomHasMinimum(plot.current, current, [min, min + span])
          )
            return;
          notify({
            ...current,
            options: {
              ...options,
              zoom: { ...options.zoom, rangeY: [min, min + span] },
            },
          });
          return;
        }
        if (scene && chartHasCartesianAxes(current.chartType)) {
          const domain = scene.domains?.x as [number, number] | undefined;
          if (!domain || !domain.every(Number.isFinite)) return;
          const options = current.options!,
            full = domain[1] - domain[0],
            range = options.zoom.rangeX?.map(Number) ?? [
              domain[0] +
                (options.navigator.enabled ? options.navigator.min : 0) * full,
              domain[0] +
                (options.navigator.enabled ? options.navigator.max : 1) * full,
            ],
            old = range[1] - range[0],
            span = Math.min(full, old / factor);
          const point = range[0] + old * anchor,
            min = Math.max(
              domain[0],
              Math.min(domain[1] - span, point - span * anchor),
            );
          notify({
            ...current,
            options: {
              ...options,
              zoom: { ...options.zoom, rangeX: [min, min + span] },
              navigator: {
                ...options.navigator,
                min: (min - domain[0]) / full,
                max: (min + span - domain[0]) / full,
              },
            },
          });
          return;
        }
        const element = plot.current,
          api = plotly.current,
          axis = element?._fullLayout?.xaxis;
        if (!element || !api || !axis) return;
        const domain = element._fullLayout.meta?.workspaceDomains?.xaxis as
          | [number, number]
          | undefined;
        if (!domain || !domain.every(Number.isFinite)) return;
        const options = current.options!,
          full = domain[1] - domain[0];
        if (full <= 0) return;
        const range =
            options.zoom.rangeX?.map(Number) ??
            axis.range.map((value: unknown) =>
              axis.type === "date" ? +new Date(value as string) : Number(value),
            ),
          old = Math.abs(range[1] - range[0]),
          span = Math.min(full, old / factor),
          point = Math.min(...range) + old * anchor,
          min = Math.max(
            domain[0],
            Math.min(domain[1] - span, point - span * anchor),
          );
        if (
          span < old &&
          !chartZoomHasMinimum(element, current, [min, min + span])
        )
          return;
        notify({
          ...current,
          options: {
            ...options,
            zoom: { ...options.zoom, rangeX: [min, min + span] },
            navigator: {
              ...options.navigator,
              min: (min - domain[0]) / full,
              max: (min + span - domain[0]) / full,
            },
          },
        });
      },
      [data, notify],
    );
    const reset = () => {
      if (plot.current && plotly.current)
        void plotly.current.relayout(plot.current, {
          "xaxis.autorange": true,
          "yaxis.autorange": true,
        });
      notify({
        ...modelRef.current,
        options: {
          ...modelRef.current.options!,
          navigator: { ...modelRef.current.options!.navigator, min: 0, max: 1 },
          zoom: {
            ...modelRef.current.options!.zoom,
            rangeX: undefined,
            rangeY: undefined,
          },
        },
      });
    };
    const pan = (direction: number) => {
      const scene = sceneRef.current,
        current = modelRef.current;
      if (scene && chartHasCartesianAxes(current.chartType)) {
        const domain = scene.domains?.x as [number, number] | undefined;
        if (!domain || !domain.every(Number.isFinite)) return;
        const options = current.options!,
          full = domain[1] - domain[0],
          range = options.zoom.rangeX?.map(Number) ?? [
            domain[0] +
              (options.navigator.enabled ? options.navigator.min : 0) * full,
            domain[0] +
              (options.navigator.enabled ? options.navigator.max : 1) * full,
          ],
          span = range[1] - range[0],
          min = Math.max(
            domain[0],
            Math.min(domain[1] - span, range[0] + span * 0.1 * direction),
          );
        notify({
          ...current,
          options: {
            ...options,
            zoom: { ...options.zoom, rangeX: [min, min + span] },
            navigator: {
              ...options.navigator,
              min: (min - domain[0]) / full,
              max: (min + span - domain[0]) / full,
            },
          },
        });
        return;
      }
      const axis = plot.current?._fullLayout?.xaxis;
      if (!axis || !plot.current || !plotly.current) return;
      const domain = plot.current._fullLayout.meta?.workspaceDomains?.xaxis as
        | [number, number]
        | undefined;
      if (!domain || !domain.every(Number.isFinite)) return;
      const options = current.options!,
        full = domain[1] - domain[0];
      if (full <= 0) return;
      const range =
          options.zoom.rangeX?.map(Number) ??
          axis.range.map((value: unknown) =>
            axis.type === "date" ? +new Date(value as string) : Number(value),
          ),
        span = Math.min(full, Math.abs(range[1] - range[0])),
        min = Math.max(
          domain[0],
          Math.min(
            domain[1] - span,
            Math.min(...range) + span * 0.1 * direction,
          ),
        );
      notify({
        ...current,
        options: {
          ...options,
          zoom: { ...options.zoom, rangeX: [min, min + span] },
          navigator: {
            ...options.navigator,
            min: (min - domain[0]) / full,
            max: (min + span - domain[0]) / full,
          },
        },
      });
    };
    useEffect(() => {
      const element = scene ? sceneElement.current : plot.current;
      if (!element) return;
      const wheel = (event: WheelEvent) => {
        if (
          !modelRef.current.options!.zoom.enabled ||
          modelRef.current.options!.zoom.scrolling === false ||
          !chartHasCartesianAxes(modelRef.current.chartType) ||
          empty ||
          loading
        )
          return;
        const bounds = element.getBoundingClientRect(),
          currentScene = sceneRef.current,
          left =
            currentScene?.plot.x ??
            plot.current?._fullLayout?.xaxis?._offset ??
            0,
          top =
            currentScene?.plot.y ??
            plot.current?._fullLayout?.yaxis?._offset ??
            0,
          height =
            currentScene?.plot.height ??
            plot.current?._fullLayout?.yaxis?._length ??
            bounds.height,
          width =
            currentScene?.plot.width ??
            plot.current?._fullLayout?.xaxis?._length ??
            bounds.width;
        if (
          event.clientX < bounds.left + left ||
          event.clientX > bounds.left + left + width ||
          event.clientY < bounds.top + top ||
          event.clientY > bounds.top + top + height
        )
          return;
        event.preventDefault();
        zoom(
          1 /
            (1 +
              Math.max(
                -0.9,
                event.deltaY * 0.01 * modelRef.current.options!.zoom.step,
              )),
          Math.max(
            0,
            Math.min(
              1,
              modelRef.current.profile === "stock"
                ? 1
                : modelRef.current.options!.direction === "horizontal"
                  ? 1 -
                    Math.round(
                      (pointerPosition.current &&
                      Math.abs(pointerPosition.current.y - event.clientY) <= 1
                        ? pointerPosition.current.y
                        : event.clientY) -
                        bounds.top -
                        top,
                    ) /
                      height
                  : Math.round(
                      (pointerPosition.current &&
                      Math.abs(pointerPosition.current.x - event.clientX) <= 1
                        ? pointerPosition.current.x
                        : event.clientX) -
                        bounds.left -
                        left,
                    ) / width,
            ),
          ),
        );
      };
      element.addEventListener("wheel", wheel, { passive: false });
      return () => element.removeEventListener("wheel", wheel);
    }, [zoom, loading, empty, !!scene]);
    const changeGesture = useCallback(
      (next: ChartModel) => {
        const axis =
            next.options!.direction === "horizontal" ? "rangeY" : "rangeX",
          range = next.options!.zoom[axis]?.map(Number),
          previous = modelRef.current.options!.zoom[axis]?.map(Number);
        if (
          range &&
          (!previous || range[1] - range[0] < previous[1] - previous[0]) &&
          !chartZoomHasMinimum(plot.current, next, range as [number, number])
        )
          return sceneRef.current ?? plotGestureScene.current;
        notify(next);
        const current = modelRef.current,
          generated = createSpecializedScene(
            dataRef.current,
            current,
            columns,
            size,
          );
        if (generated) {
          sceneRef.current = generated;
          return generated;
        } else {
          const figure = createChartFigure(
              dataRef.current,
              current,
              columns,
              size,
            ),
            layout: Record<string, any> = preciseChartLayout(
              figure.layout,
              size,
            ),
            margin = layout.margin;
          plotGestureScene.current = {
            width: size.width,
            height: size.height,
            plot: {
              x: margin.l,
              y: margin.t,
              width: size.width - margin.l - margin.r,
              height: size.height - margin.t - margin.b,
            },
            nodes: [],
            marks: [],
            domains: {
              x: layout.meta.workspaceDomains.xaxis,
              y: layout.meta.workspaceDomains.yaxis,
            },
          };
          return plotGestureScene.current;
        }
      },
      [notify, columns, size],
    );
    useSceneGestures(
      sceneElement,
      sceneRef,
      modelRef,
      changeGesture,
      () => setHover(undefined),
      !!scene && !empty,
    );
    const plotLayout = plot.current?._fullLayout;
    plotGestureScene.current =
      plotLayout?.xaxis && plotLayout?.yaxis
        ? {
            width: size.width,
            height: size.height,
            plot: {
              x: plotLayout.xaxis._offset,
              y: plotLayout.yaxis._offset,
              width: plotLayout.xaxis._length,
              height: plotLayout.yaxis._length,
            },
            axisBounds: plotAxisHitBounds(plot.current!, model),
            domains: {
              x: plotLayout.meta?.workspaceDomains?.xaxis,
              y: plotLayout.meta?.workspaceDomains?.yaxis,
            },
            nodes: [],
            marks: [],
          }
        : undefined;
    useSceneGestures(
      plot,
      plotGestureScene,
      modelRef,
      changeGesture,
      () => {
        setHover(undefined);
        setCrosshair(undefined);
      },
      !scene && !empty,
    );

    const painted =
        (loading || empty) && lastPresentation.current
          ? lastPresentation.current
          : { model, data, columns },
      options = painted.model.options!,
      legendItems = deriveChartLegendItems(
        painted.model,
        painted.data,
        painted.columns,
        input.presentation,
      );
    const toggleLegend = (field: string, index?: number, isolate = false) => {
      const next = normalizeModel(
        modelRef.current,
        columns,
        source,
        selectedTheme(inputRef.current, modelRef.current),
      );
      if (index !== undefined) {
        const key = `${field}:${index}`;
        next.options!.hiddenItems = isolate
          ? (() => {
              const otherItems = legendItems.filter(
                  (item) => item.field !== field || item.index !== index,
                ),
                hide = otherItems.some((item) => item.visible),
                hidden = new Set(next.options!.hiddenItems);
              for (const item of otherItems) {
                const key = `${item.field}:${item.index}`;
                if (hide) hidden.add(key);
                else hidden.delete(key);
              }
              return [...hidden];
            })()
          : next.options!.hiddenItems.includes(key)
            ? next.options!.hiddenItems.filter((value) => value !== key)
            : [...next.options!.hiddenItems, key];
      } else {
        const hideOthers = legendItems.some(
          (item) => item.field !== field && item.visible,
        );
        for (const item of legendItems) {
          const key = item.field;
          if (isolate && key !== field)
            next.options!.series[key] = {
              ...next.options!.series[key],
              visible: !hideOthers,
            };
          else if (key === field && !isolate)
            next.options!.series[key] = {
              ...next.options!.series[key],
              visible: !item.visible,
            };
        }
      }
      notify(next);
    };
    const legend = options.legend.enabled &&
      legendItems.length > 0 &&
      (legendItems.length > 1 ||
        Boolean(painted.model.seriesContext) ||
        options.legend.enabledExplicit ||
        input.presentation === "standalone" ||
        input.presentation === "artifact") && (
        <ChartLegend
          items={legendItems}
          options={options.legend}
          padding={options.padding}
          background={
            options.backgroundVisible && !options.backgroundImage?.enabled
              ? options.background
              : undefined
          }
          themeParams={options.themeParams}
          onToggle={(item, isolate) =>
            toggleLegend(item.field, item.index, isolate)
          }
          onContext={(item, point) => {
            if (item.toggleable) setLegendContext({ ...item, ...point });
          }}
          onScene={(scene) => {
            legendScene.current = scene;
            measure();
          }}
        />
      );
    return (
      <div
        ref={root}
        className={`workspace-chart ${input.className ?? ""}`}
        onPointerMoveCapture={(event) => {
          pointerPosition.current = { x: event.clientX, y: event.clientY };
        }}
        data-chart-type={model.chartType}
        data-engine="perspective"
        style={
          {
            background: options.backgroundVisible
              ? options.background
              : "transparent",
            color: options.axes.x.font.color,
            "--chart-chrome": String(
              options.themeParams.chromeBackgroundColor ??
                (options.background === "#ffffff" ? "#f8f8f8" : "#252528"),
            ),
            "--chart-panel": String(
              options.themeParams.chromeBackgroundColor ??
                (options.background === "#ffffff" ? "#f8f8f8" : "#202023"),
            ),
            "--chart-text": String(
              options.themeParams.chromeTextColor ?? options.axes.x.font.color,
            ),
            "--chart-border": String(
              options.themeParams.borderColor ??
                (options.background === "#ffffff" ? "#b7b7b7" : "#48484a"),
            ),
            "--chart-input": String(
              options.themeParams.inputBackgroundColor ??
                (options.background === "#ffffff" ? "#ffffff" : "#252528"),
            ),
            "--chart-input-border": String(
              options.themeParams.inputBorderColor ?? "#68686a",
            ),
          } as React.CSSProperties
        }
      >
        <div
          ref={presentation}
          data-empty={!loading && empty ? "true" : undefined}
          className={`workspace-chart-presentation legend-${options.legend.position}`}
        >
          {["top", "left"].includes(options.legend.position) && legend}
          <div className="workspace-chart-plot-area">
            <div
              ref={plot}
              className="workspace-chart-plot"
              onPointerMove={(event) => {
                if (
                  modelRef.current.options!.crosshair?.snap !== false ||
                  !plot.current
                )
                  return;
                setCrosshair(
                  getPlotCrosshair(
                    plot.current,
                    modelRef.current,
                    dataRef.current,
                    columns,
                    event,
                  ),
                );
              }}
              onPointerLeave={() => setCrosshair(undefined)}
              role="img"
              aria-label={`${model.chartType} chart`}
              style={{ display: scene ? "none" : undefined }}
            />
            {!scene && (
              <ChartCrosshair
                width={size.width}
                height={size.height}
                input={crosshair}
              />
            )}
            {scene && (
              <div ref={sceneElement} className="workspace-chart-scene-host">
                <SceneView
                  scene={scene}
                  onReady={() => {
                    if (loading || empty) return;
                    markReady(model);
                  }}
                  label={`${model.chartType} chart`}
                  onLeave={() => setHover(undefined)}
                  onClick={(mark) =>
                    inputRef.current.onDatumClick?.(mark.row, mark.field)
                  }
                  onHover={(mark, event) => {
                    const current = {
                        ...transposeChartRows(dataRef.current, model).model,
                        switchCategorySeries: false,
                      },
                      style = current.options!.series[mark.field];
                    if (!current.options!.tooltip || style?.tooltip === false) {
                      setHover(undefined);
                      return;
                    }
                    const category = current.category ?? "__category__",
                      candidates =
                        current.options!.tooltipMode === "shared"
                          ? [
                              ...new Map(
                                scene.marks
                                  .filter(
                                    (other) =>
                                      categoryText(other.row[category]) ===
                                        categoryText(mark.row[category]) &&
                                      current.options!.series[other.field]
                                        ?.visible !== false &&
                                      current.options!.series[other.field]
                                        ?.tooltip !== false,
                                  )
                                  .map((other) => [other.field, other]),
                              ).values(),
                            ]
                          : [mark];
                    setHover({
                      ...combineChartTooltips(
                        candidates.map((item) =>
                          renderChartTooltip(
                            current,
                            columns,
                            item.row,
                            item.field,
                            Number(
                              item.detail?.index ?? data.indexOf(item.row),
                            ),
                            item.detail,
                          ),
                        ),
                      ),
                      x: event.clientX,
                      y: event.clientY,
                    });
                  }}
                />
              </div>
            )}
            {loading && !data.length && (
              <div className="workspace-chart-loading" role="status">
                Loading...
              </div>
            )}
            {error && (
              <div className="workspace-chart-error" role="alert">
                {error}
              </div>
            )}
            {options.showToolbar &&
              !["integrated", "standalone"].includes(
                input.presentation ?? "",
              ) && (
                <div
                  className="workspace-chart-toolbar"
                  style={
                    {
                      top:
                        12 -
                        (options.legend.position === "top"
                          ? (presentation.current?.clientHeight ??
                              size.height) - size.height
                          : 0),
                      right:
                        13 -
                        (options.legend.position === "right"
                          ? (presentation.current?.clientWidth ?? size.width) -
                            size.width
                          : 0),
                      "--table-icon-size": "20px",
                    } as React.CSSProperties
                  }
                >
                  <button
                    aria-label="Chart menu"
                    title="Chart menu"
                    onClick={(event) => {
                      const box = event.currentTarget.getBoundingClientRect();
                      openChartMenu(
                        [
                          {
                            label: "Edit Chart",
                            nativeIcon: "chart",
                            action: () => changeSettings(!settings),
                          },
                          {
                            label: "Advanced Settings",
                            nativeIcon: "settings",
                            action: () => setAdvanced(true),
                          },
                          ...(!model.pivotChart
                            ? [
                                {
                                  label: model.unlinkChart
                                    ? "Link to Grid"
                                    : "Unlink from Grid",
                                  nativeIcon: model.unlinkChart
                                    ? "linked"
                                    : "unlinked",
                                  action: () =>
                                    notify({
                                      ...model,
                                      unlinkChart: !model.unlinkChart,
                                      snapshot: model.unlinkChart
                                        ? undefined
                                        : JSON.parse(JSON.stringify(data)),
                                    }),
                                },
                              ]
                            : []),
                          {
                            label: "Download Chart",
                            nativeIcon: "save",
                            action: () =>
                              exportChart(
                                "png",
                                options.title.enabled && options.title.text
                                  ? options.title.text
                                  : "chart",
                              ),
                          },
                        ],
                        box.left - 4,
                        box.bottom + 4,
                        { source: root.current ?? undefined },
                      );
                    }}
                  >
                    <span
                      dangerouslySetInnerHTML={{ __html: gridIcon("menu") }}
                    />
                  </button>
                </div>
              )}
            {options.zoom.enabled &&
              chartHasCartesianAxes(model.chartType) &&
              !empty && (
                <ChartZoomToolbar
                  model={model}
                  top={navigatorBounds.bottom - 39}
                  domainY={
                    (scene?.domains?.y ??
                      plot.current?._fullLayout?.meta?.workspaceDomains
                        ?.yaxis) as [number, number] | undefined
                  }
                  canZoomIn={(() => {
                    const horizontal = options.direction === "horizontal";
                    if (horizontal && !options.zoom.rangeY) return true;
                    const domain = ((horizontal
                      ? scene?.domains?.y
                      : scene?.domains?.x) ??
                      plot.current?._fullLayout?.meta?.workspaceDomains?.[
                        horizontal ? "yaxis" : "xaxis"
                      ]) as [number, number] | undefined;
                    if (!domain) return false;
                    const range = options.zoom[
                        horizontal ? "rangeY" : "rangeX"
                      ]?.map(Number) ?? [
                        domain[0] +
                          (domain[1] - domain[0]) * options.navigator.min,
                        domain[0] +
                          (domain[1] - domain[0]) * options.navigator.max,
                      ],
                      span = (range[1] - range[0]) * (1 - options.zoom.step);
                    return chartZoomHasMinimum(plot.current, model, [
                      range[1] - span,
                      range[1],
                    ]);
                  })()}
                  onZoom={(factor) =>
                    zoom(
                      factor,
                      options.direction === "horizontal" &&
                        model.profile !== "stock"
                        ? 0.5
                        : 1,
                    )
                  }
                  onPan={pan}
                  onReset={reset}
                />
              )}
            {options.navigator.enabled &&
              ![
                "pie",
                "donut",
                "radarLine",
                "radarArea",
                "radialBar",
                "radialColumn",
                "nightingale",
                "treemap",
                "sunburst",
                "funnel",
                "coneFunnel",
                "pyramid",
              ].includes(model.chartType) && (
                <ChartNavigator
                  onReadiness={(pending) => {
                    miniReadiness.current = pending;
                  }}
                  model={model}
                  rows={data}
                  columns={columns}
                  bounds={navigatorBounds}
                  change={(range) =>
                    notify({
                      ...model,
                      options: {
                        ...options,
                        navigator: { ...options.navigator, ...range },
                        zoom: { ...options.zoom, rangeX: undefined },
                      },
                    })
                  }
                />
              )}
          </div>
          {["bottom", "right"].includes(options.legend.position) && legend}
          {!loading && empty && (
            <div className="workspace-chart-empty">
              No data available to be charted.
            </div>
          )}
        </div>
        {settings && (
          <ChartControls
            model={model}
            rows={data}
            columns={columns}
            change={notify}
            close={() => changeSettings(false)}
            themeNames={
              input.themeNames?.length
                ? input.themeNames
                : input.themes && Object.keys(input.themes).length
                  ? Object.keys(input.themes)
                  : ["dark", "light"]
            }
            actions={
              ["integrated", "standalone"].includes(input.presentation ?? "")
                ? [
                    {
                      id: "advanced",
                      label: "Advanced Settings",
                      icon: "settings",
                      run: () => setAdvanced(true),
                    },
                    ...(!model.pivotChart
                      ? [
                          {
                            id: "link",
                            label: model.unlinkChart
                              ? "Link to Grid"
                              : "Unlink from Grid",
                            icon: model.unlinkChart ? "linked" : "unlinked",
                            run: () =>
                              notify({
                                ...model,
                                unlinkChart: !model.unlinkChart,
                                snapshot: model.unlinkChart
                                  ? undefined
                                  : JSON.parse(JSON.stringify(data)),
                              }),
                          },
                        ]
                      : []),
                    {
                      id: "download",
                      label: "Download Chart",
                      icon: "save",
                      run: () =>
                        exportChart(
                          "png",
                          options.title.enabled && options.title.text
                            ? options.title.text
                            : "chart",
                        ),
                    },
                  ]
                : undefined
            }
          />
        )}
        {legendContext && (
          <div
            className="workspace-chart-context"
            role="menu"
            style={{ left: legendContext.x, top: legendContext.y }}
            onBlur={() => setLegendContext(undefined)}
          >
            <button
              role="menuitem"
              onClick={() => {
                void exportChart(
                  "png",
                  options.title.enabled && options.title.text
                    ? options.title.text
                    : "chart",
                );
                setLegendContext(undefined);
              }}
            >
              Download
            </button>
            <button
              role="menuitem"
              onClick={() => {
                toggleLegend(legendContext.field, legendContext.index);
                setLegendContext(undefined);
              }}
            >
              Toggle Visibility
            </button>
            <button
              role="menuitem"
              onClick={() => {
                toggleLegend(legendContext.field, legendContext.index, true);
                setLegendContext(undefined);
              }}
            >
              Toggle Other Series
            </button>
          </div>
        )}
        {advanced && (
          <ChartAdvanced
            model={model}
            change={notify}
            close={() => setAdvanced(false)}
            anchor={root.current ?? undefined}
            theme={input.uiTheme}
          />
        )}
        {createPortal(
          <div
            ref={tooltip}
            className={`workspace-chart-tooltip${options.tooltipMode === "compact" ? " workspace-chart-tooltip-compact" : ""}`}
            role="tooltip"
            hidden={!hover}
            style={
              hover
                ? {
                    left: 0,
                    top: 0,
                    background: String(
                      options.themeParams.tooltipBackgroundColor ??
                        options.themeParams.chromeBackgroundColor ??
                        (options.background === "#ffffff"
                          ? "#fafafa"
                          : "#252528"),
                    ),
                    color: String(
                      options.themeParams.tooltipTextColor ??
                        options.themeParams.chromeTextColor ??
                        options.themeParams.textColor ??
                        (options.background === "#ffffff" ? "#181d1f" : "#fff"),
                    ),
                    fontFamily: String(
                      options.themeParams.chromeFontFamily ??
                        options.themeParams.fontFamily ??
                        "Verdana, sans-serif",
                    ),
                    fontSize: Number(
                      options.themeParams.chromeFontSize ??
                        options.themeParams.fontSize ??
                        12,
                    ),
                    fontWeight:
                      (options.themeParams.chromeFontWeight as
                        | string
                        | number) ??
                      (options.themeParams.fontWeight as string | number) ??
                      400,
                    borderColor: String(
                      options.themeParams.borderColor ?? "#48484a",
                    ),
                    boxShadow:
                      typeof options.themeParams.popupShadow === "string"
                        ? options.themeParams.popupShadow
                        : model.profile === "stock" ||
                            options.background === "#ffffff"
                          ? "0 0 16px rgba(0,0,0,0.15)"
                          : "0 0 16px rgba(0,0,0,0.33)",
                  }
                : undefined
            }
          >
            {hover && (
              <ChartTooltipContent
                tooltip={hover}
                compact={options.tooltipMode === "compact"}
              />
            )}
          </div>,
          document.body,
        )}
      </div>
    );
  },
);

export function ChartOptionsView({
  options,
  className,
  presentation = "standalone",
  onReady,
  settingsOpen,
}: {
  options: ChartRenderOptions;
  className?: string;
  presentation?: ChartInput["presentation"];
  onReady?: (ref: ChartRef) => void;
  settingsOpen?: boolean;
}) {
  const model = useMemo(() => modelFromRenderOptions(options), [options]);
  return (
    <WorkspaceChart
      data={options.data ?? emptyRows}
      model={model}
      theme={options.theme}
      className={className}
      presentation={presentation}
      onReady={onReady}
      settingsOpen={settingsOpen}
    />
  );
}
