// Aliases for saved widget types; plugin authors reference their own qualified renderer IDs directly.
export const RENDERER_BINDINGS: Readonly<Record<string, string>> = {
  table: "ag_grid_table",
  "@piiq/ag-enterprise/server-side-table": "ssrm_table",
  "@piiq/ag-enterprise/advanced-server-side-table": "ssrm_advanced",
  charting: "@piiq/tradingview/chart",
  advanced_charting: "@piiq/tradingview/chart",
  "chart-highcharts": "@piiq/highcharts/chart",
};

export function getBoundRendererId(id: string): string {
  return RENDERER_BINDINGS[id] ?? id;
}
