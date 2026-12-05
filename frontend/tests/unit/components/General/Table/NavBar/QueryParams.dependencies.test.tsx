import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createContext, useCallback, useEffect, useRef, useState } from "react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useWidgetParamsPositions } from "~/components/General/Table/NavBar/QueryParams";
import { WidgetComponent } from "~/components/Widget";
import { useWidgetContext, WidgetContext } from "~/components/Widget.context";
import type { NewWidgetT, WidgetT } from "~/components/types";
import { useAppStore } from "~/lib/state/app";
import { triggerCustomEvent } from "~/lib/utils";

vi.unmock("~/components/General/Table/NavBar/QueryParams");
vi.mock("~/components/DraggableCard", () => ({ default: Card }));
vi.mock("~/components/Widgets/Metric", () => ({ default: Quote }));
vi.mock("~/components/Widgets/Helpers/GroupDropdown", () => ({
  GroupDropdownAnchorContext: createContext(null),
  default: ({ children }: any) => <div>{children}</div>,
}));
vi.mock("@tanstack/react-virtual", () => ({
  useVirtualizer: ({ count }: { count: number }) => ({
    getVirtualItems: () =>
      Array.from({ length: count }, (_, index) => ({
        index,
        key: index,
        start: index * 28,
      })),
    getTotalSize: () => count * 28,
    measureElement: () => {},
  }),
}));

function Card({ children, elementRightNextToTitle, elementBelowNavbar }: any) {
  const { widget } = useWidgetContext();
  return (
    <section>
      {elementRightNextToTitle}
      {elementBelowNavbar}
      {widget.runButton && (
        <button onClick={() => triggerCustomEvent(`runParams-${widget.id}`)}>
          Run
        </button>
      )}
      {children}
    </section>
  );
}

function Quote() {
  const { widget } = useWidgetContext();
  const { renderRow0Params, renderBelowNavbarRows } = useWidgetParamsPositions();
  const { security_board, symbol } = widget.storage.params;
  useEffect(() => {
    void fetch(
      `https://finam.test/quote?security_board=${security_board}&symbol=${symbol}`,
    );
  }, [security_board, symbol, widget.refreshQuery]);
  return (
    <Card
      elementRightNextToTitle={renderRow0Params}
      elementBelowNavbar={renderBelowNavbarRows}
    >
      Quote data
    </Card>
  );
}

function Harness({
  manual = false,
  optionalSymbol = false,
}: {
  manual?: boolean;
  optionalSymbol?: boolean;
}) {
  const [widget, setWidget] = useState<WidgetT>(
    () =>
      ({
        id: "standalone-quote",
        widgetId: "standalone-quote",
        type: "metric",
        name: "Finam quote",
        external: true,
        connectionType: "advanced-backend",
        runButton: manual,
        endpoint: { url: "https://finam.test/quote", method: "GET" },
        params: [
          {
            paramName: "security_board",
            label: "Exchange",
            type: "endpoint",
            optional: false,
            value: "MISX",
            optionsEndpoint: "https://finam.test/exchanges",
          },
          {
            paramName: "symbol",
            label: "Symbol",
            type: "endpoint",
            optional: optionalSymbol,
            value: "YDEX",
            optionsEndpoint: "https://finam.test/asset_options",
            optionsParams: { security_board: "$security_board" },
          },
        ],
        data: {},
        storage: { params: { security_board: "MISX", symbol: "YDEX" } },
        paramGroups: {},
      }) as WidgetT,
  );
  const widgetRef = useRef(widget);
  widgetRef.current = widget;
  const getWidget = useCallback(() => widgetRef.current, []);
  const updateWidget = useCallback((update: NewWidgetT) => {
    setWidget((previous) =>
      typeof update === "function"
        ? (update(previous) as WidgetT)
        : (update as WidgetT),
    );
  }, []);
  return (
    <WidgetContext.Provider
      value={{
        widget,
        widgetRef,
        getWidget,
        updateWidget,
        widgetFromJSON: widget,
        activeDashboardId: "ungrouped",
        isShared: false,
        isPreview: false,
        uuid: widget.id,
      }}
    >
      <output data-testid="parameters">{JSON.stringify(widget.storage.params)}</output>
      <WidgetComponent />
    </WidgetContext.Provider>
  );
}

