import merge from "lodash.merge";
import { useCallback, useContext, useMemo } from "react";
import type { ExtraAction, ExtraActionT } from "~/components/DraggableCard/NavBar";
import { useWidgetContext } from "~/components/Widget.context";
import { normalizeChartType } from "~/lib/charts/model";
import type { ChartModel, ChartThemeOverrides, ChartType } from "~/lib/charts/types";
import { useShallowThemeStore } from "~/lib/state/theme";
import { useAgGridContext } from "../../hooks";
import { AgGridContext } from "../../hooks/useTableContext";
import { getCellRangeState, getStateKey } from "../../hooks/useUpdateColumnState";
import { getOpenBBChartTheme } from "../themes";
import { createDefaultAxis, createDefaultSeries, getSeriesType } from "../utils";

export function getDefaultChartOptions(
  options: Record<string, any>,
  chartType: ChartType,
): ChartThemeOverrides {
  const family = getSeriesType(chartType);
  return {
    common: { axes: options.axes, padding: options.padding },
    [family]: { ...options, series: options.series },
  };
}
export function useChartCloseButtonListener() {
  const { updateWidget } = useWidgetContext();
  const chartRef = useContext(AgGridContext)?.chartRef;
  return useCallback(() => {
    const element = chartRef?.current?.chartElement;
    if (!element || element.dataset.settingsListener) return;
    element.dataset.settingsListener = "true";
    element.addEventListener(
      "workspace-chart-settings",
      (event: CustomEvent<{ open: boolean }>) =>
        updateWidget((previous) => ({
          ...previous,
          storage: {
            ...previous.storage,
            chartSettingsOpen: event.detail.open,
          },
        })),
    );
  }, [chartRef, updateWidget]);
}
export function useChartToolPanelAction() {
  const { widget, updateWidget } = useWidgetContext();
  const chartRef = useContext(AgGridContext)?.chartRef;
  const listen = useChartCloseButtonListener();
  return useMemo<ExtraActionT[]>(
    () =>
      chartRef
        ? [
            {
              icon: "chart-rounded",
              id: "open-chart-settings-button",
              label: "Chart settings",
              onClick: () => {
                const open = !widget.storage?.chartSettingsOpen;
                listen();
                chartRef?.current?.openSettings(open);
                updateWidget((previous) => ({
                  ...previous,
                  storage: { ...previous.storage, chartSettingsOpen: open },
                }));
              },
            },
          ]
        : [],
    [widget.storage?.chartSettingsOpen, chartRef, updateWidget, listen],
  );
}
export function useChartBarFillQuickAction() {
  const { widget, updateWidget } = useWidgetContext();
  const chartRef = useContext(AgGridContext)?.chartRef;
  const storage = widget.storage ?? {};
  const type = normalizeChartType(
    getCellRangeState(widget).chartType ?? storage.chartType,
  );
  return useMemo<ExtraAction | undefined>(
    () =>
      chartRef && storage.chartView?.enabled && getSeriesType(type) === "bar"
        ? {
            icon: "chart-icon",
            id: "distinct-bar-colors",
            label: storage.chartBarFillEnabled
              ? "Single bar color"
              : "Distinct bar colors",
            disabled: storage.totalSeries > 1,
            onClick: () => {
              const enabled = !storage.chartBarFillEnabled;
              const ref = chartRef?.current;
              if (ref)
                ref.update({
                  options: {
                    ...ref.getModel().options!,
                    distinctBars: enabled,
                  },
                });
              updateWidget((previous) => ({
                ...previous,
                storage: { ...previous.storage, chartBarFillEnabled: enabled },
              }));
            },
          }
        : undefined,
    [
      storage.chartView?.enabled,
      storage.chartBarFillEnabled,
      storage.totalSeries,
      type,
      chartRef,
      updateWidget,
    ],
  );
}
export function useChartQuickActions() {
  const { widget, updateWidget } = useWidgetContext();
  const chartRef = useContext(AgGridContext)?.chartRef;
  const storage = widget.storage ?? {};
  return useMemo<ExtraAction[]>(
    () =>
      chartRef && storage.chartView?.enabled
        ? (
            [
              ["chart-icon", "chartNavigatorEnabled", "navigator"],
              ["mini-chart-icon", "chartMiniChartEnabled", "mini chart"],
            ] as const
          ).map(([icon, key, label]) => ({
            icon,
            id: `toggle-${key}`,
            label: `${storage[key] ? "Hide" : "Show"} ${label}`,
            onClick: () => {
              const enabled = !storage[key];
              const ref = chartRef?.current;
              if (ref) {
                const model = ref.getModel();
                ref.update({
                  options: {
                    ...model.options!,
                    navigator: {
                      ...model.options!.navigator,
                      enabled: key === "chartNavigatorEnabled" ? enabled : true,
                      miniChart: key === "chartMiniChartEnabled" ? enabled : false,
                    },
                  },
                });
              }
              updateWidget((previous) => ({
                ...previous,
                storage: {
                  ...previous.storage,
                  [key]: enabled,
                  ...(key === "chartMiniChartEnabled" && enabled
                    ? { chartNavigatorEnabled: true }
                    : {}),
                  ...(key === "chartNavigatorEnabled" && !enabled
                    ? { chartMiniChartEnabled: false }
                    : {}),
                },
              }));
            },
          }))
        : [],
    [
      storage.chartView?.enabled,
      storage.chartNavigatorEnabled,
      storage.chartMiniChartEnabled,
      chartRef,
      updateWidget,
    ],
  );
}
export default function useChartOptions(
  props: { chartSeries?: Record<string, any>; chartAxis?: Record<string, any> } = {},
) {
  const { widget, widgetFromJSON, updateWidget, getWidget } = useWidgetContext();
  const theme = useShallowThemeStore((state) => state.theme);
  const decimalDigits = useShallowThemeStore((state) => state.decimalDigits);
  const { chartRef } = useAgGridContext();
  const type = normalizeChartType(
    getCellRangeState(widget).chartType ??
      widgetFromJSON?.data?.table?.chartView?.chartType,
  );
  const chartThemeOverrides = useMemo(
    () =>
      merge(
        {},
        getOpenBBChartTheme(theme).overrides,
        getDefaultChartOptions(
          {
            axes: {
              ...createDefaultAxis({ chartType: type }),
              ...props.chartAxis,
            },
            series: {
              ...createDefaultSeries({
                chartType: type,
                getDecimalPlaces: () => decimalDigits,
              }),
              ...props.chartSeries,
            },
          },
          type,
        ),
      ),
    [type, theme, decimalDigits, props.chartSeries, props.chartAxis],
  );
  const onChartOptionsChanged = useCallback(
    (event: Record<string, any>) => {
      const model: ChartModel =
        event.model ??
        event.api
          ?.getChartModels?.()
          .find((item: ChartModel) => item.chartId === event.chartId) ??
        chartRef?.current?.getModel();
      if (!model) return;
      const current = getWidget();
      const pivotMode = !!event.api?.getGridOption?.("pivotMode");
      const key = getStateKey(current, pivotMode);
      updateWidget((previous) => ({
        ...previous,
        storage: {
          ...previous.storage,
          ...(!pivotMode ? { chartType: model.chartType, chartModel: model } : {}),
          totalSeries: model.series?.length ?? getTotalSeries(event, model.cellRange),
          [key]: {
            ...previous.storage?.[key],
            chartModel: model,
            chartType: model.chartType,
          },
        },
      }));
    },
    [chartRef, getWidget, updateWidget],
  );
  return { chartThemeOverrides, onChartOptionsChanged };
}
export function getTotalSeries(
  event: Record<string, any>,
  range?: { columns?: unknown[] },
) {
  return (range?.columns ?? []).filter((column) => {
    const key =
      typeof column === "string"
        ? column
        : (column as { getColId?: () => string }).getColId?.();
    const definition = event.api?.getColumn?.(key)?.getColDef?.();
    return (
      definition?.chartDataType === "series" &&
      (definition.cellDataType === "number" || !definition.cellDataType)
    );
  }).length;
}
