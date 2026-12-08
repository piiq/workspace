import { memo, useEffect, useMemo } from "react";
import { downloadData } from "~/components/Charting/utils";
import DraggableCard, { SetLoadingOnResize } from "~/components/DraggableCard";
import type { NavBarProps } from "~/components/DraggableCard/NavBar";
import { useWidgetContext } from "~/components/Widget.context";
import { WorkspaceChart } from "~/lib/charts/WorkspaceChart";
import { inferColumns, normalizeChartType } from "~/lib/charts/model";
import type { ChartModel } from "~/lib/charts/types";
import { useShallowThemeStore } from "~/lib/state/theme";
import { PerspectiveTable } from "~/lib/table/ReactTable";
import type { ColumnDefinition } from "~/lib/table/types";
import { ChartViewButton } from "./Chart/AgChartView";
import { useAgThemes } from "./Chart/themes";
import { Table, useAgGridContext } from "./hooks";

function ChartFromTableContent() {
  const { widget, updateWidget } = useWidgetContext(),
    { gridRef, chartRef, updateAgGrid } = useAgGridContext(),
    mode = useShallowThemeStore((state) => state.theme),
    { agTheme, customChartThemes, chartThemes } = useAgThemes(mode),
    storage = widget.storage ?? {},
    enabled = storage.chartView?.enabled ?? true;
  const source =
      storage.transpose && storage.transposedT ? storage.transposedT : storage,
    rowData = source.rowData ?? [],
    columnDefs = useMemo<ColumnDefinition[]>(
      () =>
        (
          (source.columnDefs?.length
            ? source.columnDefs
            : inferColumns(rowData)) as ColumnDefinition[]
        ).map(({ cellRenderer, ...column }) => column),
      [source.columnDefs, rowData],
    );
  const model = useMemo<Partial<ChartModel>>(
    () => ({
      ...storage.chartModel,
      chartType: normalizeChartType(
        storage.chartModel?.chartType ?? storage.chartType,
      ),
      switchCategorySeries: storage.transposedT ? false : !!storage.transpose,
      cellRange:
        storage[storage.transpose ? "transposed_CellRange" : "cellRange"] ??
        storage.chartModel?.cellRange,
      options: {
        ...storage.chartModel?.options,
        distinctBars: !!storage.chartBarFillEnabled,
        navigator: {
          enabled: !!(
            storage.chartNavigatorEnabled || storage.chartMiniChartEnabled
          ),
          miniChart: !!storage.chartMiniChartEnabled,
          height: 18,
          min: 0,
          max: 1,
          ...storage.chartModel?.options?.navigator,
        },
      },
    }),
    [
      storage.chartModel,
      storage.chartType,
      storage.transpose,
      storage.transposedT,
      storage.chartNavigatorEnabled,
      storage.chartMiniChartEnabled,
      storage.chartBarFillEnabled,
    ],
  );
  useEffect(() => {
    updateAgGrid({ rowData, columnDefs, dataRevision: Date.now() });
  }, [rowData, columnDefs, updateAgGrid]);
  const save = (model: ChartModel) =>
    updateWidget((previous) => ({
      ...previous,
      storage: {
        ...previous.storage,
        chartModel: model,
        chartType: model.chartType,
        totalSeries: model.series?.length ?? 0,
      },
    }));
  const exportFns = useMemo(
    () =>
      ({
        csvFunction: (title = "report") =>
          downloadData(rowData, title, "csv", false),
        excelFunction: (title = "report") =>
          downloadData(rowData, title, "excel", false),
        ...(enabled
          ? {
              pngFunction: (title = "report") =>
                chartRef.current?.export("png", title),
            }
          : {}),
      }) as NavBarProps["exportFns"],
    [rowData, enabled, chartRef],
  );
  return (
    <DraggableCard
      extraClassName="overflow-hidden -mt-2"
      showEllipsisMenu
      exportFns={exportFns}
      aiEnabled
      aiData={rowData}
      extraNavbarElements={<ChartViewButton />}
      settings={{
        showMetadata: true,
        showDuplicate: true,
        showExport: true,
        showMove: true,
        showCopyToClipboard: true,
      }}
      extraSettings={
        enabled
          ? [
              {
                icon: "noto-letter-t",
                id: "transpose-data",
                label: "Transpose data",
                onClick: () =>
                  updateWidget((previous) => ({
                    ...previous,
                    storage: {
                      ...previous.storage,
                      transpose: !previous.storage?.transpose,
                    },
                  })),
              },
              {
                icon: "cog-icon",
                id: "open-chart-settings",
                label: "Chart settings",
                onClick: () => chartRef.current?.openSettings(),
              },
            ]
          : []
      }
    >
      <SetLoadingOnResize>
        {enabled ? (
          <WorkspaceChart
            ref={chartRef}
            data={rowData}
            columns={columnDefs}
            model={model}
            theme={customChartThemes[chartThemes[0]]}
            themes={customChartThemes}
            themeNames={chartThemes}
            onModelChange={save}
            settingsOpen={storage.chartSettingsOpen}
            presentation="integrated"
          />
        ) : (
          <PerspectiveTable
            ref={gridRef}
            className="h-full w-full"
            theme={agTheme}
            rowData={rowData}
            columnDefs={columnDefs}
            onGridReady={(event) => {
              gridRef.current = { api: event.api };
            }}
          />
        )}
      </SetLoadingOnResize>
    </DraggableCard>
  );
}
export function AgChartFromTable() {
  return (
    <Table>
      <ChartFromTableContent />
    </Table>
  );
}
export default memo(AgChartFromTable);
