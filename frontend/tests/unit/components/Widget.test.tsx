import { definePlugin, type PluginHost } from "@piiq/workspace-plugin-sdk";
import { act, render, screen } from "@testing-library/react";
import { Suspense } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { WidgetComponent } from "~/components/Widget";
import { widgetRegistry } from "~/lib/plugins/registry";
import { useAppStore } from "~/lib/state/app";
import { useSharedAppStore } from "~/lib/state/sharedApp";
import { WidgetTestWrapper } from "./Widgets/WidgetTestWrapper";

const renderMetric = vi.hoisted(() => vi.fn());

vi.mock("~/components/DraggableCard", () => ({
  default: ({ children, elementRightNextToTitle, elementBelowNavbar }: any) => (
    <section>{elementRightNextToTitle}{elementBelowNavbar}{children}</section>
  ),
}));
vi.mock("~/components/General/Table/NavBar/QueryParams", () => ({
  useWidgetParamsPositions: () => ({
    renderRow0Params: <button>Choose ticker</button>,
    renderBelowNavbarRows: null,
  }),
}));
vi.mock("~/components/General/Table/hooks/useTableContext", () => ({
  Table: ({ children }: any) => <div data-testid="ag-grid-wrapper">{children}</div>,
}));
vi.mock("~/components/Widgets/Metric", () => ({
  default: () => {
    renderMetric();
    return <span>Metric content</span>;
  },
}));

function renderWidget(
  type: string,
  widgetId = "example-data",
  overrides: Record<string, unknown> = {},
) {
  return render(
    <WidgetTestWrapper
      widgetOverrides={{
        id: type,
        widgetId,
        type,
        external: true,
        connectionType: "advanced-backend",
        endpoint: { url: "https://data.example/rows", method: "GET" },
        storage: { params: { symbol: "AAPL" }, pluginState: { expanded: true } },
        ...overrides,
      }}
    >
      <Suspense fallback={<span>Loading renderer</span>}>
        <WidgetComponent />
      </Suspense>
    </WidgetTestWrapper>,
  );
}

const host = {} as PluginHost;

beforeEach(() => {
  renderMetric.mockClear();
  useAppStore.setState({ items: {}, pendingEndpointGroups: {} });
  useSharedAppStore.setState({ sharedItems: {} });
});

