import { act, cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { apiClient } from "~/api/api";
import { saveDashboards } from "~/api/dashboard.api";
import { AgGridContext } from "~/components/General/Table/hooks/useTableContext";
import { useUpdateColumnState } from "~/components/General/Table/hooks/useUpdateColumnState";
import { WidgetProvider } from "~/components/Widget.context";
import { TabContext } from "~/lib/contexts/TabContext";
import { useAppStore } from "~/lib/state/app";
import { createTestWidget } from "../../../../helpers";

const initialState = () => ({
  columnOrder: { orderedColIds: ["frequency", "popularity"] },
  pivot: { pivotMode: true, pivotColIds: ["seasonal_adjustment_short"] },
  rowGroup: { groupColIds: ["frequency"] },
  aggregation: { aggregationModel: [] as { colId: string; aggFunc: string }[] },
  pagination: { page: 0, pageSize: 100 },
  sideBar: { openToolPanel: "columns" },
});

function mountTable(chartEnabled = false) {
  const state = initialState();
  const widget = createTestWidget({
    storage: {
      params: {},
      isPivotMode: true,
      chartView: { enabled: chartEnabled },
      openedToolPanel: "columns",
      paginationPageSize: 100,
    },
    data: {
      table: { showAll: true, columnState: { default_pivot: structuredClone(state) } },
    },
  });
  const item = {
    index: "dashboard",
    data: { name: "Pivot", widgets: [widget], groups: [] },
  };
  useAppStore.setState({
    items: { dashboard: item },
    itemsStoredInCloud: structuredClone({ dashboard: item }),
  } as any);
  const api = {
    isDestroyed: () => false,
    isPivotMode: () => true,
    getState: () => structuredClone(state),
  };
  const grid = {
    gridRef: { current: { api } },
    chartRef: { current: null },
    getGridState: () => ({
      columnDefs: [{ field: "frequency" }, { field: "popularity" }],
    }),
    updateAgGrid: vi.fn(),
    flushColumnStateRef: { current: () => {} },
  };
  let onStateUpdated: ReturnType<typeof useUpdateColumnState>[1];
  const Table = () => {
    [, onStateUpdated] = useUpdateColumnState(undefined, undefined);
    return null;
  };
  const tree = () => (
    <TabContext.Provider
      value={{
        currentTab: "overview",
        tabId: "dashboard",
        layouts: [],
        getWidget: () => widget,
      }}
    >
      <WidgetProvider uuid={widget.id} activeDashboardId="dashboard">
        <AgGridContext.Provider value={grid as any}>
          <Table />
        </AgGridContext.Provider>
      </WidgetProvider>
    </TabContext.Provider>
  );
  const view = render(tree());
  view.rerender(tree());
  return { state, widget, api, onStateUpdated: (event: any) => onStateUpdated(event) };
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers();
  vi.spyOn(apiClient, "get").mockResolvedValue({
    data: { shared: {}, entity_shared: {} },
  });
  vi.spyOn(apiClient, "post").mockResolvedValue({ data: { success: true } });
});
afterEach(() => {
  cleanup();
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("saving pending table state", () => {
  it("posts the current aggregate before the debounced model update and leaves the previous widget unchanged", async () => {
    const table = mountTable();
    useAppStore.setState({ itemsStoredInCloud: {} });
    table.state.aggregation.aggregationModel = [
      { colId: "popularity", aggFunc: "sum" },
    ];
    // The last emitted model is older than the visible sidebar configuration.
    table.onStateUpdated({ api: table.api, state: initialState(), sources: ["pivot"] });
    await act(async () => {
      await saveDashboards();
    });
    const payload = vi
      .mocked(apiClient.post)
      .mock.calls.find(([url]) => url === "/pro/dash/sync")?.[1] as any;
    expect(
      payload?.items.dashboard.data.widgets[0].data.table.columnState.default_pivot
        .aggregation.aggregationModel,
    ).toEqual([{ colId: "popularity", aggFunc: "sum" }]);
    expect(
      table.widget.data.table.columnState.default_pivot.aggregation.aggregationModel,
    ).toEqual([]);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(500);
    });
    expect(
      useAppStore.getState().items.dashboard.data.widgets[0].data.table.columnState
        .default_pivot.aggregation.aggregationModel,
    ).toEqual([{ colId: "popularity", aggFunc: "sum" }]);
  });

  it("does not post an unchanged table", async () => {
    mountTable();
    await act(async () => {
      await saveDashboards();
    });
    expect(apiClient.post).not.toHaveBeenCalled();
  });

  it("keeps the saved table configuration while its chart is enabled", async () => {
    const table = mountTable(true);
    table.state.aggregation.aggregationModel = [
      { colId: "popularity", aggFunc: "sum" },
    ];
    await act(async () => {
      await saveDashboards();
    });
    expect(apiClient.post).not.toHaveBeenCalled();
    expect(
      useAppStore.getState().items.dashboard.data.widgets[0].data.table.columnState
        .default_pivot.aggregation.aggregationModel,
    ).toEqual([]);
  });
});
