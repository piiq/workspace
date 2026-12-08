import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useGetTableData } from "~/components/General/Table/AgGridTable";

const fixture = vi.hoisted(() => ({
  refetch: vi.fn(),
  update: vi.fn(),
  publish: vi.fn(),
  lifecycle: vi.fn(),
  widget: {
    id: "prices",
    widgetId: "prices",
    external: true,
    endpoint: { url: "https://prices.example/data" },
    storage: { params: {} },
    data: { table: { showAll: true } },
  },
}));
vi.mock("~/components/Widget.context", () => ({
  useWidgetContext: () => ({
    widget: fixture.widget,
    getWidget: () => fixture.widget,
  }),
}));
vi.mock("~/lib/api", () => ({
  useJsonData: () => ({
    data: [],
    error: null,
    isLoading: false,
    dataUpdatedAt: 1,
    refetch: fixture.refetch,
  }),
}));
vi.mock("~/components/General/Table/hooks", () => ({
  useAgGridContext: () => ({
    gridRef: {
      current: {
        api: { isDestroyed: () => false, updateGridOptions: fixture.update },
      },
    },
  }),
  getSideBarOptions: () => ({}),
}));
vi.mock("~/components/General/Table/hooks/useCopilotFilteredData", () => ({
  useCopilotFilteredWidgetData: () => fixture.publish,
}));
vi.mock("~/lib/plugins/widgetHooks", () => ({
  usePluginWidgetLifecycle: fixture.lifecycle,
}));

beforeEach(() => {
  vi.clearAllMocks();
  fixture.refetch.mockResolvedValue({
    data: [{ symbol: "MSFT", price: 456 }],
    error: null,
  });
  fixture.update.mockResolvedValue(undefined);
});

function renderTable() {
  renderHook(() =>
    useGetTableData(
      {
        decimalDigitsSettings: 2,
        failingUrl: undefined,
        enableSettings: { enableAdvanced: false },
      },
      vi.fn(),
    ),
  );
  return () => fixture.lifecycle.mock.lastCall![0].refresh() as Promise<void>;
}

describe("table lifecycle refresh", () => {
  it("waits for the renderer before publishing the refreshed agent snapshot", async () => {
    let apply!: () => void;
    fixture.update.mockReturnValue(
      new Promise<void>((resolve) => {
        apply = resolve;
      }),
    );
    const refresh = renderTable();
    const completed = refresh();
    await vi.waitFor(() =>
      expect(fixture.update).toHaveBeenCalledWith(
        expect.objectContaining({ rowData: [{ symbol: "MSFT", price: 456 }] }),
      ),
    );
    expect(fixture.publish).not.toHaveBeenCalled();
    await act(async () => {
      apply();
      await completed;
    });
    expect(fixture.publish).toHaveBeenCalledOnce();
  });

  it("rejects query failures without publishing stale data", async () => {
    fixture.refetch.mockResolvedValue({
      error: new Error("Data source unavailable"),
    });
    const refresh = renderTable();
    await expect(refresh()).rejects.toThrow("Data source unavailable");
    expect(fixture.update).not.toHaveBeenCalled();
    expect(fixture.publish).not.toHaveBeenCalled();
  });
});
