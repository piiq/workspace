import { createRoot } from "react-dom/client";
import { toast } from "sonner";
import { WorkspaceChart } from "./WorkspaceChart";
import { createChartDialog } from "./chart-dialog";
import { normalizeModel } from "./model";
import { stockThemeNames, stockThemes } from "./stock-themes";
import type {
  ChartDataSource,
  ChartInput,
  ChartRef,
  TableChartOptions,
} from "./types";

export function createChart(
  container: HTMLElement,
  input: ChartInput,
): ChartRef {
  const element = document.createElement("div");
  element.className = "workspace-chart-container";
  element.style.cssText = "width:100%;height:100%;min-height:0;display:flex";
  container.append(element);
  const root = createRoot(element);
  let active: ChartRef | undefined,
    disposed = false,
    settings = input.settingsOpen ?? false,
    current = {
      ...input,
      model: normalizeModel(
        input.model,
        input.columns,
        input.data,
        input.theme,
      ),
    },
    resolve!: () => void,
    reject!: (error: unknown) => void;
  const mounted = new Promise<void>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  const draw = () =>
    root.render(
      <WorkspaceChart
        {...current}
        settingsOpen={settings}
        ref={(ref) => {
          if (ref) active = ref;
        }}
        onReady={(ref) => {
          active = ref;
          void ref.ready.then(resolve, reject);
          input.onReady?.(controller);
        }}
        onModelChange={(model) => {
          current = { ...current, model };
          input.onModelChange?.(model);
        }}
      />,
    );
  const controller: ChartRef = {
    chartId: current.model!.chartId!,
    chartElement: element,
    get ready() {
      return active?.ready ?? mounted;
    },
    update(next) {
      if (disposed) throw new Error("Chart has been closed.");
      const model = { ...controller.getModel(), ...next };
      if (next.unlinkChart && !controller.getModel().unlinkChart)
        model.snapshot = JSON.parse(
          JSON.stringify(active?.getData() ?? current.data),
        );
      current = { ...current, model };
      active?.update(next);
      if (!active) draw();
    },
    setData(data, columns, projection) {
      current = {
        ...current,
        data,
        columns: columns ?? current.columns,
        model: { ...controller.getModel(), ...projection },
      };
      if (active) active.setData(data, columns, projection);
      else draw();
    },
    getModel() {
      return active?.getModel() ?? current.model!;
    },
    getData() {
      return active?.getData() ?? current.data;
    },
    openSettings(open = true) {
      settings = open;
      active ? active.openSettings(open) : draw();
    },
    async export(format, name) {
      await controller.ready;
      if (!active) throw new Error("Chart renderer is unavailable.");
      await active.export(format, name);
    },
    destroyChart() {
      if (disposed) return;
      disposed = true;
      root.unmount();
      element.remove();
    },
  };
  draw();
  return controller;
}

