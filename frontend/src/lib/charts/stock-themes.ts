import palettes from "./stock-palettes.json";
import { stockChartColors } from "./theme-colors";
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
        backgroundColor: stockChartColors.background,
        chartBackgroundColor: stockChartColors.background,
        foregroundColor: stockChartColors.text,
        textColor: stockChartColors.text,
        axisColor: stockChartColors.axis,
        gridLineColor: stockChartColors.gridLine,
        subtleTextColor: stockChartColors.subtleText,
        borderColor: stockChartColors.themeBorder,
        borderRadius: 4,
        chromeBackgroundColor: stockChartColors.chrome,
        chromeTextColor: stockChartColors.text,
        chromeSubtleTextColor: stockChartColors.subtleText,
        tooltipBackgroundColor: stockChartColors.chrome,
        tooltipTextColor: stockChartColors.text,
        tooltipSubtleTextColor: stockChartColors.subtleText,
        tooltipBorder: true,
        popupShadow: stockChartColors.popupShadow,
        ...Object.fromEntries(
          Object.entries(palette).filter(
            ([key]) => !["fills", "strokes", "fillsFallback"].includes(key),
          ),
        ),
      },
    },
  ]),
);
for (const name of stockThemeNames) stockThemes[`ag-${name}`] = stockThemes[name];
