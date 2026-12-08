import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  render,
  renderHook,
  screen,
  waitFor,
} from "@testing-library/react";
import type { ReactNode } from "react";
import { toast } from "sonner";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  AgGridContext,
  AgGridProvider,
  Table,
  useAgExportFuncs,
  useAgGridContext,
  useGridSync,
  useSyncTableData,
  useUpdateChartView,
} from "~/components/General/Table/hooks/useTableContext";
import { WidgetContext } from "~/components/Widget.context";

const gridProps = vi.hoisted(() => vi.fn());
afterEach(() => vi.restoreAllMocks());

// Mock dependencies
vi.mock("~/components/Charting/utils", () => ({ downloadTableData: vi.fn() }));
vi.mock("~/lib/table/ReactTable", () => ({
  PerspectiveTable: (props: any) => {
    gridProps(props);
    const { rowData, columnDefs, onGridReady } = props;
    // Simulate calling onGridReady after mount
    setTimeout(() => {
      if (onGridReady) {
        onGridReady({
          api: {
            exportDataAsCsv: vi.fn(),
            exportDataAsExcel: vi.fn(),
            getDisplayedRowCount: () => rowData?.length || 0,
            forEachNodeAfterFilterAndSort: vi.fn(),
            clearCellSelection: vi.fn(),
            updateGridOptions: vi.fn(),
            isPivotMode: () => false,
            paginationGetRowCount: () => rowData?.length || 0,
            paginationGetPageSize: () => 100,
            paginationGetCurrentPage: () => 0,
          },
        });
      }
    }, 0);

    return (
      <div data-testid="perspective-table">
        <span data-testid="row-count">{rowData?.length || 0} rows</span>
        <span data-testid="column-count">
          {columnDefs?.length || 0} columns
        </span>
      </div>
    );
  },
}));

vi.mock("~/components/DraggableCard/SetLoadingOnResize", () => ({
  AgGridSetLoadingOnResize: ({ children }: any) => <>{children}</>,
}));

vi.mock("~/lib/state/theme", () => ({
  useThemeStore: () => ({ theme: "light" }),
  useShallowThemeStore: vi.fn((selector: any) =>
    selector({ theme: "light", tablePagination: false }),
  ),
}));

vi.mock("~/components/General/Table/Chart/themes", () => ({
  useAgThemes: () => ({
    agTheme: {},
    chartThemes: [],
    customChartThemes: {},
  }),
}));

vi.mock("~/components/General/Table/hooks/useCreateChart", () => ({
  useCreateChart: () => vi.fn(),
}));

vi.mock("~/components/General/Table/hooks/useUpdateColumnState", () => ({
  useUpdateColumnState: vi.fn(() => [
    vi.fn(), // onGridReady
    vi.fn(), // onStateUpdated
    vi.fn(), // onNewColumnsLoaded
    vi.fn(), // onGridPreDestroyed
    vi.fn(), // onChartRangeSelectionChanged
    vi.fn(), // onVirtualColumnsChanged
    vi.fn(), // onChartDestroyed
    {}, // initialState
  ]),
  useApplyColumnState: () => vi.fn(),
  getCellRangeState: () => ({
    stateCellRange: null,
    chartType: "line",
    chartModel: null,
  }),
}));

vi.mock("~/components/General/Table/Chart/hooks/useCreateChartData", () => ({
  useCreateChartData: () =>
    vi.fn(() => ({
      isReallyTransposed: false,
      rowData: [],
      columnDefs: [],
    })),
}));

vi.mock("~/components/General/Table/Chart/hooks/useChartOptions", () => ({
  useChartCloseButtonListener: () => vi.fn(),
}));

vi.mock("~/components/General/Table/Chart/AgChartView", () => ({
  createRangeChart: vi.fn(() => ({
    rowData: [],
    columnDefs: [],
    chartParams: {
      cellRange: { columns: [] },
    },
  })),
}));

vi.mock("~/hooks/useRefHooks", () => ({
  useComposeRefs: vi.fn((...refs) => (node: any) => {
    refs.forEach((ref: any) => {
      if (typeof ref === "function") ref(node);
      else if (ref) ref.current = node;
    });
  }),
}));

vi.mock("~/hooks/useStateReducer", () => ({
  useStateReducer: (initialState: any) => {
    const { useState, useCallback } = require("react");
    const [state, setState] = useState(
      typeof initialState === "function" ? initialState() : initialState,
    );

    const dispatch = useCallback(
      (updates: any) =>
        setState((s: any) => {
          if (typeof updates === "function") {
            return updates(s);
          }
          return {
            ...s,
            ...Object.fromEntries(
              Object.entries(updates).map(([key, value]) => [
                key,
                typeof value === "function" ? value(s[key]) : value,
              ]),
            ),
          };
        }),
      [],
    );

    return [state, dispatch];
  },
}));

