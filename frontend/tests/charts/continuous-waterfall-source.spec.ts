import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
const source = JSON.parse(
  readFileSync(
    process.env.WORKSPACE_CHART_CONTINUOUS_SOURCE_LAYOUTS ??
      new URL("./fixtures/source-continuous-layouts.json", import.meta.url),
    "utf8",
  ),
);
for (const type of ["number", "time"])
  test(`Waterfall ${type} main and miniature paint match original Axis Type UI`, async ({
    page,
  }, info) => {
    await page.goto("/tests/charts/renderer.html");
    await page.waitForFunction(() => window["chart"]);
    await page.evaluate(async (type) => {
      document.getElementById("root")!.style.cssText =
        "width:600px;height:400px";
      const field = type === "time" ? "date" : "sector",
        categories =
          type === "time"
            ? ["2026-01-01", "2026-01-02", "2026-04-10"]
            : [1, 2, 100],
        chart = window["chart"];
      await chart.ready;
      const rows = categories.map((value, i) => ({
          [field]: value,
          price: [10, 5, 20][i],
        })),
        columns = [
          {
            field,
            headerName: field === "date" ? "Date" : "Sector",
            chartDataType: "category",
            cellDataType: type === "time" ? "dateString" : "number",
          },
          {
            field: "price",
            headerName: "Price",
            chartDataType: "series",
            cellDataType: "number",
          },
        ];
      chart.setData(rows, columns, {
        data: rows,
        columns,
        category: field,
        series: ["price"],
      });
      await chart.ready;
      chart.update({
        chartType: "waterfall",
        category: field,
        series: ["price"],
      });
      await chart.ready;
      const model = chart.getModel();
      model.options.axes.x.type = type;
      model.options.legend.enabled = false;
      model.options.legend.enabledExplicit = true;
      model.options.navigator = {
        enabled: true,
        miniChart: true,
        height: 18,
        min: 0,
        max: 1,
      };
      if (type === "time") {
        const modulePath = "/src/components/General/Table/Chart/utils.tsx";
        const { getFiscalPeriodString } = await import(
          /* @vite-ignore */ modulePath
        );
        model.options.axes.x.formatter = ({ value }: any) =>
          getFiscalPeriodString(
            value,
            () => ({ isAnnual: false, isQuarterly: false }),
            "waterfall",
          );
      }
      chart.update(model);
      await chart.ready;
    }, type);
    const scenes = page.locator(".workspace-chart-scene");
    await expect(scenes).toHaveCount(2);
    const actual = await scenes.evaluateAll((elements) =>
      elements.map((element: any) => ({
        scene: element.__scene,
        paths: [...element.querySelectorAll("path[data-scene-mark]")].map(
          (path: any) => {
            const r = path.getBBox();
            return { x: r.x, y: r.y, width: r.width, height: r.height };
          },
        ),
      })),
    );
    await info.attach("paint", {
      body: JSON.stringify(actual, null, 2),
      contentType: "application/json",
    });
    const expected = source[`waterfall:${type}`];
    expect(actual[0].scene.plot).toEqual(expected.main.plot);
    expect(actual[0].paths).toEqual(expected.main.series[0].paint);
    expect(actual[1].scene.plot).toEqual(expected.mini.plot);
    expect(actual[1].paths).toEqual(expected.mini.series[0].paint);
    expect(
      actual[1].scene.nodes
        .filter((node: any) => node.kind === "text")
        .map((node: any) => ({ text: node.text, x: node.x, y: node.y - 18 })),
    ).toEqual(
      expected.mini.axes.find((axis: any) => axis.position === "bottom").labels,
    );
  });
