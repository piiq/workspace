import {
  definePlugin,
  type PluginHost,
  type PluginDefinition,
} from "@piiq/workspace-plugin-sdk";
import { describe, expect, it, vi } from "vitest";
import { createPluginApi } from "~/lib/plugins/api";
import { PluginRegistry } from "~/lib/plugins/registry";
import { RENDERER_BINDINGS } from "~/lib/plugins/rendererBindings";

const Component = () => null;
const plugin = (name = "@example/chart") =>
  definePlugin(
    { name, version: "1.0.0" },
    {
      renderers: [
        { name: "chart", title: "Chart", Component, capabilities: ["refresh"] },
      ],
    },
  );

function setup() {
  const registry = new PluginRegistry();
  const host = {} as PluginHost;
  return { registry, host, api: createPluginApi(host, registry) };
}

describe("plugin registry", () => {
  it("resolves table through the registered Perspective renderer", () => {
    const { registry } = setup();
    registry.registerBuiltins([{ id: "ag_grid_table", title: "Table", Component }]);
    expect(registry.getRendererState("table")).toMatchObject({
      status: "ready",
      renderer: { id: "ag_grid_table", Component },
    });
  });

  it.each(
    Object.entries(RENDERER_BINDINGS).filter(([, boundId]) => boundId.startsWith("@")),
  )("keeps the fixed binding for %s when its plugin is absent or installed", async (id, boundId) => {
    const { registry, api } = setup();
    const packageId = boundId.slice(0, boundId.lastIndexOf("/"));
    const name = boundId.slice(boundId.lastIndexOf("/") + 1);
    expect(registry.getRendererState(id)).toMatchObject({
      status: "unavailable",
      message: expect.stringContaining(packageId),
    });
    await api.registerPlugin(
      definePlugin(
        { name: packageId, version: "1.0.0" },
        {
          renderers: [{ name, title: name, Component }],
        },
      ),
    );
    expect(registry.getRendererState(id)).toMatchObject({
      status: "ready",
      renderer: { id: boundId, Component },
    });
  });

  it("uses an existing built-in registration for a bound ID", () => {
    const { registry } = setup();
    registry.registerBuiltins([{ id: "charting", title: "Charting", Component }]);
    expect(registry.getRendererState("charting")).toMatchObject({
      status: "ready",
      renderer: { id: "charting", Component },
    });
  });

  it("reports incompatible API versions on affected renderers", () => {
    const { registry, api } = setup();
    registry.registerBuiltins([{ id: "clock", title: "Clock", Component }]);
    const incompatible = { ...plugin(), apiVersion: 2 } as unknown as ReturnType<
      typeof plugin
    >;
    expect(() => api.registerPlugin(incompatible)).toThrow("Workspace supports API 1");
    expect(registry.getRendererState("@example/chart/chart")).toMatchObject({
      status: "failed",
      message: expect.stringContaining("Install a compatible plugin version"),
    });
    expect(registry.getRendererState("clock").status).toBe("ready");
  });
  it("reports a missing component on affected renderers", () => {
    const { registry, api } = setup();
    registry.registerBuiltins([{ id: "clock", title: "Clock", Component }]);
    const definition = plugin();
    definition.renderers[0].Component = undefined as any;
    expect(() => api.registerPlugin(definition)).toThrow("Renderer has no component");
    expect(registry.getRendererState("@example/chart/chart")).toMatchObject({
      status: "failed",
      message: expect.stringContaining("Renderer has no component"),
    });
    expect(registry.getRendererState("clock").status).toBe("ready");
  });

  it("preserves core IDs and uses qualified IDs for plugins", async () => {
    const { registry, api } = setup();
    registry.registerBuiltins([
      {
        id: "ag_grid_table",
        title: "Table",
        Component,
        kind: "table",
        wrapper: "table",
      },
    ]);
    await api.registerPlugin(plugin());
    expect(registry.getRendererState("ag_grid_table")).toMatchObject({
      status: "ready",
      renderer: { kind: "table", wrapper: "table", Component },
    });
    expect(registry.getRendererState("@example/chart/chart")).toMatchObject({
      status: "ready",
      renderer: { pluginId: "@example/chart", capabilities: ["refresh"], Component },
    });
    expect(registry.getRendererState("chart").status).toBe("unavailable");
  });

  it("allows the same local renderer name in separate plugins", async () => {
    const { registry, api } = setup();
    await api.registerPlugin(plugin("@example/first"));
    await api.registerPlugin(plugin("@example/second"));
    expect(registry.getRenderers().map((renderer) => renderer.id)).toEqual([
      "@example/first/chart",
      "@example/second/chart",
    ]);
  });

  it("rejects a plugin selected through both loaders, including pending registration", async () => {
    const { registry, host, api } = setup();
    const runtimeApi = createPluginApi(host, registry);
    const pending = api.registerPlugin(plugin());
    expect(() => runtimeApi.registerPlugin(plugin())).toThrow(
      "Plugin already registered",
    );
    await pending;
    expect(() => runtimeApi.registerPlugin(plugin())).toThrow(
      "Plugin already registered",
    );
  });

  it("rejects renderer collisions without partially publishing a core batch", () => {
    const { registry } = setup();
    registry.registerBuiltins([{ id: "clock", title: "Clock", Component }]);
    expect(() =>
      registry.registerBuiltins([
        { id: "new", title: "New", Component },
        { id: "clock", title: "Clock", Component },
      ]),
    ).toThrow("Renderer already registered");
    expect(registry.getRendererState("new").status).toBe("unavailable");
  });

  it("waits for asynchronous setup before exposing a renderer", async () => {
    const { registry, host, api } = setup();
    let finishSetup: () => void;
    const setupDone = new Promise<void>((resolve) => {
      finishSetup = resolve;
    });
    const initialized = vi.fn();
    const definition: PluginDefinition = plugin();
    definition.setup = vi.fn(async (bindings) => {
      expect(bindings).toBe(host);
      await setupDone;
      expect(registry.getRendererState("@example/chart/chart").status).toBe("pending");
      initialized();
    });
    const changed = vi.fn(),
      unsubscribe = registry.subscribe(changed);
    const pending = api.registerPlugin(definition),
      resolved = registry.resolveRenderer("@example/chart/chart");
    expect(registry.getRendererState("@example/chart/chart").status).toBe("pending");
    expect(registry.getRenderers()).toHaveLength(0);
    expect(initialized).not.toHaveBeenCalled();
    finishSetup();
    await pending;
    expect(initialized).toHaveBeenCalledOnce();
    expect((await resolved).status).toBe("ready");
    expect(changed).toHaveBeenCalledTimes(2);
    unsubscribe();
  });

  it("reports failed setup on affected renderers and preserves unrelated widgets", async () => {
    const { registry, api } = setup();
    registry.registerBuiltins([{ id: "clock", title: "Clock", Component }]);
    const definition = plugin();
    definition.setup = () => {
      throw new Error("Library assets are missing");
    };
    const registration = api.registerPlugin(definition);
    const resolved = registry.resolveRenderer("@example/chart/chart");
    await expect(registration).rejects.toThrow("Library assets are missing");
    expect(await resolved).toMatchObject({
      status: "failed",
      message: expect.stringContaining("Library assets are missing"),
    });
    expect(registry.getRendererState("clock").status).toBe("ready");
    expect(registry.getRenderers()).toHaveLength(1);
  });

  it("gives an actionable diagnostic for an absent plugin", () => {
    const { registry } = setup();
    expect(registry.getRendererState("@example/chart/chart")).toEqual({
      status: "unavailable",
      message:
        "Renderer @example/chart/chart is unavailable. Install a compatible @example/chart plugin and reload Workspace.",
    });
  });
});
