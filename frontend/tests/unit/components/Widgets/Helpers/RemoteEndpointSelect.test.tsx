import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ParamDefT } from "~/components/types";
import {
  getRemoteParamMultiSelect,
  RemoteEndpointSelect,
} from "~/components/Widgets/Helpers/RemoteEndpointSelect";
import { ParamDefSchema } from "~/lib/types/app";

const mocks = vi.hoisted(() => ({ widgets: [] as any[], bindings: [] as any[] }));
vi.mock("~/components/Widget.context", () => ({
  useWidgetContext: () => ({
    widget: { endpoint: { headers: {} } },
    activeDashboardId: "dashboard",
    isShared: false,
  }),
}));
vi.mock("~/lib/state/app", () => ({
  useShallowAppStore: (selector: any) =>
    selector({ getTabById: () => ({ data: { widgets: mocks.widgets } }) }),
}));
vi.mock("~/lib/state/sharedApp", () => ({
  useShallowSharedAppStore: (selector: any) =>
    selector({ getDashboardById: () => undefined }),
}));
vi.mock("~/components/Widgets/Helpers/useParamGroupBindings", () => ({
  useParamGroupBindings: () => ({ bindings: mocks.bindings }),
}));

const param: ParamDefT<"endpoint"> = {
  paramName: "symbol",
  label: "Symbol",
  type: "endpoint",
  optionsEndpoint: "http://fmp.test/options/symbols",
  searchParam: "query",
  allowCustom: true,
  groupById: "symbols",
  multiSelect: false,
};
const response = (options: object[]) =>
  ({ ok: true, json: async () => options }) as Response;
const onChange = vi.fn();

function mount(
  definition = param,
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } }),
) {
  function Control() {
    const [value, setValue] = useState("AAPL");
    return (
      <RemoteEndpointSelect
        param={definition}
        value={value}
        currentParams={{ symbol: value }}
        onChange={(next) => {
          onChange(next);
          setValue(next);
        }}
      />
    );
  }
  return {
    ...render(
      <QueryClientProvider client={client}>
        <Control />
      </QueryClientProvider>,
    ),
    client,
  };
}

async function open() {
  await userEvent.click(screen.getByRole("button", { name: "Symbol" }));
  return screen.getByRole("textbox", { name: "Search Symbol" });
}