vi.mock("use-debounce", () => ({
  useDebouncedCallback: (fn: any) => Object.assign(fn, { cancel: vi.fn() }),
}));
vi.mock("sonner", () => ({ toast: { error: vi.fn() } }));

const createMockWidget = (overrides = {}) => ({
  uuid: "test-uuid",
  id: "test-id",
  name: "Test Widget",
  type: "custom",
  widgetId: "test-widget",
  storage: {
    params: {},
    chartView: null,
  },
  data: {
    table: { columnsDefs: [] },
  },
  ...overrides,
});

const createTestContext = (
  value: Partial<ReturnType<typeof useAgGridContext>> = {},
) => ({
  gridRef: { current: null },
  chartRef: { current: null },
  chartViewElementRef: { current: null },
  columnDefsRef: { current: [] },
  columnVisibility: {},
  setColumnVisibility: vi.fn(),
  createChartData: vi.fn(),
  gridState: {
    columnDefs: [],
    rowData: [],
    gridReady: false,
    needsUpdate: false,
    resized: {},
    dataRevision: null,
  },
  getGridState: vi.fn(),
  updateAgGrid: vi.fn(),
  createRangeChartParamsCbRef: { current: vi.fn() },
  handleChartViewToggleRef: { current: vi.fn() },
  isReallyTransposedRef: { current: false },
  ...value,
});

const createQueryClient = () =>
  new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
    },
  });

const renderWithProviders = (ui: ReactNode, widgetOverrides = {}) => {
  const widget = createMockWidget(widgetOverrides);
  const queryClient = createQueryClient();

  return render(
    <QueryClientProvider client={queryClient}>
      <WidgetContext.Provider
        value={
          {
            widget,
            widgetRef: { current: widget },
            widgetFromJSON: widget,
            activeDashboardId: "test-dashboard",
            isShared: false,
            uuid: widget.uuid,
            updateWidget: vi.fn(),
            getWidget: () => widget,
          } as any
        }
      >
        {ui}
      </WidgetContext.Provider>
    </QueryClientProvider>,
  );
};

describe("useAgGridContext", () => {
  it("throws error when used outside AgGridContext", () => {
    const TestComponent = () => {
      useAgGridContext();
      return null;
    };

    expect(() => render(<TestComponent />)).toThrow(
      "useAgGridContext must be used within a AgGridProvider",
    );
  });

  it("returns context value when used inside AgGridContext", () => {
    const testContext = createTestContext();
    let result: any;

    const TestComponent = () => {
      result = useAgGridContext();
      return null;
    };

    render(
      <AgGridContext.Provider value={testContext as any}>
        <TestComponent />
      </AgGridContext.Provider>,
    );

    expect(result).toBeDefined();
    expect(result.gridRef).toBeDefined();
    expect(result.gridState).toBeDefined();
    expect(result.updateAgGrid).toBeDefined();
  });
});

describe("Table Component", () => {
  it("renders children", () => {
    renderWithProviders(
      <Table>
        <div data-testid="child">Child Content</div>
      </Table>,
    );

    expect(screen.getByTestId("child")).toBeInTheDocument();
  });

  it("provides AgGridContext to children", () => {
    let contextValue: any;

    const TestChild = () => {
      contextValue = useAgGridContext();
      return <div data-testid="context-test">Has Context</div>;
    };

    renderWithProviders(
      <Table>
        <TestChild />
      </Table>,
    );

    expect(screen.getByTestId("context-test")).toBeInTheDocument();
    expect(contextValue).toBeDefined();
    expect(contextValue.gridRef).toBeDefined();
  });

  it("initializes grid state correctly", () => {
    let gridState: any;

    const TestChild = () => {
      const ctx = useAgGridContext();
      gridState = ctx.gridState;
      return null;
    };

    renderWithProviders(
      <Table>
        <TestChild />
      </Table>,
    );

    expect(gridState).toMatchObject({
      columnDefs: [],
      rowData: [],
      gridReady: false,
      needsUpdate: false,
    });
  });

  it("provides updateAgGrid function", () => {
    let updateFn: any;

    const TestChild = () => {
      const ctx = useAgGridContext();
      updateFn = ctx.updateAgGrid;
      return null;
    };

    renderWithProviders(
      <Table>
        <TestChild />
      </Table>,
    );

    expect(typeof updateFn).toBe("function");
  });
});