describe("widget parameter selection", () => {
  const instrumentParams = [
    {
      paramName: "security_board",
      type: "endpoint",
      groupById: "boards",
      label: "Exchange",
      value: "MISX",
      optional: false,
    },
    {
      paramName: "symbol",
      type: "endpoint",
      groupById: "symbols",
      label: "Symbol",
      value: "YDEX",
      optional: false,
    },
  ];
  const groupBindings = { boards: "board-group", symbols: "symbol-group" };

  function setGroups(board: string, symbol: string, isShared = false) {
    const item = {
      index: "test-dashboard-id",
      data: {
        widgets: [{ id: "metric", paramGroups: groupBindings }],
        groups: [
          { id: "board-group", type: "endpointParam", groupById: "boards", value: board },
          { id: "symbol-group", type: "endpointParam", groupById: "symbols", value: symbol },
        ],
      },
    };
    if (isShared) {
      useSharedAppStore.setState({ sharedItems: { [item.index]: item } } as any);
    } else {
      useAppStore.setState({ items: { [item.index]: item } } as any);
    }
  }

  it("keeps controls available without mounting the data widget for an empty required ticker", () => {
    renderWidget("metric", "quote", {
      params: instrumentParams,
      storage: { params: { security_board: "XNCM", symbol: "" } },
    });
    expect(screen.getByText("Choose Symbol")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Choose ticker" })).toBeInTheDocument();
    expect(renderMetric).not.toHaveBeenCalled();
  });

  it("uses defaults when values are absent and preserves optional empty selections", async () => {
    renderWidget("metric", "quote", {
      params: [instrumentParams[0], { ...instrumentParams[1], optional: true }],
      storage: { params: { symbol: "" } },
    });
    expect(await screen.findByText("Metric content")).toBeInTheDocument();
  });

  it("requires a selection when neither the stored value nor a default is present", () => {
    renderWidget("metric", "quote", {
      params: [instrumentParams[0], { ...instrumentParams[1], value: undefined }],
      storage: { params: {} },
    });
    expect(screen.getByText("Choose Symbol")).toBeInTheDocument();
    expect(renderMetric).not.toHaveBeenCalled();
  });

  it.each([0, false])("preserves a selected endpoint value of %j", async (value) => {
    renderWidget("metric", "quote", {
      params: instrumentParams,
      storage: { params: { symbol: value } },
    });
    expect(await screen.findByText("Metric content")).toBeInTheDocument();
  });

  it.each([null, "   ", []])("does not mount a widget with a required ticker value of %j", (symbol) => {
    renderWidget("metric", "quote", {
      params: instrumentParams,
      storage: { params: { security_board: "XNCM", symbol } },
    });
    expect(screen.getByText("Choose Symbol")).toBeInTheDocument();
    expect(renderMetric).not.toHaveBeenCalled();
  });

  it("suspends during an exchange change and resumes after selecting a valid ticker", async () => {
    setGroups("MISX", "YDEX");
    const element = (security_board: string, symbol: string) => (
      <WidgetTestWrapper widgetOverrides={{
        id: "metric", widgetId: "quote", type: "metric", connectionType: "advanced-backend",
        params: instrumentParams, paramGroups: groupBindings,
        storage: { params: { security_board, symbol } },
      }}>
        <WidgetComponent />
      </WidgetTestWrapper>
    );
    const view = render(element("MISX", "YDEX"));
    expect(await screen.findByText("Metric content")).toBeInTheDocument();

    act(() => {
      useAppStore.setState({
        pendingEndpointGroups: { "test-dashboard-id": { "board-group": ["symbol-group"] } },
      });
      setGroups("XNCM", "YDEX");
    });
    expect(screen.getByText("Updating parameter choices…")).toBeInTheDocument();
    expect(screen.queryByText("Metric content")).not.toBeInTheDocument();
    renderMetric.mockClear();

    act(() => {
      setGroups("XNCM", "");
      useAppStore.setState({ pendingEndpointGroups: {} });
    });
    expect(screen.getByText("Updating parameter choices…")).toBeInTheDocument();
    expect(renderMetric).not.toHaveBeenCalled();
    view.rerender(element("XNCM", ""));
    expect(screen.getByText("Choose Symbol")).toBeInTheDocument();

    act(() => setGroups("XNCM", "AACG"));
    expect(renderMetric).not.toHaveBeenCalled();
    view.rerender(element("XNCM", "AACG"));
    expect(await screen.findByText("Metric content")).toBeInTheDocument();
  });

  it("uses authoritative groups from shared dashboards", () => {
    setGroups("XNCM", "AACG", true);
    render(
      <WidgetTestWrapper isShared widgetOverrides={{
        id: "metric", widgetId: "quote", type: "metric", params: instrumentParams,
        paramGroups: groupBindings,
        storage: { params: { security_board: "MISX", symbol: "YDEX" } },
      }}>
        <WidgetComponent />
      </WidgetTestWrapper>,
    );
    expect(screen.getByText("Updating parameter choices…")).toBeInTheDocument();
    expect(renderMetric).not.toHaveBeenCalled();
  });

  it.each([false, true])("keeps cellOnClick source widgets mounted when their ignored group is pending=%s", async (pending) => {
    setGroups("MISX", "YDEX");
    if (pending) {
      useAppStore.setState({
        pendingEndpointGroups: { "test-dashboard-id": { "board-group": ["symbol-group"] } },
      });
    }
    renderWidget("metric", "symbol-source", {
      params: instrumentParams,
      paramGroups: groupBindings,
      storage: { params: { security_board: "MISX", symbol: undefined } },
      data: {
        table: {
          columnsDefs: [{
            field: "symbol",
            renderFn: "cellOnClick",
            renderFnParams: {
              actionType: "groupBy",
              groupBy: { paramName: "symbol", forceUpdate: false },
            },
          }],
        },
      },
    });
    expect(await screen.findByText("Metric content")).toBeInTheDocument();
    expect(screen.queryByText("Updating parameter choices…")).not.toBeInTheDocument();
    expect(screen.queryByText("Choose Symbol")).not.toBeInTheDocument();
  });
});

describe("widget renderer availability", () => {
  it("reports the Enterprise requirement for a direct database SQL table", () => {
    renderWidget("custom", "ag_grid_sql");
    expect(screen.getByText("Widget renderer unavailable")).toBeInTheDocument();
    expect(
      screen.getByText(/Install a compatible @piiq\/ag-enterprise plugin/),
    ).toBeInTheDocument();
    expect(screen.queryByTestId("ag-grid-wrapper")).not.toBeInTheDocument();
  });

  it.each([
    { storage: { params: {}, chartView: { enabled: true } } },
    { storage: { params: {}, isPivotMode: true } },
    {
      data: {
        table: { columnState: { default: { rowGroup: { groupColIds: ["symbol"] } } } },
      },
    },
    {
      data: {
        table: { columnsDefs: [{ field: "price", sparkline: { type: "line" } }] },
      },
    },
  ])("keeps an Enterprise-dependent table unavailable without changing its state", (overrides) => {
    renderWidget("table", "saved-table", overrides);
    expect(screen.getByText("Widget renderer unavailable")).toBeInTheDocument();
    expect(
      screen.getByText(/Install a compatible @piiq\/ag-enterprise plugin/),
    ).toBeInTheDocument();
    expect(screen.queryByTestId("ag-grid-wrapper")).not.toBeInTheDocument();
  });

  it("does not treat a chart saved in another table state as an active Enterprise view", async () => {
    renderWidget("metric", "metric-data", {
      storage: { params: {}, period: "quarter", chartModel: { chartType: "line" } },
      data: {
        table: { columnState: { annual: { rowGroup: { groupColIds: ["symbol"] } } } },
      },
    });
    expect(await screen.findByText("Metric content")).toBeInTheDocument();
    expect(screen.queryByText("Widget renderer unavailable")).not.toBeInTheDocument();
  });

  it("shows a widget-local diagnostic instead of substituting a table", () => {
    renderWidget("@test/absent/chart");
    expect(screen.getByText("Widget renderer unavailable")).toBeInTheDocument();
    expect(
      screen.getByText(/Install a compatible @test\/absent plugin/),
    ).toBeInTheDocument();
    expect(screen.queryByTestId("ag-grid-wrapper")).not.toBeInTheDocument();
  });

  it("uses a declared plugin renderer even when the widget ID matches a built-in", async () => {
    await widgetRegistry.registerPlugin(
      definePlugin(
        { name: "@test/explicit", version: "1.0.0" },
        {
          renderers: [
            {
              name: "chart",
              title: "Chart",
              Component: () => <span>Plugin content</span>,
            },
          ],
        },
      ),
      host,
    );
    renderWidget("@test/explicit/chart", "metric");
    expect(screen.getByText("Plugin content")).toBeInTheDocument();
    expect(screen.queryByText("Metric content")).not.toBeInTheDocument();
  });

  it("recovers a mounted widget after its renderer is registered", async () => {
    renderWidget("@test/recovery/chart");
    expect(screen.getByText("Widget renderer unavailable")).toBeInTheDocument();
    await act(async () => {
      await widgetRegistry.registerPlugin(
        definePlugin(
          { name: "@test/recovery", version: "1.0.0" },
          {
            renderers: [
              {
                name: "chart",
                title: "Chart",
                Component: () => <span>Recovered content</span>,
              },
            ],
          },
        ),
        host,
      );
    });
    expect(screen.getByText("Recovered content")).toBeInTheDocument();
    expect(screen.queryByText("Widget renderer unavailable")).not.toBeInTheDocument();
  });

  it("waits for pending registration before showing the renderer", async () => {
    let finish: () => void;
    const setupDone = new Promise<void>((resolve) => {
      finish = resolve;
    });
    const registration = widgetRegistry.registerPlugin(
      definePlugin(
        { name: "@test/pending-widget", version: "1.0.0" },
        {
          setup: () => setupDone,
          renderers: [
            {
              name: "chart",
              title: "Chart",
              Component: () => <span>Ready content</span>,
            },
          ],
        },
      ),
      host,
    );
    renderWidget("@test/pending-widget/chart");
    expect(screen.getByText("Loading renderer")).toBeInTheDocument();
    expect(screen.queryByText("Widget renderer unavailable")).not.toBeInTheDocument();
    await act(async () => {
      finish();
      await registration;
    });
    expect(screen.getByText("Ready content")).toBeInTheDocument();
  });

  it("shows a failed plugin's error while a built-in sibling stays usable", async () => {
    const registration = widgetRegistry.registerPlugin(
      definePlugin(
        { name: "@test/failed-widget", version: "1.0.0" },
        {
          setup: () => {
            throw new Error("Chart assets missing");
          },
          renderers: [{ name: "chart", title: "Chart", Component: () => null }],
        },
      ),
      host,
    );
    await expect(registration).rejects.toThrow("Chart assets missing");
    renderWidget("@test/failed-widget/chart");
    renderWidget("metric", "metric-data");
    expect(screen.getByText(/Chart assets missing/)).toBeInTheDocument();
    expect(await screen.findByText("Metric content")).toBeInTheDocument();
  });

  it("shows the required API version for an incompatible plugin", () => {
    const incompatible = {
      ...definePlugin(
        { name: "@test/incompatible-widget", version: "1.0.0" },
        {
          renderers: [{ name: "chart", title: "Chart", Component: () => null }],
        },
      ),
      apiVersion: 2,
    } as any;
    expect(() => widgetRegistry.registerPlugin(incompatible, host)).toThrow(
      "Workspace supports API 1",
    );
    renderWidget("@test/incompatible-widget/chart");
    expect(screen.getByText(/Install a compatible plugin version/)).toBeInTheDocument();
  });
});
