import palettes from "./stock-palettes.json";
import type { ChartTheme } from "./types";
export const stockThemeNames = Object.keys(palettes);
export const stockThemes: Record<string, ChartTheme> = Object.fromEntries(
  Object.entries(palettes).map(([name, palette]) => [
    name,
    {
      palette: { fills: palette.fills, strokes: palette.strokes },
      params: {
        fontFamily: "Verdana, sans-serif",
        fontSize: 12,
        fontWeight: 400,
        backgroundColor: "#ffffff",
        chartBackgroundColor: "#ffffff",
        foregroundColor: "#181d1f",
        textColor: "#181d1f",
        axisColor: "#b4b6b6",
        gridLineColor: "#e8e8e9",
        subtleTextColor: "#707374",
        borderColor: "rgba(24, 29, 31, 0.15)",
        borderRadius: 4,
        chromeBackgroundColor: "#fafafb",
        chromeTextColor: "#181d1f",
        chromeSubtleTextColor: "#707374",
        tooltipBackgroundColor: "#fafafb",
        tooltipTextColor: "#181d1f",
        tooltipSubtleTextColor: "#707374",
        tooltipBorder: true,
        popupShadow: "0 0 16px rgba(0, 0, 0, 0.15)",
        ...Object.fromEntries(
          Object.entries(palette).filter(
            ([key]) => !["fills", "strokes", "fillsFallback"].includes(key),
          ),
        ),
      },
    },
  ]),
);
for (const name of stockThemeNames)
  stockThemes[`ag-${name}`] = stockThemes[name];
