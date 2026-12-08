import type { WidgetLifecycle } from "@piiq/workspace-plugin-sdk";
import { act, renderHook, waitFor } from "@testing-library/react";
import { useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type {
  ServerSideContext,
  ServerSideResponse,
} from "~/lib/table/server-types";
import type { ServerSideRowsParams } from "~/lib/table/types";
import {
  getQueryState,
  useServerSideDataSource,
} from "~/lib/table/useServerSideDataSource";

const hooks = vi.hoisted(() => ({
  context: vi.fn(),
  request: vi.fn(),
  lifecycle: vi.fn(),
}));
vi.mock("~/lib/table/serverSideContext", () => ({
  useServerSideContext: hooks.context,
  useServerSideRequest: hooks.request,
}));
vi.mock("~/lib/plugins/widgetHooks", () => ({
  usePluginWidgetLifecycle: hooks.lifecycle,
}));

beforeEach(() => {
  vi.clearAllMocks();
  hooks.request.mockReturnValue({
    data: undefined,
    isLoading: false,
    error: null,
    dataUpdatedAt: 0,
  });
});

describe("server-side wire requests", () => {
  it("keeps grouping, sorting, filters, and paging in the POST body", () => {
    const request = {
      startRow: 500,
      endRow: 1000,
      sortModel: [{ colId: "price", sort: "desc" as const }],
      filterModel: {
        symbol: { filterType: "text", type: "equals", filter: "AAPL" },
      },
      rowGroupCols: [{ id: "sector", field: "sector", displayName: "Sector" }],
      groupKeys: ["technology"],
      pivotMode: false,
      pivotCols: [],
      valueCols: [],
    };
    expect(
      getQueryState(
        { region: "us", query: "draft" },
        request,
        "select * from prices",
        true,
      ),
    ).toEqual({
      parameters: { region: "us" },
      body: { ...request, query: "select * from prices", disableCache: true },
    });
    expect(request).not.toHaveProperty("query");
  });
});

function fixture(response: ServerSideResponse) {
  let release!: () => void;
  const publication = new Promise<void>((resolve) => {
    release = resolve;
  });
  let datasource: ReturnType<typeof useServerSideDataSource>["Datasource"];
  let active = false;
  const api = {
    isDestroyed: () => !active,
    refreshServerSide: () => datasource.getRows(params),
  };
  const params = {
    api,
    parentNode: { level: -1 },
    request: { startRow: 0, endRow: 500 },
    success: vi.fn(),
    fail: vi.fn(),
  } as unknown as ServerSideRowsParams;
  const context: ServerSideContext = {
    advanced: false,
    parameters: {},
    queryParameters: [],
    disabled: false,
    pivotMode: false,
    pageSize: 500,
    isPreview: false,
    gridRef: { current: { api: api as any } },
    prepareData: (rows) => ({ rowData: rows, columnDefs: [] }),
    resolveQuery: (query) => query,
    setRequest: vi.fn(),
    fetchRows: vi.fn(async () => response),
    beginExecution: vi.fn(),
    run: vi.fn(),
    publishData: vi.fn(() => publication),
    reportError: vi.fn(),
  };
  hooks.context.mockReturnValue(context);
  const rendered = renderHook(() => {
    const result = useServerSideDataSource();
    datasource = result.Datasource;
    return result;
  });
  active = true;
  vi.mocked(params.fail).mockClear();
  vi.mocked(params.success).mockClear();
  return {
    context,
    params,
    release,
    unmount: rendered.unmount,
    refresh: () =>
      (hooks.lifecycle.mock.lastCall![0] as WidgetLifecycle)
        .refresh!() as Promise<void>,
  };
}

describe("server-side refresh completion", () => {
  it("waits for rows to be applied and the agent snapshot to be published", async () => {
    const response = {
      rowData: [{ symbol: "AAPL", price: 42 }],
      rowCount: 1,
      pivotFields: ["us|price"],
    };
    const current = fixture(response);
    let completed = false;
    const completion = current.refresh().then(() => {
      completed = true;
    });
    await waitFor(() => expect(current.context.publishData).toHaveBeenCalled());
    expect(current.params.success).toHaveBeenCalledWith({
      ...response,
      pivotResultFields: response.pivotFields,
    });
    expect(completed).toBe(false);
    await act(async () => {
      current.release();
      await completion;
    });
    expect(completed).toBe(true);
  });

  it("rejects refresh when the server reports a query error", async () => {
    const current = fixture({
      rowData: [],
      rowCount: 0,
      error: "Database unavailable",
    });
    await expect(current.refresh()).rejects.toThrow("Database unavailable");
    expect(current.params.fail).toHaveBeenCalledOnce();
  });

  it("rejects refresh when publishing the agent snapshot fails", async () => {
    const current = fixture({ rowData: [{ price: 42 }], rowCount: 1 });
    vi.mocked(current.context.publishData).mockRejectedValue(
      new Error("Publication failed"),
    );
    await expect(current.refresh()).rejects.toThrow("Publication failed");
  });

  it("rejects an in-flight refresh when the widget unmounts", async () => {
    const current = fixture({ rowData: [], rowCount: 0 });
    vi.mocked(current.context.publishData).mockClear();
    vi.mocked(current.context.setRequest).mockClear();
    let deliver!: (response: ServerSideResponse) => void;
    vi.mocked(current.context.fetchRows).mockReturnValue(
      new Promise((resolve) => { deliver = resolve; }),
    );
    const completion = current.refresh();
    const rejected = expect(completion).rejects.toThrow("closed during refresh");
    await waitFor(() => expect(current.context.fetchRows).toHaveBeenCalledOnce());
    current.unmount();
    await rejected;
    await act(async () => {
      deliver({ rowData: [{ symbol: "AAPL", price: 42 }], rowCount: 1 });
    });
    expect(current.params.success).not.toHaveBeenCalled();
    expect(current.context.publishData).not.toHaveBeenCalled();
    expect(current.context.setRequest).not.toHaveBeenCalled();
  });

  it("does not republish a removed widget after applying refreshed rows", async () => {
    const current = fixture({ rowData: [{ symbol: "AAPL", price: 42 }], rowCount: 1 });
    vi.mocked(current.context.publishData).mockClear();
    vi.mocked(current.params.success).mockImplementationOnce(() => current.unmount());
    await expect(current.refresh()).rejects.toThrow("closed during refresh");
    await act(async () => {
      await new Promise<void>((resolve) => setTimeout(resolve));
    });
    expect(current.params.success).toHaveBeenCalledOnce();
    expect(current.context.publishData).not.toHaveBeenCalled();
  });

  it("refreshes advanced Markdown results when no table is mounted", async () => {
    const rows = [{ note: "fresh markdown" }];
    const refetch = vi.fn(async () => ({
      data: { rowData: rows, rowCount: 1 },
      error: null,
    }));
    hooks.request.mockReturnValue({
      data: undefined,
      isLoading: false,
      error: null,
      dataUpdatedAt: 0,
      refetch,
    });
    const current = fixture({ rowData: [], rowCount: 0 });
    current.unmount();
    current.context.gridRef.current = null;
    current.context.advanced = true;
    current.context.publishData = vi.fn(async () => {});
    const mounted = renderHook(() => {
      const [revision, setRevision] = useState(1);
      hooks.context.mockReturnValue({
        ...current.context,
        refreshQuery: revision,
        run: () => setRevision((value) => value + 1),
      });
      return useServerSideDataSource("select note");
    });
    let completion!: Promise<void>;
    await act(async () => {
      completion = current.refresh();
    });
    await completion;
    expect(refetch).toHaveBeenCalledOnce();
    expect(current.context.publishData).toHaveBeenLastCalledWith(
      expect.anything(),
      true,
      rows,
    );
    mounted.unmount();
  });
});
