import { describe, expect, it, vi } from "vitest";
import { checkCellRange } from "~/components/General/Table/AgGridUtils";
import { getChartData } from "~/components/General/Table/Chart/utils";
import { getSelectedRangeData } from "~/components/General/Table/hooks/useCreateChart";
import type { RowNode } from "~/lib/table/types";

vi.mock("~/components/General/Table/hooks", () => ({
  getWidgetStorage: (widget: { storage: Record<string, unknown> }) =>
    widget.storage,
}));

const field = "pivot_seasonal_adjustment_short_NSA_popularity";
const group = (value: unknown) =>
  ({
    rowIndex: 0,
    displayed: true,
    group: true,
    key: "Annual",
    rowGroupColumn: { getColId: () => "frequency" },
    aggData: { [field]: value },
    groupData: { "ag-Grid-AutoColumn": "Annual" },
    childrenAfterSort: [
      {
        data: { frequency: "Annual", popularity: 6 },
        group: false,
        displayed: false,
      },
    ],
  }) as unknown as RowNode;

describe("pivot chart selection", () => {
  it("captures visible pivot aggregates with their generated field IDs", () => {
    const selectedRowNodes: Record<string, unknown>[] = [];
    getSelectedRangeData(group(146), { selectedRowNodes, isPivotMode: true });
    expect(selectedRowNodes).toEqual([
      { frequency: "Annual", [field]: 146, "ag-Grid-AutoColumn": "Annual" },
    ]);
  });

  it("treats native wrapped count and average values as numeric chart data", () => {
    const selectedRowNodes: Record<string, unknown>[] = [];
    getSelectedRangeData(group({ value: 3 }), {
      selectedRowNodes,
      isPivotMode: true,
      filterFn: (key, value) => key === field && typeof value === "number",
    });
    expect(selectedRowNodes).toEqual([{ [field]: 3 }]);
  });

  it("enables the numeric chart action for selected pivot cells", () => {
    const column = { getColId: () => field, getColDef: () => ({}) };
    const result = checkCellRange({
      api: {
        isPivotMode: () => true,
        getGridOption: () => "clientSide",
        getCellRanges: () => [
          {
            startRow: { rowIndex: 0 },
            endRow: { rowIndex: 0 },
            columns: [column],
          },
        ],
        forEachNodeAfterFilterAndSort: (visit: (node: RowNode) => void) =>
          visit(group(146)),
      },
    } as any);
    expect(result.totalSeries).toBe(1);
    expect(result.totalSelectedCells).toBe(1);
  });

  it("retains pivot series whose values start after the first group", () => {
    const other = "pivot_seasonal_adjustment_short_SA_popularity";
    const data = getChartData({
      widget: { external: true, storage: {}, data: { table: {} } } as any,
      columns: ["frequency", field, other],
      columnDefs: [
        { field: "frequency", cellDataType: "text" },
        { field, cellDataType: "number", headerName: "NSA - Popularity" },
        { field: other, cellDataType: "number", headerName: "SA - Popularity" },
      ],
      selectedRowNodes: [
        { frequency: "Monthly", [other]: 309 },
        { frequency: "Annual", [field]: 146 },
      ],
      chartType: "line",
    });
    expect(data.columnDefs.map((column) => column.field)).toEqual([
      "frequency",
      field,
      other,
    ]);
    expect(data.rowData).toHaveLength(2);
  });
});