type Option = { label: string; value: string; selected?: boolean };
const exchanges: Option[] = [
  { label: "Moscow", value: "MISX" },
  { label: "Nasdaq Capital", value: "XNCM" },
  { label: "Nasdaq Global", value: "XNGS" },
];
let quoteRequests: { security_board: string; symbol: string }[];
let symbolOptions: Map<string, () => Promise<Option[]>>;
let queryClient: QueryClient;

function deferredOptions() {
  let resolve!: (options: Option[]) => void;
  const promise = new Promise<Option[]>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

function parameters() {
  return JSON.parse(screen.getByTestId("parameters").textContent!) as {
    security_board: string;
    symbol: string;
  };
}

async function choose(currentLabel: string, optionLabel: string) {
  const user = userEvent.setup();
  await user.click(await screen.findByRole("button", { name: currentLabel }));
  let applied = false;
  window.addEventListener(
    "staleParams-standalone-quote",
    () => {
      applied = true;
    },
    { once: true },
  );
  await user.click(await screen.findByText(optionLabel, { exact: true }));
  await waitFor(() => expect(applied).toBe(true));
}

function renderQuote(manual = false, optionalSymbol = false) {
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <Harness manual={manual} optionalSymbol={optionalSymbol} />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  useAppStore.setState({ items: {}, pendingEndpointGroups: {} });
  quoteRequests = [];
  symbolOptions = new Map([
    ["MISX", async () => [{ label: "Yandex", value: "YDEX" }]],
    ["XNCM", async () => [{ label: "ATA Creativity", value: "AACG" }]],
    ["XNGS", async () => [{ label: "Nvidia", value: "NVDA" }]],
  ]);
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string | URL | Request) => {
      const url = new URL(input instanceof Request ? input.url : input.toString());
      let response: unknown = [];
      if (url.pathname === "/exchanges") response = exchanges;
      if (url.pathname === "/asset_options")
        response = await symbolOptions.get(url.searchParams.get("security_board")!)!();
      if (url.pathname === "/quote") {
        quoteRequests.push({
          security_board: url.searchParams.get("security_board")!,
          symbol: url.searchParams.get("symbol")!,
        });
      }
      return new Response(JSON.stringify(response), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }),
  );
});

afterEach(() => {
  queryClient.clear();
  vi.unstubAllGlobals();
});