export function createTableChart(
  api: ChartDataSource,
  options: TableChartOptions = {},
): ChartRef {
  const {
    chartContainer: _container,
    onModelChange: _onModelChange,
    ...initialModel
  } = options;
  const customThemes: Record<string, ChartInput["theme"]> =
      api.getGridOption?.("customChartThemes") ?? {},
    names: string[] = api.getGridOption?.("chartThemes") ?? [],
    name = options.chartThemeName ?? names[0],
    stock = !customThemes[name ?? ""],
    themes = stock ? stockThemes : customThemes,
    themeNames = names.length
      ? names
      : stock
        ? stockThemeNames
        : Object.keys(customThemes),
    themeName = name ?? themeNames[0];
  const dialog =
      !options.chartContainer &&
      typeof options.createChartContainer !== "function"
        ? createChartDialog(
            options.pivotChart ? "Pivot Chart" : "Range Chart",
            () => controller.destroyChart(),
            api.grid?.el,
            api.getGridOption?.("theme"),
          )
        : undefined,
    container =
      options.chartContainer ??
      dialog?.content ??
      document.createElement("div");
  const pendingSavedSetup =
    options.category === "__category__" &&
    options.series?.length === 0 &&
    options.seriesExplicit === undefined;
  let version = 0,
    stopped = false,
    latestProjection = Promise.resolve(),
    queued = Promise.resolve(),
    hasProjection = false,
    previousSetup = "",
    off = () => {},
    explicitCategory =
      options.categoryExplicit ??
      (options.category !== undefined && !pendingSavedSetup),
    explicitSeries =
      options.seriesExplicit ??
      (options.series !== undefined && !pendingSavedSetup),
    lastCategory = options.category,
    lastSeries = JSON.stringify(options.series);
  let projectionErrorToast: string | number | undefined;
  const refresh = () => {
    const revision = ++version;
    latestProjection = queued.then(async () => {
      if (stopped || revision !== version || controller.getModel().unlinkChart)
        return;
      const model = controller.getModel(),
        setup = {
          chartType: model.chartType,
          aggFunc: model.aggFunc,
          ...(explicitCategory
            ? { category: model.category, categories: model.categories }
            : {}),
          ...(explicitSeries ? { series: model.series } : {}),
        },
        projection = await api.getChartProjection(model.cellRange, setup);
      if (stopped || revision !== version || controller.getModel().unlinkChart)
        return;
      const { data, ...metadata } = projection;
      let seriesContext: string | undefined;
      if (
        projection.series.length === 1 &&
        (api.forEachNodeAfterFilterAndSort || api.getData) &&
        (api.getColumnDefs?.() ?? projection.columns).some((column) =>
          ["name", "symbol"].includes(String(column.field ?? column.colId)),
        )
      ) {
        const rows: import("./types").ChartRow[] = [];
        if (api.forEachNodeAfterFilterAndSort) {
          const range = model.cellRange,
            first =
              (typeof range?.startRow === "number"
                ? range.startRow
                : range?.startRow?.rowIndex) ??
              range?.rowStartIndex ??
              0,
            last =
              (typeof range?.endRow === "number"
                ? range.endRow
                : range?.endRow?.rowIndex) ??
              range?.rowEndIndex ??
              Infinity,
            field = projection.series[0];
          api.forEachNodeAfterFilterAndSort((node) => {
            const value = node.data?.[field];
            if (
              node.displayed &&
              !node.group &&
              node.rowIndex !== null &&
              node.rowIndex >= first &&
              node.rowIndex <= last &&
              node.data &&
              value !== null &&
              value !== undefined &&
              value !== "" &&
              Number.isFinite(Number(value))
            )
              rows.push(node.data);
          });
        } else
          rows.push(...(await api.getData!({ raw: true, filtered: true })));
        if (
          stopped ||
          revision !== version ||
          controller.getModel().unlinkChart
        )
          return;
        for (const field of ["name", "symbol"]) {
          const names = new Set(
            rows
              .map((row) => row[field])
              .filter((value) => typeof value === "string" && value.trim())
              .map(String),
          );
          if (names.size === 1) {
            seriesContext = [...names][0];
            break;
          }
        }
      }
      const firstProjection = !hasProjection;
      hasProjection = true;
      controller.setData(data, projection.columns, {
        ...metadata,
        seriesContext,
        prepared: true,
      });
      const current = controller.getModel();
      lastCategory = current.category;
      lastSeries = JSON.stringify(current.series);
      previousSetup = JSON.stringify([
        current.category,
        current.categories,
        current.series,
        current.aggFunc,
        current.switchCategorySeries,
        current.unlinkChart,
      ]);
      if (firstProjection) options.onModelChange?.(current);
      if (projectionErrorToast !== undefined) {
        toast.dismiss(projectionErrorToast);
        projectionErrorToast = undefined;
      }
    });
    queued = latestProjection.catch((error) => {
      if (stopped || revision !== version) return;
      projectionErrorToast = toast.error(
        error instanceof Error ? error.message : String(error),
        { id: projectionErrorToast },
      );
    });
  };
  const controller = createChart(container, {
      data: [],
      presentation: dialog ? "preview" : "integrated",
      uiTheme: api.getGridOption?.("theme"),
      uiThemeSource: api.grid?.el,
      model: {
        ...initialModel,
        chartThemeName: themeName,
        categoryExplicit: explicitCategory,
        seriesExplicit: explicitSeries,
        ...(options.chartThemeOverrides
          ? { chartOptions: options.chartThemeOverrides }
          : {}),
        ...(stock
          ? { profile: "stock" as const, chartThemeName: themeName }
          : {}),
        chartType: options.chartType ?? "groupedColumn",
      },
      themes: themes as ChartInput["themes"],
      themeNames,
      theme: themes[themeName] ?? stockThemes.default,
      onModelChange(model) {
        if (!hasProjection) return;
        if (model.category !== lastCategory) explicitCategory = true;
        if (JSON.stringify(model.series) !== lastSeries) explicitSeries = true;
        model.categoryExplicit = explicitCategory;
        model.seriesExplicit = explicitSeries;
        const setup = JSON.stringify([
          model.category,
          model.categories,
          model.series,
          model.aggFunc,
          model.switchCategorySeries,
          model.unlinkChart,
        ]);
        if (setup !== previousSetup) {
          previousSetup = setup;
          if (!model.unlinkChart) refresh();
        }
        if (typeof options.onModelChange === "function")
          options.onModelChange(model);
      },
    }),
    destroy = controller.destroyChart.bind(controller),
    update = controller.update.bind(controller);
  controller.update = (next) => {
    const before = controller.getModel().unlinkChart;
    if ("category" in next || "categories" in next)
      explicitCategory = next.categoryExplicit ?? true;
    if ("series" in next) explicitSeries = next.seriesExplicit ?? true;
    update(next);
    if (
      !next.unlinkChart &&
      (before ||
        [
          "chartType",
          "category",
          "categories",
          "series",
          "aggFunc",
          "cellRange",
        ].some((key) => key in next))
    )
      refresh();
  };
  controller.destroyChart = () => {
    stopped = true;
    version++;
    off();
    if (projectionErrorToast !== undefined) toast.dismiss(projectionErrorToast);
    destroy();
    dialog?.dispose();
    if (!options.chartContainer && !dialog) container.remove();
  };
  const changed = (event?: { type?: string }) => {
    if (
      !event?.type ||
      [
        "modelUpdated",
        "filterChanged",
        "sortChanged",
        "columnVisible",
        "columnMoved",
        "rowDataUpdated",
        "stateUpdated",
      ].includes(event.type)
    )
      refresh();
  };
  if (api.subscribe) off = api.subscribe(changed);
  else if (api.addEventListener) {
    for (const event of [
      "modelUpdated",
      "filterChanged",
      "sortChanged",
      "columnVisible",
      "rowDataUpdated",
    ])
      api.addEventListener(event, changed);
    off = () => {
      for (const event of [
        "modelUpdated",
        "filterChanged",
        "sortChanged",
        "columnVisible",
        "rowDataUpdated",
      ])
        api.removeEventListener?.(event, changed);
    };
  }
  const renderedReady = Object.getOwnPropertyDescriptor(
    controller,
    "ready",
  )!.get!;
  Object.defineProperty(controller, "ready", {
    get: async () => {
      while (true) {
        const projection = latestProjection;
        try {
          await projection;
        } catch (error) {
          if (projection === latestProjection) throw error;
          continue;
        }
        await renderedReady.call(controller);
        if (projection === latestProjection) return;
      }
    },
  });
  refresh();
  return controller;
}