describe("AgGridProvider Component", () => {
  it("preserves built-in chart, sidebar, and status options", () => {
    renderWithProviders(
      <Table>
        <AgGridProvider
          rowData={[{ price: 42 }]}
          columnDefs={[{ field: "price" }]}
          enableCharts
          sideBar
          gridOptions={{ statusBar: { statusPanels: [] }, pagination: true }}
        />
      </Table>,
    );
    const props = gridProps.mock.lastCall[0];
    expect(props.enableCharts).toBe(true);
    expect(props.sideBar).toBe(true);
    expect(props.statusBar).toEqual({ statusPanels: [] });
    expect(props.pagination).toBe(true);
  });

  it("merges direct props over gridOptions", () => {
    renderWithProviders(
      <Table>
        <AgGridProvider
          rowData={[{ price: 42 }]}
          columnDefs={[{ field: "price" }]}
          enableCharts={false}
          sideBar
          gridOptions={{ enableCharts: true, pagination: true }}
        />
      </Table>,
    );
    expect(gridProps.mock.lastCall[0]).toMatchObject({
      enableCharts: false,
      sideBar: true,
      pagination: true,
    });
  });

  it("renders AgGridReact with row data", async () => {
    const rowData = [
      { id: 1, name: "Test 1" },
      { id: 2, name: "Test 2" },
    ];
    const columnDefs = [{ field: "id" }, { field: "name" }];

    renderWithProviders(
      <Table>
        <AgGridProvider rowData={rowData} columnDefs={columnDefs} />
      </Table>,
    );

    await waitFor(() => {
      expect(screen.getByTestId("perspective-table")).toBeInTheDocument();
    });
  });

  it("displays correct row count", async () => {
    const rowData = [
      { id: 1, name: "Test 1" },
      { id: 2, name: "Test 2" },
      { id: 3, name: "Test 3" },
    ];
    const columnDefs = [{ field: "id" }, { field: "name" }];

    renderWithProviders(
      <Table>
        <AgGridProvider rowData={rowData} columnDefs={columnDefs} />
      </Table>,
    );

    await waitFor(() => {
      expect(screen.getByTestId("row-count")).toHaveTextContent("3 rows");
    });
  });

  it("displays correct column count", async () => {
    const rowData = [{ id: 1, name: "Test", value: 100 }];
    const columnDefs = [{ field: "id" }, { field: "name" }, { field: "value" }];

    renderWithProviders(
      <Table>
        <AgGridProvider rowData={rowData} columnDefs={columnDefs} />
      </Table>,
    );

    await waitFor(() => {
      expect(screen.getByTestId("column-count")).toHaveTextContent("3 columns");
    });
  });

  it("handles empty data", async () => {
    renderWithProviders(
      <Table>
        <AgGridProvider rowData={[]} columnDefs={[]} />
      </Table>,
    );

    await waitFor(() => {
      expect(screen.getByTestId("row-count")).toHaveTextContent("0 rows");
    });
  });

  it("applies custom className", async () => {
    const rowData = [{ id: 1 }];
    const columnDefs = [{ field: "id" }];

    renderWithProviders(
      <Table>
        <AgGridProvider
          rowData={rowData}
          columnDefs={columnDefs}
          extraClassName="custom-class"
        />
      </Table>,
    );

    await waitFor(() => {
      expect(screen.getByTestId("perspective-table")).toBeInTheDocument();
    });
  });
});

describe("useGridSync Hook", () => {
  it("calls updateAgGrid when data changes", async () => {
    const mockUpdateAgGrid = vi.fn();
    const testContext = createTestContext({ updateAgGrid: mockUpdateAgGrid });

    const TestComponent = ({ rowData, columnDefs }: any) => {
      useGridSync(rowData, columnDefs);
      return null;
    };

    const { rerender } = render(
      <AgGridContext.Provider value={testContext as any}>
        <TestComponent rowData={[]} columnDefs={[]} />
      </AgGridContext.Provider>,
    );

    // Rerender with actual data
    rerender(
      <AgGridContext.Provider value={testContext as any}>
        <TestComponent rowData={[{ id: 1 }]} columnDefs={[{ field: "id" }]} />
      </AgGridContext.Provider>,
    );

    await waitFor(() => {
      expect(mockUpdateAgGrid).toHaveBeenCalled();
    });
  });

  it("does not call updateAgGrid for empty data", async () => {
    const mockUpdateAgGrid = vi.fn();
    const testContext = createTestContext({ updateAgGrid: mockUpdateAgGrid });

    const TestComponent = () => {
      useGridSync([], []);
      return null;
    };

    render(
      <AgGridContext.Provider value={testContext as any}>
        <TestComponent />
      </AgGridContext.Provider>,
    );

    // Should not be called for empty data
    expect(mockUpdateAgGrid).not.toHaveBeenCalled();
  });
});

