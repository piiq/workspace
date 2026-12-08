import { describe, expect, it } from "vitest";
import {
  getCellRangeState,
  getNewCellRange,
  needsAutoFitOnRestore,
} from "~/components/General/Table/hooks/useUpdateColumnState";

describe("pivot chart defaults", () => {
  const widget = {
    storage: {
      isPivotMode: true,
      chartView: { chartType: "line" },
      chartModel: {
        chartType: "line",
        category: "date",
        series: ["popularity"],
        seriesExplicit: true,
      },
    },
  } as any;

  it("starts a fresh pivot with columns and no primary-table category or series", () => {
    const state = getCellRangeState(widget);
    expect(state.chartType).toBe("groupedColumn");
    expect(state.chartModel).toEqual({});
  });

  it("retains the saved chart choice for this pivot state", () => {
    const chartModel = {
      chartType: "line",
      category: "ag-Grid-AutoColumn",
      series: ["pivot_units_SA_popularity"],
    };
    const state = getCellRangeState({
      ...widget,
      storage: { ...widget.storage, default_pivot: { chartModel } },
    });
    expect(state.chartType).toBe("line");
    expect(state.chartModel).toEqual(chartModel);
  });

  it("retains the non-pivot chart and an explicit pivot chart type", () => {
    expect(getCellRangeState(widget, undefined, false).chartModel).toEqual(
      widget.storage.chartModel,
    );
    expect(getCellRangeState(widget, "pie", true).chartType).toBe("pie");
  });
});

describe("getNewCellRange", () => {
  it("keeps each chart column once when a filter saves an omitted default column order", () => {
    const grid = {
      columnOrder: { orderedColIds: ["date", "maturity", "rate"] },
    };
    const range = {
      columns: ["date", "maturity", "rate"],
      rowStartIndex: 0,
      rowEndIndex: 80,
    };
    const updated = getNewCellRange(grid, {}, range);
    expect(updated).toEqual(range);
    expect(getNewCellRange(grid, {}, updated)).toEqual(range);
  });

  it("repairs duplicate saved range fields while retaining newly added and removing deleted columns", () => {
    expect(
      getNewCellRange(
        { columnOrder: { orderedColIds: ["date", "rate", "spread"] } },
        { columnOrder: { orderedColIds: ["date", "maturity", "rate"] } },
        { columns: ["date", "rate", "rate", "maturity"] },
      ),
    ).toEqual({ columns: ["date", "rate", "spread"] });
  });
});

describe("needsAutoFitOnRestore", () => {
  it("auto-fits when there is no saved column sizing", () => {
    expect(needsAutoFitOnRestore(undefined)).toBe(true);
    expect(needsAutoFitOnRestore([])).toBe(true);
  });

  it("keeps saved column widths even for tables with few columns", () => {
    // Regression: restoring used to force sizeColumnsToFit whenever the saved
    // sizing model had fewer columns than the auto-fit threshold (6/10),
    // wiping user-autosized widths on every chart-view toggle
    const sevenColumns = Array.from({ length: 7 }, (_, i) => ({
      colId: `col${i}`,
      width: 120,
    }));
    expect(needsAutoFitOnRestore(sevenColumns)).toBe(false);

    const twoColumns = sevenColumns.slice(0, 2);
    expect(needsAutoFitOnRestore(twoColumns)).toBe(false);
  });

  it("preserves a saved single-column width", () => {
    expect(needsAutoFitOnRestore([{ colId: "a", width: 100 }])).toBe(false);
  });
});
