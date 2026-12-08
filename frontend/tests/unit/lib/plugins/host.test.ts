import { act, renderHook } from "@testing-library/react";
import { useState } from "react";
import { createPortal } from "react-dom";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { pluginApi, pluginHost } from "~/lib/plugins/host";
import { useThemeStore } from "~/lib/state/theme";

const originalTheme = useThemeStore.getState().theme;
afterEach(() => useThemeStore.setState({ theme: originalTheme }));

describe("plugin host bindings", () => {
  it("shares application React, ReactDOM, and generic widget UI", () => {
    expect(pluginApi.host).toBe(pluginHost);
    expect(pluginHost.react.useState).toBe(useState);
    expect(pluginHost.reactDom.createPortal).toBe(createPortal);
    expect(pluginHost.reactDomClient.createRoot).toBe(createRoot);
    expect(pluginHost.ui.Button).toBeDefined();
    expect(pluginHost.ui.RawDataTable).toBeDefined();
    expect(pluginHost).not.toHaveProperty("agGrid");
  });

  it("updates plugin consumers when the application theme changes", () => {
    useThemeStore.setState({ theme: "dark" });
    const { result } = renderHook(() => pluginHost.useTheme());
    expect(result.current).toBe("dark");
    act(() => useThemeStore.setState({ theme: "light" }));
    expect(result.current).toBe("light");
  });

  it("provides renderer-independent widget hooks", () => {
    for (const hook of [
      pluginHost.useWidgetContext,
      pluginHost.useWidgetData,
      pluginHost.useChartData,
      pluginHost.useWidgetDataExport,
      pluginHost.useWidgetLifecycle,
    ])
      expect(hook).toBeTypeOf("function");
  });
});
