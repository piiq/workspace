import { usePostHog } from "posthog-js/react";
import { useCallback, useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import { useWidgetContext } from "~/components/Widget.context";
import { useCreateRef } from "~/hooks/useRefHooks";
import { useAppStore, useShallowAppStore, type Widget } from "~/lib/state/app";
import type { ChartRef, ColDef, IRowNode, RowNode } from "~/lib/table/types";

import { getWidgetDefinition, uuidv4 } from "~/lib/utils";
import { getChartData } from "../Chart/utils";
import { useAgGridContext } from "./useTableContext";

export type RestProps = {
  rowData?: any[];
  columnDefs?: any[] | ColDef[];
  rowModelType?: string;
};

export function getSelectedRangeData<T = Record<string, any>>(
  node: IRowNode<T>,
  options: {
    rowStartIndex?: number;
    rowEndIndex?: number;
    selectedRowNodes?: T[];
    isServerSide?: boolean;
    isPivotMode?: boolean;
    filterFn?: (key: string, value: any) => boolean;
  } = {},
  processData?: (data: T) => void,
) {
  // Default options
  const {
    rowStartIndex = 0,
    rowEndIndex = Number.MAX_SAFE_INTEGER,
    selectedRowNodes = [],
    isServerSide = false,
    isPivotMode = false,
    filterFn = (_key, value) => typeof value !== "object",
  } = options;

  if (
    node.rowIndex === null ||
    node.rowIndex < rowStartIndex ||
    node.rowIndex > rowEndIndex
  )
    return;

  const processNode = (data: T) => {
    if (processData) return processData(data);
    const nodeData = Object.entries(data).reduce((acc, [key, value]) => {
      const selectedValue =
        isPivotMode && value && typeof value === "object" && "value" in value
          ? value.value
          : value;
      if (filterFn(key, selectedValue)) acc[key] = selectedValue;
      return acc;
    }, {} as T);

    if (Object.keys(nodeData).length === 0) return;
    selectedRowNodes.push(nodeData);
  };

  if (node.data && node.displayed && !node.group) return processNode(node.data);

  if (isServerSide && node.group && node.expanded) return;

  const hiddenChildren = node.childrenAfterFilter?.some(
    (child) => !child.displayed,
  );

  if (node.group && (node.displayed || hiddenChildren)) {
    const baseRow = { ...(isServerSide && node.data) } as T;
    const colId = node.rowGroupColumn?.getColId();
    if (colId) baseRow[colId] = node.key;

    if (node.childrenAfterSort) {
      const rowData = node.childrenAfterSort.reduce((acc, child) => {
        if (!(child.rowGroupColumn && !child.data)) return acc;

        const row = child.aggData ?? child.groupData;
        const colId = child.rowGroupColumn.getColId();
        if (colId) row[colId] = child.key;
        acc.push({ ...baseRow, ...row });

        return acc;
      }, []);
      for (const row of rowData) processNode(row);
      if (rowData.length || !isPivotMode) return;
    }

    let parentData = {};
    if (isServerSide) {
      const recursiveParent = (data: T, parent: RowNode<T>): T => {
        const { field, groupValue } = parent;
        if (field && groupValue !== undefined) data[field] = groupValue;
        if (!parent.parent) return data;
        return recursiveParent(data, parent.parent);
      };
      parentData = recursiveParent({} as T, node.parent as RowNode<T>);
    }

    processNode({
      ...parentData,
      ...baseRow,
      ...(node.aggData || {}),
      ...(node.groupData || {}),
    });
  }
}

export function useCreateChart() {
  const { gridRef, getGridState } = useAgGridContext();
  const { getWidget, activeDashboardId } = useWidgetContext();

  const [searchParams] = useSearchParams();
  const lastInnerTab = useShallowAppStore((state) =>
    state?.getLastInnerTab(activeDashboardId),
  );
  const innerTab = useMemo(
    () => searchParams.get("tab") || lastInnerTab || "",
    [lastInnerTab, searchParams.get("tab")],
  );

  const innerTabRef = useCreateRef(innerTab ?? "");

  const posthog = usePostHog();

  const getWidgetFromJSON = useCallback((widget: Widget) => {
    const fakeWidget = {
      ...widget,
      widgetId: widget?.storage?.selectedGroup ?? widget?.widgetId,
    };

    return getWidgetDefinition(fakeWidget);
  }, []);

  const createChartContainer = useCallback(
    async (chartRef: ChartRef) => {
      const id = uuidv4();
      const { columnDefs: gridColdefs } = getGridState() as RestProps;

      const widget = getWidget();
      if (widget.storage?.chartView?.enabled) return;
      const widgetFromJSON = getWidgetFromJSON(widget);
      const wData = { ...(widget.data || { table: {} }) };
      const wTable = widgetFromJSON?.data?.table ?? {};

      const wColumnsDefs =
        wTable?.columnsDefs?.length > 0 ? wTable?.columnsDefs : gridColdefs;

      const columnDefs = gridColdefs?.length > 0 ? gridColdefs : wColumnsDefs;

      const api = gridRef.current.api;
      const existing =
        api
          .getChartModels()
          .find((model) => model.chartId === chartRef.chartId) ??
        chartRef.getModel();
      const chartModel = {
        ...existing,
        cellRange: existing.cellRange && {
          ...existing.cellRange,
          columns: [...existing.cellRange.columns],
        },
      };
      const range = chartModel.cellRange ?? api.getCellRanges().at(-1);
      const columns = (
        range?.columns ??
        api.getColumnDefs().map((column) => column.colId ?? column.field)
      )
        .map((column) =>
          typeof column === "string" ? column : column.getColId(),
        )
        .filter(Boolean);
      const selectedRowNodes: Record<string, any>[] = [];
      const start = range?.rowStartIndex ?? range?.startRow?.rowIndex ?? 0;
      const end =
        range?.rowEndIndex ??
        range?.endRow?.rowIndex ??
        Number.MAX_SAFE_INTEGER;
      const options = {
        rowStartIndex: Math.min(start, end),
        rowEndIndex: Math.max(start, end),
        selectedRowNodes,
        isServerSide: api.getGridOption("rowModelType") === "serverSide",
        isPivotMode: api.isPivotMode(),
      };
      const hasAutoColumn = columns.some((field) =>
        field.startsWith("ag-Grid-AutoColumn"),
      );
      const visit = (node: IRowNode) => {
        if (hasAutoColumn && node.rowGroupColumn) {
          const field = node.rowGroupColumn.getColId();
          if (!columns.includes(field)) columns.splice(node.level, 0, field);
        }
        getSelectedRangeData(node, options);
      };
      if (options.isServerSide) api.forEachNode(visit);
      else api.forEachNodeAfterFilterAndSort(visit);
      const pivotColumnDefs = options.isPivotMode
        ? columns
            .filter((field) => !field.startsWith("ag-Grid-AutoColumn"))
            .map((field) => {
              const definition = api.getColumnDef(field);
              return (
                definition && {
                  ...definition,
                  field,
                  headerName: [
                    ...(definition.headerPath ?? definition.pivotPath ?? []),
                    definition.headerName ?? field,
                  ].join(" - "),
                }
              );
            })
            .filter(
              (definition): definition is NonNullable<typeof definition> =>
                !!definition,
            )
        : undefined;
      const snapshotPromise = api.getSelectionSnapshot();
      const snapshot = await snapshotPromise;
      if (!selectedRowNodes.length && !hasAutoColumn)
        for (const row of snapshot.rawRows.length
          ? snapshot.rawRows
          : snapshot.rows)
          selectedRowNodes.push(
            Object.fromEntries(
              Object.entries(row).filter(
                ([, value]) => typeof value !== "object",
              ),
            ),
          );
      const selectedFields = columns.filter(
        (field) => !field.startsWith("ag-Grid-AutoColumn"),
      );
      const selectedColumns =
        pivotColumnDefs ??
        (api.getColumnDefs().length ? api.getColumnDefs() : columnDefs);
      chartModel.cellRange = {
        rowStartIndex: 0,
        rowEndIndex: Math.max(0, selectedRowNodes.length - 1),
        columns: [...selectedFields],
      };
      delete chartModel.category;
      delete chartModel.categories;
      delete chartModel.series;

      const chartData = getChartData({
        widget: {
          ...widget,
          data: {
            ...wData,
            table: { ...wTable, columnsDefs: wColumnsDefs },
          },
        },
        selectedRowNodes,
        chartType: chartModel.chartType,
        columnDefs: selectedColumns,
        columns: selectedFields,
      });

      api.clearCellSelection();

      useAppStore.getState().addWidget(activeDashboardId, {
        widgetId: "ag_chart_from_table",
        id,
        type: "custom",
        innerTab: widget?.innerTab ?? innerTabRef.current,
        name: `${widget?.name} ${
          widget?.data?.mainTicker?.symbol
            ? `[${widget?.data?.mainTicker?.symbol}]`
            : ""
        } - Chart`,
        description: `${chartModel?.chartType ?? ""} Chart from ${
          widget?.name ?? widgetFromJSON?.name
        }`,
        gridData: { w: 40, h: 14 },
        storage: { ...chartData, chartModel, chartView: { enabled: true } },
        data: {},
        disableRetrievalForCopilot: false,
      });

      if (posthog) {
        posthog.capture("created_custom_chart", {
          chartType: chartModel.chartType,
          widget_id: widget?.widgetId,
          from_widget: widget?.name ?? widgetFromJSON?.name ?? "",
        });
      }

      setTimeout(() => {
        const element = document.querySelector(`[data-widget-id="${id}"]`);
        if (element) {
          element.scrollIntoView();
        }
      }, 200);
    },
    [
      activeDashboardId,
      getGridState,
      posthog,
      innerTabRef,
      getWidgetFromJSON,
      gridRef,
      getWidget,
    ],
  );

  return createChartContainer;
}
