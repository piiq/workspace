import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
const { PNG } = createRequire(import.meta.url)(
  new URL(
    "../../node_modules/playwright-core/lib/utilsBundle.js",
    import.meta.url,
  ).pathname,
);
for (const grid of [true, false])
  test(`Range Bar inset border and rounded corners paint original source pixels (grid ${grid})`, async ({
    page,
  }, info) => {
    await page.goto("/tests/charts/renderer.html");
    await page.waitForFunction(() => window["chart"]);
    await page.evaluate(async (grid) => {
      document.getElementById("root")!.style.cssText =
        "width:600px;height:400px";
      const chart = window["chart"];
      await chart.ready;
      const rows = ["Alpha", "Alpha", "Beta", "Beta", "Gamma", "Gamma"].map(
          (sector, i) => ({ sector, price: [10, 20, 5, 15, 20, 25][i] }),
        ),
        columns = [
          { field: "sector", headerName: "Sector", chartDataType: "category" },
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
        category: "sector",
        series: ["price"],
      });
      await chart.ready;
      chart.update({ chartType: "rangeBar" });
      await chart.ready;
      const model = chart.getModel();
      Object.assign(model.options.series.price, {
        strokeWidth: 4,
        stroke: "#00ff00",
        fill: "#ff0000",
        cornerRadius: 8,
      });
      model.options.legend.enabled = false;
      model.options.axes.y.grid = grid;
      model.options.legend.enabledExplicit = true;
      chart.update(model);
      await chart.ready;
    }, grid);
    const bar = page
      .locator(".workspace-chart-scene-hit path[data-scene-mark]")
      .first();
    await expect(bar).toHaveCount(1);
    const rect = await bar.evaluate((path: any) => {
      const box = path.getBBox(),
        svg = path.ownerSVGElement.getBoundingClientRect();
      return {
        x: svg.x + box.x - 2,
        y: svg.y + box.y - 2,
        width: box.width + 4,
        height: box.height + 4,
      };
    });
    const actual = await page.screenshot({ clip: rect });
    await info.attach("actual", { body: actual, contentType: "image/png" });
    const source = readFileSync(
      (grid
        ? process.env.WORKSPACE_CHART_RECT_SOURCE_IMAGE
        : process.env.WORKSPACE_CHART_RECT_GRIDLESS_SOURCE_IMAGE) ??
        new URL(
          `./fixtures/source-rect-style-${grid ? "" : "gridless-"}chromium.png`,
          import.meta.url,
        ),
    );
    const own = PNG.sync.read(actual),
      native = PNG.sync.read(source);
    expect({ width: own.width, height: own.height }).toEqual({
      width: native.width,
      height: native.height,
    });
    const differences = Array.from(own.data as Uint8Array).flatMap(
      (value, index) =>
        value !== native.data[index]
          ? [{ index, value, expected: native.data[index] }]
          : [],
    );
    await info.attach("pixel-differences", {
      body: JSON.stringify(differences.slice(0, 100)),
      contentType: "application/json",
    });
    expect(differences).toEqual([]);
  });
