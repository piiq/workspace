import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
const source = JSON.parse(
  readFileSync(
    new URL("./fixtures/source-theme-fonts.json", import.meta.url),
    "utf8",
  ),
);
for (const type of ["groupedColumn", "radarLine"])
  test(`${type} initial custom theme uses original Source font inheritance`, async ({
    page,
  }) => {
    await page.goto("/tests/charts/renderer.html");
    await page.waitForFunction(() => window["chart"]);
    await page.evaluate(async (type) => {
      const { createChart } = await import(
        /* @vite-ignore */ "/src/lib/charts/" + "createChart.tsx"
      );
      window["chart"].destroyChart();
      const root = document.getElementById("root")!;
      root.style.cssText = "width:600px;height:400px";
      window["chart"] = createChart(root, {
        data: [
          { sector: "Alpha", price: 10, volume: 100, change: 3 },
          { sector: "Beta", price: -5, volume: 200, change: -2 },
          { sector: "Gamma", price: 20, volume: 300, change: 4 },
        ],
        columns: [
          { field: "sector", headerName: "Sector", chartDataType: "category" },
          ...["price", "volume", "change"].map((field) => ({
            field,
            headerName: field[0].toUpperCase() + field.slice(1),
            chartDataType: "series",
          })),
        ],
        model: {
          chartType: type,
          category: "sector",
          series: ["price", "volume", "change"],
        },
        theme: {
          params: {
            fontFamily: "Arial",
            fontWeight: 700,
            fontSize: 20,
            backgroundColor: "#151518",
          },
        },
      });
      await window["chart"].ready;
    }, type);
    const actual = await page.evaluate(() => {
      const scene = (document.querySelector(".workspace-chart-scene") as any)
        ?.__scene;
      const model = window["chart"].getModel();
      const font = (value: any) =>
        Object.fromEntries(
          ["fontFamily", "fontSize", "fontWeight"].map((key) => [
            key,
            value[key],
          ]),
        );
      const plot = document.querySelector(".js-plotly-plot") as any;
      return {
        legend: font(
          (
            document.querySelector(".workspace-chart-native-legend") as any
          ).__scene.nodes.find((node) => node.kind === "text").font,
        ),
        axes: scene
          ? scene.nodes
              .filter(
                (node) =>
                  node.kind === "text" &&
                  ["Alpha", "Beta", "Gamma"].includes(node.text),
              )
              .map((node) => font(node.font))
          : [
              font({
                fontFamily: plot._fullLayout.xaxis.tickfont.family,
                fontSize: plot._fullLayout.xaxis.tickfont.size,
                fontWeight: plot._fullLayout.xaxis.tickfont.weight,
              }),
            ],
        title: font(model.options.title.font),
        subtitle: font(model.options.subtitle.font),
        series: model.series.map((field) =>
          font(model.options.series[field].labelFont),
        ),
      };
    });
    const expected = source[type].after;
    const font = (value: Record<string, unknown>) =>
      Object.fromEntries(
        ["fontFamily", "fontSize", "fontWeight"].map((key) => [
          key,
          value[key],
        ]),
      );
    expect(actual.legend).toEqual(font(expected.legend));
    expect(actual.title).toEqual(font(expected.title));
    expect(actual.subtitle).toEqual(font(expected.subtitle));
    for (const axis of actual.axes)
      expect(axis).toEqual(font(expected.axes[0].label));
    for (const series of actual.series)
      expect(series).toEqual(font(expected.series[0].label));
  });