describe("ungrouped dependent endpoint controls", () => {
  it("clears an invalid ticker before the new exchange can request data and resumes after choosing a ticker", async () => {
    const delayed = deferredOptions();
    symbolOptions.set("XNCM", () => delayed.promise);
    renderQuote();
    await screen.findByRole("button", { name: "Yandex" });
    await choose("Moscow", "Nasdaq Capital");
    await waitFor(() => expect(parameters().security_board).toBe("XNCM"));
    expect(parameters().symbol).toBe("");
    expect(quoteRequests).toEqual([{ security_board: "MISX", symbol: "YDEX" }]);
    await act(async () =>
      delayed.resolve([{ label: "ATA Creativity", value: "AACG" }]),
    );
    await screen.findByText("Choose Symbol");
    await choose("Symbol", "ATA Creativity");
    await waitFor(() =>
      expect(quoteRequests.at(-1)).toEqual({ security_board: "XNCM", symbol: "AACG" }),
    );
    expect(quoteRequests).toHaveLength(2);
  });

  it("restores the previous ticker after confirming it is valid on the new exchange", async () => {
    const delayed = deferredOptions();
    symbolOptions.set("XNCM", () => delayed.promise);
    renderQuote();
    await screen.findByRole("button", { name: "Yandex" });
    await choose("Moscow", "Nasdaq Capital");
    await waitFor(() => expect(parameters().symbol).toBe(""));
    expect(quoteRequests).toHaveLength(1);
    await act(async () => delayed.resolve([{ label: "Yandex", value: "YDEX" }]));
    await waitFor(() =>
      expect(quoteRequests.at(-1)).toEqual({ security_board: "XNCM", symbol: "YDEX" }),
    );
    expect(quoteRequests).toHaveLength(2);
  });

  it("uses an explicitly selected option when the previous ticker is unavailable", async () => {
    symbolOptions.set("XNCM", async () => [
      { label: "First listing", value: "FIRST" },
      { label: "ATA Creativity", value: "AACG", selected: true },
    ]);
    renderQuote();
    await screen.findByRole("button", { name: "Yandex" });
    await choose("Moscow", "Nasdaq Capital");
    await waitFor(() =>
      expect(quoteRequests.at(-1)).toEqual({ security_board: "XNCM", symbol: "AACG" }),
    );
    expect(quoteRequests).toHaveLength(2);
  });

  it("ignores an earlier exchange response after a newer ticker is selected", async () => {
    const delayed = deferredOptions();
    symbolOptions.set("XNCM", () => delayed.promise);
    renderQuote();
    await screen.findByRole("button", { name: "Yandex" });
    await choose("Moscow", "Nasdaq Capital");
    await waitFor(() => expect(parameters().security_board).toBe("XNCM"));
    await choose("Nasdaq Capital", "Nasdaq Global");
    await waitFor(() => expect(parameters().security_board).toBe("XNGS"));
    await screen.findByText("Choose Symbol");
    await choose("Symbol", "Nvidia");
    await waitFor(() => expect(parameters().symbol).toBe("NVDA"));
    await act(async () =>
      delayed.resolve([{ label: "ATA Creativity", value: "AACG", selected: true }]),
    );
    expect(parameters()).toEqual({ security_board: "XNGS", symbol: "NVDA" });
    expect(quoteRequests).toEqual([
      { security_board: "MISX", symbol: "YDEX" },
      { security_board: "XNGS", symbol: "NVDA" },
    ]);
  });

  it("validates the dependent ticker before executing a manual exchange change", async () => {
    renderQuote(true);
    await screen.findByRole("button", { name: "Yandex" });
    await choose("Moscow", "Nasdaq Capital");
    await screen.findByRole("button", { name: "Symbol" });
    expect(parameters()).toEqual({ security_board: "MISX", symbol: "YDEX" });
    await userEvent.click(screen.getByRole("button", { name: "Run" }));
    await waitFor(() =>
      expect(parameters()).toEqual({ security_board: "XNCM", symbol: "" }),
    );
    expect(quoteRequests).toEqual([{ security_board: "MISX", symbol: "YDEX" }]);
    await choose("Symbol", "ATA Creativity");
    await userEvent.click(screen.getByRole("button", { name: "Run" }));
    await waitFor(() =>
      expect(quoteRequests.at(-1)).toEqual({ security_board: "XNCM", symbol: "AACG" }),
    );
  });

  it("keeps an optional invalid ticker cleared on subsequent manual runs", async () => {
    renderQuote(true, true);
    await screen.findByRole("button", { name: "Yandex" });
    await choose("Moscow", "Nasdaq Capital");
    await screen.findByRole("button", { name: "Symbol" });
    await userEvent.click(screen.getByRole("button", { name: "Run" }));
    await waitFor(() =>
      expect(quoteRequests.at(-1)).toEqual({ security_board: "XNCM", symbol: "" }),
    );
    expect(screen.queryByText("Choose Symbol")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Run" }));
    await waitFor(() =>
      expect(parameters()).toEqual({ security_board: "XNCM", symbol: "" }),
    );
    expect(quoteRequests).toEqual([
      { security_board: "MISX", symbol: "YDEX" },
      { security_board: "XNCM", symbol: "" },
      { security_board: "XNCM", symbol: "" },
    ]);
  });

  it("keeps manual draft edits when an earlier Run finishes validating its ticker", async () => {
    const delayed = deferredOptions();
    symbolOptions.set("XNCM", () => delayed.promise);
    renderQuote(true);
    await screen.findByRole("button", { name: "Yandex" });
    await choose("Moscow", "Nasdaq Capital");
    await userEvent.click(screen.getByRole("button", { name: "Run" }));
    await waitFor(() =>
      expect(parameters()).toEqual({ security_board: "XNCM", symbol: "" }),
    );

    await choose("Nasdaq Capital", "Nasdaq Global");
    await choose("Symbol", "Nvidia");
    await act(async () => delayed.resolve([{ label: "Yandex", value: "YDEX" }]));
    expect(parameters()).toEqual({ security_board: "XNCM", symbol: "" });
    expect(screen.getByRole("button", { name: "Nasdaq Global" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Nvidia" })).toBeVisible();
    expect(quoteRequests).toEqual([{ security_board: "MISX", symbol: "YDEX" }]);

    await userEvent.click(screen.getByRole("button", { name: "Run" }));
    await waitFor(() =>
      expect(quoteRequests.at(-1)).toEqual({ security_board: "XNGS", symbol: "NVDA" }),
    );
  });
});
