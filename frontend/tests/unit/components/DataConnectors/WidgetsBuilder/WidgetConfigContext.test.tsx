import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import {
  useWidgetConfigStore,
  WidgetConfigProvider,
} from "~/components/DataConnectors/WidgetsBuilder/WidgetConfigContext";
import { specificationSchema } from "~/utils/zodForms";

describe("Widget Builder remote parameters", () => {
  it("preserves remote search and dependencies through JSON import, preview, and export", () => {
    const param = {
      paramName: "symbol",
      type: "endpoint",
      optionsEndpoint: "/options/symbols",
      searchParam: "query",
      allowCustom: true,
      multiSelect: true,
      multiple: false,
      optionsParams: { exchange: "$exchange" },
    };
    const widget = {
      name: "Quotes",
      description: "Company quotes",
      type: "table",
      endpoint: "/quotes",
      params: [param],
    };
    const { result } = renderHook(() => useWidgetConfigStore(), {
      wrapper: WidgetConfigProvider,
    });
    act(() =>
      result.current
        .getState()
        .updateConfigFromJson(JSON.stringify({ quotes: widget })),
    );
    expect(result.current.getState().getPreviewWidget().params[0]).toMatchObject(param);
    act(() => result.current.getState().updateJsonFromConfig());
    const exported = JSON.parse(result.current.getState().formState.jsonValue);
    expect(specificationSchema.parse(exported).quotes.params[0]).toMatchObject(param);
  });
});
