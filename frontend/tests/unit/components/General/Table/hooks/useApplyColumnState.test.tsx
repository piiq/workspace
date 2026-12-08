import { render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AgGridContext } from "~/components/General/Table/hooks/useTableContext";
import { useApplyColumnState } from "~/components/General/Table/hooks/useUpdateColumnState";
import { WidgetContext } from "~/components/Widget.context";

const savedWidths = [
  { colId: "a", width: 222 },
  { colId: "b", width: 333 },
];

const createWidget = (chartEnabled: boolean) => ({
  uuid: "test-uuid",
  id: "test-id",
  type: "custom",
  widgetId: "custom_widget",
  storage: {
    chartView: { enabled: chartEnabled },
  },
  data: {
    table: {
      columnState: {
        default: {
          columnOrder: { orderedColIds: ["a", "b"] },
          columnSizing: { columnSizingModel: savedWidths },
        },
      },
    },
  },
});

const createGridApi = () => ({
  isDestroyed: () => false,
  isPivotMode: () => false,
  getColumnState: vi.fn(() => [
    { colId: "a", width: 300 },
    { colId: "b", width: 300 },
  ]),
  applyColumnState: vi.fn(),
  setFilterModel: vi.fn(),
  setRowGroupColumns: vi.fn(),
  getColumnGroupState: vi.fn(() => []),
  setColumnGroupState: vi.fn(),
  forEachNode: vi.fn(),
  openToolPanel: vi.fn(),
  getAllDisplayedColumns: vi.fn(() => [{}, {}]),
  sizeColumnsToFit: vi.fn(),
  autoSizeAllColumns: vi.fn(),
  autoSizeColumns: vi.fn(),
});

type HarnessOptions = {
  widget: ReturnType<typeof createWidget>;
};

const renderApplyColumnState = ({
  widget,
}: HarnessOptions) => {
  let applyColumnState: ReturnType<typeof useApplyColumnState>;

  const Harness = () => {
    applyColumnState = useApplyColumnState();
    return null;
  };

  const agGridValue = {
    gridRef: { current: null },
    chartRef: { current: null },
    chartViewElementRef: { current: null },
    columnDefsRef: { current: [] },
    getGridState: () => ({ columnDefs: [{ field: "a" }, { field: "b" }] }),
    updateAgGrid: vi.fn(),
  };

  render(
    <WidgetContext.Provider
      value={
        {
          widget,
          widgetRef: { current: widget },
          activeDashboardId: "test-dashboard",
          updateWidget: vi.fn(),
          getWidget: () => widget,
        } as any
      }
    >
      <AgGridContext.Provider value={agGridValue as any}>
        <Harness />
      </AgGridContext.Provider>
    </WidgetContext.Provider>,
  );

  return applyColumnState!;
};

const flushRestore = () => new Promise((resolve) => setTimeout(resolve, 30));

describe("useApplyColumnState chart-view transitions", () => {
  it("keeps saved column widths when restoring the table as chart view closes", async () => {
    const api = createGridApi();

    const applyColumnState = renderApplyColumnState({
      widget: createWidget(true),
      });

    applyColumnState({ api } as any, true);
    await flushRestore();

    expect(api.applyColumnState).toHaveBeenCalledWith(
      expect.objectContaining({
        state: expect.arrayContaining([
          expect.objectContaining({ colId: "a", width: 222 }),
          expect.objectContaining({ colId: "b", width: 333 }),
        ]),
      }),
    );
    expect(api.sizeColumnsToFit).not.toHaveBeenCalled();
    expect(api.autoSizeAllColumns).not.toHaveBeenCalled();
  });

  it("keeps saved column widths on the follow-up restore after the chart closed", async () => {
    const api = createGridApi();

    const applyColumnState = renderApplyColumnState({
      widget: createWidget(false),
      });

    applyColumnState({ api } as any);
    await flushRestore();

    expect(api.sizeColumnsToFit).not.toHaveBeenCalled();
    expect(api.autoSizeAllColumns).not.toHaveBeenCalled();
  });

  it("auto-fits restored columns when no widths were saved", async () => {
    const api = createGridApi();
    const widget = createWidget(false);
    widget.data.table.columnState.default.columnSizing.columnSizingModel = [];
    const applyColumnState = renderApplyColumnState({
      widget,
    });
    applyColumnState({ api } as any);
    await flushRestore();
    expect(api.sizeColumnsToFit).toHaveBeenCalled();
  });

  it("preserves small-table widths on restores unrelated to chart view", async () => {
    const api = createGridApi();

    const applyColumnState = renderApplyColumnState({
      widget: createWidget(false),
      });

    applyColumnState({ api } as any);
    await flushRestore();

    expect(api.sizeColumnsToFit).not.toHaveBeenCalled();
  });
});
