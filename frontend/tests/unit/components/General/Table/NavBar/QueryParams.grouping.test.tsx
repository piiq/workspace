import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Group, ParamDefT } from "~/components/types";
import { RenderParamsForRow } from "~/components/General/Table/NavBar/QueryParams";

const mocks = vi.hoisted(() => ({
  groups: [] as Group[],
  paramGroups: {} as Record<string, string>,
}));

vi.unmock("~/components/General/Table/NavBar/QueryParams");
vi.unmock("~/components/Icon");
vi.mock("~/components/Widget.context", () => ({
  useWidgetContext: () => ({
    widget: {
      id: "quote",
      external: true,
      paramGroups: mocks.paramGroups,
    },
    activeDashboardId: "dashboard",
  }),
}));
vi.mock("~/lib/state/app", () => {
  const state = () => ({
    getTabById: () => ({ data: { groups: mocks.groups } }),
    currentTabParams: {},
    currentEndpointParams: { symbols: 2 },
    updateGroup: vi.fn(),
  });
  return {
    useShallowAppStore: (selector: any) => selector(state()),
    useAppStore: {
      subscribe: (selector: any, listener: any) => {
        listener(selector(state()));
        return () => {};
      },
    },
  };
});
vi.mock("~/lib/state/sharedApp", () => ({
  useShallowSharedAppStore: (selector: any) =>
    selector({ getDashboardById: () => undefined }),
}));

const param: ParamDefT<"endpoint"> = {
  paramName: "symbol",
  label: "Symbol",
  type: "endpoint",
  optionsEndpoint: "https://fmp.test/options/symbols",
  groupById: "symbols",
  show: true,
};

function renderSymbol() {
  return render(
    <RenderParamsForRow
      rowParams={[param]}
      state={{ localParams: { symbol: "SPY" }, mainTicker: undefined }}
      updateParams={vi.fn()}
      endpointOptions={{ symbol: [] }}
      endpointParams={{ symbol: param }}
      invalidResponseRef={{ current: {} }}
    />,
  );
}

beforeEach(() => {
  mocks.groups = [];
  mocks.paramGroups = {};
});

describe("endpoint grouping with empty options", () => {
  it("renders the grouping icon beside the editable symbol", async () => {
    renderSymbol();
    expect(screen.getByDisplayValue("SPY")).toBeInTheDocument();
    const trigger = screen.getByRole("button");
    expect(trigger.querySelector("use")).toHaveAttribute(
      "href",
      expect.stringContaining("#group-icon"),
    );
    await userEvent.click(trigger);
    expect(screen.getByText("No Active Groups")).toBeInTheDocument();
  });

  it("renders the existing endpoint group indicator", () => {
    mocks.groups = [
      {
        id: "symbol-group",
        name: "Symbol",
        type: "endpointParam",
        groupById: "symbols",
        value: "SPY",
        color: "#00AAFF",
      },
    ];
    mocks.paramGroups = { symbols: "symbol-group" };
    renderSymbol();
    expect(screen.getByText("S")).toHaveStyle({ backgroundColor: "#00AAFF" });
    expect(screen.getByRole("button").querySelector("use")).toBeNull();
  });
});
