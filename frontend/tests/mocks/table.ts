/**
 * Table Mocks
 *
 * Mocks for shared table controls used across widget tests.
 */
import { vi } from "vitest";

// Table hooks - commonly used across widget tests
vi.mock("~/components/General/Table/hooks", () => ({
  AgGridProvider: ({ children }: any) => children,
  ensureAgGrid: () => false,
  useAgGridContext: () => ({
    gridRef: { current: null },
    setGridRef: vi.fn(),
  }),
  useColumnVisibility: () => ({
    columnVisibility: {},
    setColumnVisibility: vi.fn(),
    hiddenColumns: [],
    toggleColumnVisibility: vi.fn(),
  }),
  getSideBarOptions: () => [],
  useAgExportFuncs: () => ({}),
  useQuickActionsSettings: () => ({}),
}));

// Chart options hooks
vi.mock("~/components/General/Table/Chart/hooks/useChartOptions", () => ({
  default: () => ({
    chartViewProps: {},
    ChartToolPanelAction: () => null,
    quickActions: [],
  }),
  useChartToolPanelAction: () => ({
    chartToolPanelAction: null,
    setChartToolPanelAction: vi.fn(),
  }),
}));

// QueryParams for table navigation
vi.mock("~/components/General/Table/NavBar/QueryParams", () => ({
  useWidgetParamsPositions: () => ({
    renderRow0Params: null,
    renderBelowNavbarRows: null,
  }),
  PeriodParams: () => null,
}));