beforeEach(() => {
  mocks.widgets = [];
  mocks.bindings = [];
  onChange.mockReset();
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValue(
        response([{ label: "MSFT — Microsoft (NASDAQ)", value: "MSFT" }]),
      ),
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("remote endpoint selection", () => {
  it("preserves remote search metadata through the widget schema", () => {
    expect(ParamDefSchema.parse(param)).toMatchObject({
      searchParam: "query",
      allowCustom: true,
    });
  });

  it("opens immediately and makes no request for empty or short searches", async () => {
    mount();
    const input = await open();
    expect(input).toHaveFocus();
    fireEvent.change(input, { target: { value: "M" } });
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(fetch).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Remove AAPL" })).toBeInTheDocument();
  });

  it("debounces typing and sends the configured search parameter", async () => {
    vi.useFakeTimers();
    mount();
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    await user.click(screen.getByRole("button", { name: "Symbol" }));
    const input = screen.getByRole("textbox", { name: "Search Symbol" });
    fireEvent.change(input, { target: { value: "MS" } });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(150);
    });
    fireEvent.change(input, { target: { value: "MSF" } });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(249);
    });
    expect(fetch).not.toHaveBeenCalled();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
    });
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(
      new URL(vi.mocked(fetch).mock.calls[0][0] as string).searchParams.get("query"),
    ).toBe("MSF");
  });

  it("retains the selection while searching and selects a result", async () => {
    mount();
    fireEvent.change(await open(), { target: { value: "MSF" } });
    expect(screen.getByRole("button", { name: "Remove AAPL" })).toBeInTheDocument();
    await userEvent.click(await screen.findByRole("menuitem", { name: /Microsoft/ }));
    expect(onChange).toHaveBeenCalledWith("MSFT");
    expect(screen.getByRole("button", { name: "Symbol" })).toHaveTextContent("MSFT");
  });

  it("keeps keyboard entry available after multiselect selection and removal", async () => {
    mount({ ...param, multiSelect: true });
    const input = await open();
    await userEvent.type(input, "MSF");
    await userEvent.click(await screen.findByRole("menuitem", { name: /Microsoft/ }));
    expect(onChange).toHaveBeenLastCalledWith("AAPL,MSFT");
    await waitFor(() => expect(input).toHaveFocus());
    await userEvent.keyboard("NVDA");
    expect(input).toHaveValue("NVDA");

    await userEvent.click(screen.getByRole("button", { name: "Remove AAPL" }));
    expect(onChange).toHaveBeenLastCalledWith("MSFT");
    await waitFor(() => expect(input).toHaveFocus());
    await userEvent.keyboard("TSLA");
    expect(input).toHaveValue("TSLA");
  });

  it("reuses a cached search when the dropdown is reopened", async () => {
    mount();
    fireEvent.change(await open(), { target: { value: "MSF" } });
    await screen.findByRole("menuitem", { name: /Microsoft/ });
    fireEvent.keyDown(screen.getByRole("textbox"), { key: "Escape" });
    fireEvent.change(await open(), { target: { value: "MSF" } });
    await screen.findByRole("menuitem", { name: /Microsoft/ });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("discards stale responses while preserving the selected value", async () => {
    let completeFirst: (value: Response) => void;
    vi.mocked(fetch).mockImplementationOnce(
      () =>
        new Promise<Response>((resolve) => {
          completeFirst = resolve;
        }),
    );
    mount();
    const input = await open();
    fireEvent.change(input, { target: { value: "GO" } });
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
    fireEvent.change(input, { target: { value: "MSF" } });
    await screen.findByRole("menuitem", { name: /Microsoft/ });
    await act(async () =>
      completeFirst(response([{ label: "GOOG — Alphabet", value: "GOOG" }])),
    );
    expect(
      screen.queryByRole("menuitem", { name: /Alphabet/ }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Remove AAPL" })).toBeInTheDocument();
  });

  it("allows direct entry and serializes multiselect paste as comma-separated values", async () => {
    mount({ ...param, multiSelect: true });
    const input = await open();
    fireEvent.paste(input, { clipboardData: { getData: () => "MSFT, NVDA,MSFT" } });
    expect(onChange).toHaveBeenLastCalledWith("AAPL,MSFT,NVDA");
    fireEvent.change(input, { target: { value: "TSLA" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(onChange).toHaveBeenLastCalledWith("AAPL,MSFT,NVDA,TSLA");
  });

  it("rejects comma-separated paste for single-symbol fields without changing selection", async () => {
    mount();
    fireEvent.paste(await open(), { clipboardData: { getData: () => "MSFT,NVDA" } });
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByRole("status")).toHaveTextContent("Choose one value");
    expect(screen.getByRole("button", { name: "Remove AAPL" })).toBeInTheDocument();
  });

  it("retains direct entry when a search fails", async () => {
    vi.mocked(fetch).mockResolvedValue({
      ok: false,
      json: async () => {
        throw new Error("Non-JSON response");
      },
    } as unknown as Response);
    mount();
    const input = await open();
    fireEvent.change(input, { target: { value: "MSFT" } });
    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent("Search unavailable"),
    );
    fireEvent.keyDown(input, { key: "Enter" });
    expect(onChange).toHaveBeenCalledWith("MSFT");
  });

  it("shows actionable backend error details and preserves the selection", async () => {
    vi.mocked(fetch).mockResolvedValue({
      ok: false,
      json: async () => ({
        detail: "FMP request limit reached. Retry after 60 seconds.",
      }),
    } as Response);
    mount();
    fireEvent.change(await open(), { target: { value: "MSFT" } });
    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent("Retry after 60 seconds"),
    );
    expect(screen.getByRole("button", { name: "Remove AAPL" })).toBeInTheDocument();
    expect(onChange).not.toHaveBeenCalled();
  });

  it("restricts a grouped multi-select when a linked widget needs one symbol", async () => {
    mocks.bindings = [["symbol", { id: "group" }]];
    mocks.widgets = [
      { params: [{ ...param, multiSelect: false }], paramGroups: { symbols: "group" } },
    ];
    mount({ ...param, multiSelect: true });
    fireEvent.paste(await open(), { clipboardData: { getData: () => "MSFT,NVDA" } });
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByRole("status")).toHaveTextContent(
      "linked widget accepts one value",
    );
  });

  it("allows multiple values when every linked member supports them", () => {
    const definition = { ...param, multiSelect: true };
    expect(
      getRemoteParamMultiSelect(definition, "group", [
        { params: [definition], paramGroups: { symbols: "group" } },
      ]),
    ).toBe(true);
    expect(
      getRemoteParamMultiSelect(definition, "group", [
        { params: [param], paramGroups: { symbols: "other" } },
      ]),
    ).toBe(true);
  });
});
