import { useMemo } from "react";
import {
  chartPalette,
  chartStrokes,
  lightChartStrokes,
} from "~/lib/charts/model";
import type { ChartTheme } from "~/lib/charts/types";
import { useShallowTableChartThemesStore } from "~/lib/state/tableChartThemes";
import { savedTableTheme } from "~/lib/table/theme";

type ThemeMode = "dark" | "light";
const defaults = (mode: ThemeMode): ChartTheme => ({
  baseTheme: mode,
  palette: {
    fills: [...chartPalette],
    strokes: [...(mode === "dark" ? chartStrokes : lightChartStrokes)],
  },
  params: {
    backgroundColor: mode === "dark" ? "#151518" : "#ffffff",
    foregroundColor: mode === "dark" ? "#fff" : "#181d1f",
    textColor: mode === "dark" ? "#fff" : "#181d1f",
    fontFamily: "Verdana, sans-serif",
    fontSize: 12,
    gridLineColor: mode === "dark" ? "#515151" : "#dddddd",
    axisColor: "#bfbfc2",
  },
  overrides: {
    common: {
      padding: { top: 20, right: 20, bottom: 20, left: 20 },
      legend: {
        position: "top",
        spacing: 20,
        item: {
          paddingX: 32,
          paddingY: 8,
          marker: { size: 11, padding: 5 },
          label: { fontSize: 11 },
        },
      },
      axes: {
        number: { label: { fontSize: 11 } },
        category: { label: { fontSize: 11 } },
      },
    },
    treemap: { padding: { bottom: 10 } },
    sunburst: { padding: { bottom: 10 } },
    heatmap: { padding: { bottom: 10 } },
    bar: { series: { strokeWidth: 0 } },
    pie: {
      series: {
        calloutLabel: { enabled: true },
        sectorLabel: { enabled: true },
      },
    },
    donut: {
      series: {
        calloutLabel: { enabled: true },
        sectorLabel: { enabled: true },
      },
    },
  },
});
export const AgChartDarkTheme = defaults("dark");
export const AgChartLightTheme = defaults("light");
export const OpenBBChartThemes = {
  dark: AgChartDarkTheme,
  light: AgChartLightTheme,
};
export const getOpenBBChartTheme = (mode: ThemeMode): ChartTheme =>
  defaults(mode);
export function getCustomChartTheme(
  settings: ChartTheme,
): ChartTheme {
  const mode = String(settings?.baseTheme).includes("dark") ? "dark" : "light",
    base = defaults(mode);
  return {
    ...base,
    ...settings,
    palette: { ...base.palette, ...settings?.palette },
    params: { ...base.params, ...settings?.params },
    overrides: {
      ...base.overrides,
      ...settings?.overrides,
      common: {
        ...base.overrides?.common,
        ...settings?.overrides?.common,
      },
    },
  };
}
export function useAgThemes(mode: ThemeMode) {
  const themes = useShallowTableChartThemesStore((state) => ({
    dark: state.dark?.chartTheme,
    light: state.light?.chartTheme,
  }));
  return useMemo(() => {
    const customChartThemes = {
      "openbb-dark": getCustomChartTheme(themes.dark ?? defaults("dark")),
      "openbb-light": getCustomChartTheme(themes.light ?? defaults("light")),
    };
    return {
      themePalette: customChartThemes[`openbb-${mode}`].palette,
      agTheme: savedTableTheme(mode),
      chartThemes: [
        `openbb-${mode}`,
        `openbb-${mode === "dark" ? "light" : "dark"}`,
      ],
      customChartThemes,
    };
  }, [themes.dark, themes.light, mode]);
}
