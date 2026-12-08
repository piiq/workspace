import "../../src/index.css";
import { createChart } from "../../src/lib/charts/createChart";
import {
  stockThemeNames,
  stockThemes,
} from "../../src/lib/charts/stock-themes";
import { chartTypes } from "../../src/lib/charts/types";
import { registerTableThemeStore } from "../../src/lib/table/theme";
registerTableThemeStore({
  getState: () => ({
    dark: { tableTheme: undefined },
    light: { tableTheme: undefined },
  }),
  subscribe: () => () => {},
});
const columns = [
  { field: "sector", headerName: "Sector", chartDataType: "category" as const },
  { field: "region", headerName: "Region", chartDataType: "category" as const },
  ...["price", "volume", "change", "high", "low"].map((field) => ({
    field,
    headerName: field,
    cellDataType: "number",
    chartDataType: "series" as const,
  })),
];
const rows = Array.from({ length: 24 }, (_, index) => ({
  sector: ["Alpha", "Beta", "Gamma", "Delta"][index % 4],
  region: index % 2 ? "North" : "South",
  price: 10 + index * 3,
  volume: 20 + index * 2,
  change: index % 3 ? index + 1 : -index,
  high: 30 + index,
  low: 5 + index,
}));
const stock = new URLSearchParams(location.search).get("profile") === "stock";
const chart = createChart(document.getElementById("root")!, {
  ...(new URLSearchParams(location.search).get("presentation") === "integrated"
    ? { presentation: "integrated" as const }
    : {}),
  data: rows,
  columns,
  model: {
    ...(stock ? { profile: "stock" as const, chartThemeName: "default" } : {}),
    chartType: "groupedColumn",
    category: "sector",
    series: ["price", "volume", "change"],
  },
  theme: stock ? stockThemes.default : "dark",
  ...(stock ? { themes: stockThemes, themeNames: stockThemeNames } : {}),
});
Object.assign(window, {
  chart,
  chartRows: rows,
  chartColumns: columns,
  chartTypes,
});
