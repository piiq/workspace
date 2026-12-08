import { beforeEach, describe, expect, it, vi } from "vitest";
const store = vi.hoisted(() => ({
  state: { light: { tableTheme: null as any }, dark: { tableTheme: null as any } },
  listeners: new Set<() => void>(),
}));
import {
  applyTableTheme,
  defaultTheme,
  inheritTableTheme,
  observeSavedTableTheme,
  registerTableThemeStore,
  savedTableTheme,
  tableThemeForElement,
} from "~/lib/table/theme";
beforeEach(() => {
  document.body.replaceChildren();
  document.documentElement.className = "dark";
  delete document.documentElement.dataset.theme;
  store.state.dark.tableTheme = null;
  store.state.light.tableTheme = null;
  store.listeners.clear();
  registerTableThemeStore({
    getState: () => store.state,
    subscribe: (listener) => {
      store.listeners.add(listener);
      return () => store.listeners.delete(listener);
    },
  });
});
describe("Perspective table themes", () => {
  it("initializes a mode with no saved entry and caches its default theme", () => {
    registerTableThemeStore({ getState: () => ({}), subscribe: () => () => {} });
    const theme = savedTableTheme("dark");
    expect(theme.mode).toBe("dark");
    expect(theme.params.fontSize).toBe(12);
    expect(savedTableTheme("dark")).toBe(theme);
  });
  it("applies saved parameter expressions, fonts, borders and icons without a grid runtime", () => {
    const host = document.createElement("div");
    document.body.append(host);
    const theme = defaultTheme("dark");
    theme.iconSet = "iconSetMaterial";
    Object.assign(theme.params, {
      fontFamily: "Arial",
      fontSize: 18,
      spacing: 4,
      cellTextColor: "#ff6600",
      rowBorder: { width: 2, color: "#abcdef" },
      borderColor: { ref: "accentColor", mix: 0.4 },
    });
    host.style.setProperty("--table-spacing", "9px");
    const dispose = applyTableTheme(host, theme);
    expect(host.style.getPropertyValue("--table-font-family")).toBe("Arial");
    expect(host.style.getPropertyValue("--table-font-size")).toBe("18px");
    expect(host.style.getPropertyValue("--table-spacing")).toBe("4px");
    expect(host.style.getPropertyValue("--table-row-border")).toBe("solid 2px #abcdef");
    expect(host.style.getPropertyValue("--table-border-color")).toContain(
      "var(--table-accent-color) 40%",
    );
    expect(host.style.getPropertyValue("--table-row-height")).toContain(
      "var(--table-row-vertical-padding-scale)",
    );
    expect(host.dataset.tableIconSet).toBe("iconSetMaterial");
    expect(
      host.style.getPropertyValue("--table-checkbox-checked-shape-image"),
    ).toContain("data:image/svg+xml");
    dispose();
    expect(host.style.getPropertyValue("--table-spacing")).toBe("9px");
    expect(host.classList.contains("workspace-table-theme")).toBe(false);
  });
  it("inherits an unsaved preview theme into a popup and restores the popup on disposal", () => {
    const root = document.createElement("div"),
      child = document.createElement("div"),
      popup = document.createElement("div");
    root.append(child);
    document.body.append(root, popup);
    const theme = defaultTheme("light");
    theme.params.accentColor = "#ff0000";
    const remove = applyTableTheme(root, theme),
      uninherit = inheritTableTheme(popup, child);
    expect(tableThemeForElement(popup)).toBe(theme);
    expect(popup.style.getPropertyValue("--table-accent-color")).toBe("#ff0000");
    expect(popup.dataset.tableTheme).toBe("light");
    uninherit();
    expect(popup.style.getPropertyValue("--table-accent-color")).toBe("");
    remove();
  });
  it("updates live tables when the selected mode or saved theme changes", async () => {
    const host = document.createElement("div");
    document.body.append(host);
    const dispose = observeSavedTableTheme(host);
    expect(host.dataset.tableTheme).toBe("dark");
    store.state.dark.tableTheme = {
      iconSet: "iconSetQuartz",
      params: { fontSize: 19, accentColor: "#123456" },
    };
    for (const listener of store.listeners) listener();
    expect(host.style.getPropertyValue("--table-font-size")).toBe("19px");
    expect(host.dataset.tableIconSet).toBe("iconSetQuartz");
    document.documentElement.classList.remove("dark");
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(host.dataset.tableTheme).toBe("light");
    expect(host.style.getPropertyValue("--table-font-size")).toBe("12px");
    dispose();
    expect(store.listeners.size).toBe(0);
  });
});
