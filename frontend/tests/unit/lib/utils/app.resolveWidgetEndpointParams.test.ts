import { afterEach, describe, expect, it, vi } from "vitest";
import type { ParamDefT, WidgetT } from "~/components/types";
import { resolveWidgetEndpointParams } from "~/lib/utils/app";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("resolveWidgetEndpointParams", () => {
  it("clears dependent choices without a parse error for a 204 response", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(null, { status: 204 })),
    );
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const year: ParamDefT<"endpoint"> = {
      paramName: "year",
      type: "endpoint",
      optionsEndpoint: "https://backend.test/transcript_years",
      optionsParams: { symbol: "$symbol" },
    };
    try {
      const resolved = await resolveWidgetEndpointParams(
        { params: [year] } as WidgetT,
        [year],
        { symbol: "SPY", year: 2025 },
        () => true,
      );
      expect(resolved).toEqual({ year: "" });
      expect(fetch).toHaveBeenCalledTimes(1);
      expect(fetch).toHaveBeenCalledWith(
        "https://backend.test/transcript_years?symbol=SPY",
        { headers: {} },
      );
      expect(error).not.toHaveBeenCalled();
    } finally {
      error.mockRestore();
    }
  });

  it.each([
    { candidate: ["AAPL", "SBER"], expected: ["AAPL"] },
    { candidate: ["AAPL", "MSFT"], expected: ["AAPL", "MSFT"] },
    { candidate: ["SBER"], expected: ["MSFT"] },
  ])("restores valid multi-select choices from $candidate", async ({
    candidate,
    expected,
  }) => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify([
            { label: "Apple", value: "AAPL" },
            { label: "Microsoft", value: "MSFT", selected: true },
          ]),
        ),
      ),
    );
    const symbol: ParamDefT<"endpoint"> = {
      paramName: "symbol",
      type: "endpoint",
      multiSelect: true,
      optionsEndpoint: "https://backend.test/symbols",
      optionsParams: { security_board: "$security_board" },
    };
    const widget = {
      params: [symbol],
      endpoint: { url: "https://backend.test/quote", method: "GET" },
    } as WidgetT;

    const resolved = await resolveWidgetEndpointParams(
      widget,
      [symbol],
      { security_board: "XNAS", symbol: candidate },
      () => true,
    );

    expect(fetch).toHaveBeenCalledWith(
      "https://backend.test/symbols?security_board=XNAS",
      { headers: {} },
    );
    expect(resolved).toEqual({ symbol: expected });
  });
});
