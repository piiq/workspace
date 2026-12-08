import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
const source = JSON.parse(
  readFileSync(
    new URL("./fixtures/source-stock-legends.json", import.meta.url),
    "utf8",
  ),
);
for (const type of [
  "groupedColumn",
  "line",
  "area",
  "radarLine",
  "radarArea",
  "boxPlot",
  "rangeArea",
  "waterfall",
])
  test(`${type} stock legend uses native marker and label styles`, async ({
    page,
  }) => {
    await page.goto("/tests/charts/renderer.html");
    await page.waitForFunction(() => window["chart"]);
    await page.evaluate(async (type) => {
      const modulePath = "/src/lib/charts/createChart.tsx",
        { createChart } = await import(modulePath);
      const themePath = "/src/lib/charts/stock-themes.ts",
        { stockThemes } = await import(themePath);
      window["chart"].destroyChart();
      const root = document.getElementById("root")!;
      root.style.cssText = "width:600px;height:400px";
      window["chart"] = createChart(root, {
        data: [
          { sector: "Alpha", price: 10, volume: 100, change: 3 },
          { sector: "Beta", price: -5, volume: 200, change: -2 },
          { sector: "Gamma", price: 20, volume: 300, change: 4 },
        ],
        columns: window["chartColumns"].map((column) => ({
          ...column,
          headerName: column.field[0].toUpperCase() + column.field.slice(1),
        })),
        model: {
          chartType: type,
          profile: "stock",
          category: "sector",
          series: ["price", "volume", "change"],
        },
        theme: stockThemes.default,
      });
      await window["chart"].ready;
    }, type);
    const actual = await page
      .locator(".workspace-chart-native-legend")
      .evaluate((element: any) => ({
        scene: element.__scene,
        items: element.__legendLayout.items,
        model: window["chart"].getModel(),
      }));
    const expected = source[type],
      first = expected.nodes[0];
    const label = actual.scene.nodes.find((node) => node.kind === "text");
    expect(label.font.fontSize).toBe(first.label.fontSize);
    expect(label.font.fontFamily).toBe(first.label.fontFamily);
    expect(label.font.fontWeight).toBe(first.label.fontWeight);
    expect(label.font.color).toBe(first.label.fill);
    const paths = actual.scene.nodes.filter((node) => node.kind === "path");
    const marker = paths.find((node) => node.paint.fill);
    if (first.marker.visible) {
      expect(marker.paint.fill).toBe(first.marker.fill);
      expect(marker.paint.stroke).toBe(first.marker.stroke);
      expect(marker.paint.strokeWidth).toBe(first.marker.strokeWidth);
      expect(marker.paint.fillOpacity).toBe(first.marker.fillOpacity);
      if (first.marker.shape === "circle") expect(marker.d).toContain("C");
      else expect(marker.d).not.toContain("C");
    } else expect(marker).toBeUndefined();
    expect(actual.model.options.legend.position).toBe(expected.legend.position);
    expect(actual.model.options.legend.spacing).toBe(expected.legend.spacing);
  });