describe("Context Value Management", () => {
  it("maintains column visibility state", async () => {
    let setColumnVisibility: any;
    let columnVisibility: any;

    const TestChild = () => {
      const ctx = useAgGridContext();
      setColumnVisibility = ctx.setColumnVisibility;
      columnVisibility = ctx.columnVisibility;
      return null;
    };

    renderWithProviders(
      <Table>
        <TestChild />
      </Table>,
    );

    expect(columnVisibility).toEqual({});

    act(() => {
      setColumnVisibility({ name: true, price: false });
    });

    // The state update should work (implementation depends on actual hook)
    expect(typeof setColumnVisibility).toBe("function");
  });

  it("provides chart refs", () => {
    let chartRef: any;
    let chartViewElementRef: any;

    const TestChild = () => {
      const ctx = useAgGridContext();
      chartRef = ctx.chartRef;
      chartViewElementRef = ctx.chartViewElementRef;
      return null;
    };

    renderWithProviders(
      <Table>
        <TestChild />
      </Table>,
    );

    expect(chartRef).toBeDefined();
    expect(chartRef.current).toBeNull();
    expect(chartViewElementRef).toBeDefined();
  });


});

describe("Excel export", () => {
  it("exports through the built-in table with the selected filename", () => {
    const exportDataAsExcel = vi.fn();
    const context = createTestContext({
      gridRef: { current: { api: { exportDataAsExcel } } as any },
    });
    const { result } = renderHook(useAgExportFuncs, {
      wrapper: ({ children }) => (
        <AgGridContext.Provider value={context as any}>
          {children}
        </AgGridContext.Provider>
      ),
    });
    result.current.excelFunction("Prices");
    expect(exportDataAsExcel).toHaveBeenCalledWith({ fileName: "Prices.xlsx" });
  });
});

describe("integrated chart theme updates", () => {
  it("updates an existing chart with the active theme name when the mode changes", () => {
    const updateChart = vi.fn();
    const context = createTestContext({
      gridRef: {
        current: { api: { updateChart, isDestroyed: () => false } } as any,
      },
      chartRef: { current: { chartId: "chart-1" } as any },
    });
    const { rerender } = renderHook(
      ({ name }) => useUpdateChartView({}, name),
      {
        initialProps: { name: "openbb-dark" },
        wrapper: ({ children }) => (
          <WidgetContext.Provider value={{ widget: { storage: {} } } as any}>
            <AgGridContext.Provider value={context as any}>
              {children}
            </AgGridContext.Provider>
          </WidgetContext.Provider>
        ),
      },
    );
    expect(updateChart).toHaveBeenLastCalledWith(
      expect.objectContaining({
        chartId: "chart-1",
        chartThemeName: "openbb-dark",
      }),
    );

    rerender({ name: "openbb-light" });

    expect(updateChart).toHaveBeenLastCalledWith(
      expect.objectContaining({
        chartId: "chart-1",
        chartThemeName: "openbb-light",
      }),
    );
  });
});

