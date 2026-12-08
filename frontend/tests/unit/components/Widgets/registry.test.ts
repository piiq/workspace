import { definePlugin, type PluginHost } from "@piiq/workspace-plugin-sdk";
import { describe, expect, it } from "vitest";
import { getWidgetComponent, isTableWidget } from "~/components/Widgets";
import { createPluginApi } from "~/lib/plugins/api";

describe("widget renderer wrapping", () => {
  it("wraps built-in table renderers with shared table controls", () => {
    expect(isTableWidget("ag_grid_table")).toBe(true);
    expect(isTableWidget("ssrm_table")).toBe(true);
    expect(isTableWidget("ssrm_advanced")).toBe(true);
    expect(getWidgetComponent("@piiq/ag-enterprise/server-side-table")).toBe(getWidgetComponent("ssrm_table"));
    expect(getWidgetComponent("@piiq/ag-enterprise/advanced-server-side-table")).toBe(getWidgetComponent("ssrm_advanced"));
    expect(isTableWidget("metric")).toBe(false);
  });

  it("leaves plugin tables responsible for their own table controls", async () => {
    const Component = () => null;
    const api = createPluginApi({} as PluginHost);
    const plugin = definePlugin(
      { name: "@example/table-renderers", version: "1.0.0" },
      {
        renderers: [
          { name: "perspective", title: "Perspective", kind: "table", Component },
        ],
      },
    );
    await api.registerPlugin(plugin);
    expect(getWidgetComponent("@example/table-renderers/perspective")).toBe(Component);
    expect(isTableWidget("@example/table-renderers/perspective")).toBe(false);
  });
});