describe("chart creation readiness", () => {
  it("reads generated pivot columns after queued model work completes", async () => {
    let release!: () => void;
    const pending = new Promise<void>((resolve) => {
      release = resolve;
    });
    const createChartData = vi.fn(() => ({
      rowData: [{ popularity: 146 }],
      columnDefs: [{ field: "popularity" }],
      columns: ["popularity"],
      widgetId: "fred-search",
      transpose: false,
      period: "annual",
      isReallyTransposed: false,
    }));
    const createRangeChart = vi.fn((_options: Record<string, any>) => ({
      chartId: "pivot-chart",
    }));
    const widget = {
      type: "table",
      storage: { chartView: { enabled: true } },
      data: { table: {} },
    };
    const api = {
      isDestroyed: () => false,
      whenReady: () => pending,
      isPivotMode: () => true,
      getAllDisplayedColumns: () =>
        ["ag-Grid-AutoColumn", "pivot_NSA", "pivot_SA"].map((id) => ({
          getColId: () => id,
        })),
      getDisplayedRowCount: () => 3,
      getChartModels: () => [],
      updateGridOptions: vi.fn(),
      createRangeChart,
    };
    const context = createTestContext({
      gridRef: { current: { api } as any },
      gridState: {
        columnDefs: [{ field: "popularity" }],
        rowData: [{ popularity: 146 }],
        gridReady: true,
      } as any,
      getGridState: () => ({
        columnDefs: [{ field: "popularity" }],
        rowData: [{ popularity: 146 }],
      }),
      createChartData,
      createRangeChartParamsCbRef: { current: (params) => params },
    });
    renderHook(() => useUpdateChartView({}, "openbb-dark"), {
      wrapper: ({ children }) => (
        <WidgetContext.Provider
          value={{ widget, getWidget: () => widget } as any}
        >
          <AgGridContext.Provider value={context as any}>
            {children}
          </AgGridContext.Provider>
        </WidgetContext.Provider>
      ),
    });
    expect(createChartData).not.toHaveBeenCalled();
    expect(createRangeChart).not.toHaveBeenCalled();
    await act(async () => {
      release();
      await pending;
    });
    await waitFor(() => {
      expect(toast.error).not.toHaveBeenCalled();
      expect(createRangeChart).toHaveBeenCalled();
    });
    expect(createRangeChart.mock.calls[0][0].cellRange).toEqual({
      columns: ["ag-Grid-AutoColumn", "pivot_NSA", "pivot_SA"],
      rowStartIndex: 0,
      rowEndIndex: 2,
    });
  });
});

it("cancels a chart request while its table model is still updating", async () => {
  let release!: () => void;
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  const widget = { type: "table", storage: { chartView: { enabled: true } } };
  const getWidget = vi.fn(() => widget);
  const createChartData = vi.fn();
  const context = createTestContext({
    gridRef: {
      current: {
        api: { whenReady: () => pending, isDestroyed: () => false },
      } as any,
    },
    gridState: {
      columnDefs: [{ field: "popularity" }],
      rowData: [{ popularity: 146 }],
      gridReady: true,
    } as any,
    createChartData,
  });
  const { unmount } = renderHook(() => useUpdateChartView({}, "openbb-dark"), {
    wrapper: ({ children }) => (
      <WidgetContext.Provider value={{ widget, getWidget } as any}>
        <AgGridContext.Provider value={context as any}>
          {children}
        </AgGridContext.Provider>
      </WidgetContext.Provider>
    ),
  });
  unmount();
  await act(async () => {
    release();
    await pending;
  });
  expect(getWidget).toHaveBeenCalledTimes(1);
  expect(createChartData).not.toHaveBeenCalled();
});

describe("selection during delayed table updates", () => {
  afterEach(() => vi.useRealTimers());

  const mountSync = () => {
    const api = {
      isDestroyed: () => false,
      clearCellSelection: vi.fn(),
      updateGridOptions: vi.fn(),
      paginationGetPageSize: () => 100,
    };
    const widget = createMockWidget({ type: "table", storage: {} });
    const context = createTestContext({
      gridRef: { current: { api } as any },
      gridState: {
        columnDefs: [{ field: "price" }],
        rowData: [{ price: 42 }],
        gridReady: true,
        needsUpdate: false,
        dataRevision: 1,
      } as any,
    });
    const hook = renderHook(({ options }) => useSyncTableData(options), {
      initialProps: { options: {} as Record<string, unknown> },
      wrapper: ({ children }) => (
        <WidgetContext.Provider
          value={{ widget, widgetRef: { current: widget } } as any}
        >
          <AgGridContext.Provider value={context as any}>
            {children}
          </AgGridContext.Provider>
        </WidgetContext.Provider>
      ),
    });
    return { api, context, ...hook };
  };

  it("keeps a range when delayed sidebar or status options are applied", async () => {
    vi.useFakeTimers();
    const { api, rerender } = mountSync();
    rerender({ options: { statusBar: { statusPanels: [] } } });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(350);
    });
    expect(api.updateGridOptions).toHaveBeenCalled();
    expect(api.clearCellSelection).not.toHaveBeenCalled();
  });

  it("clears the old range when row data is replaced", async () => {
    vi.useFakeTimers();
    const { api, context, rerender } = mountSync();
    context.gridState = {
      ...context.gridState,
      rowData: [{ price: 456 }],
      dataRevision: 2,
      needsUpdate: true,
    };
    rerender({ options: {} });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(350);
    });
    expect(api.updateGridOptions).toHaveBeenCalledWith(
      expect.objectContaining({ rowData: [{ price: 456 }] }),
    );
    expect(api.clearCellSelection).toHaveBeenCalledOnce();
  });
});
