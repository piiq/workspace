import { chromium, firefox } from "@playwright/test";
import { writeFile } from "node:fs/promises";
import { parseArgs } from "node:util";

const { values } = parseArgs({
  options: {
    help: { type: "boolean", short: "h" },
    browser: { type: "string", short: "b", default: "chromium" },
    reference: { type: "string", default: "http://127.0.0.1:4181" },
    output: {
      type: "string",
      default: "tests/charts/fixtures/source-figure-axes.json",
    },
  },
});
if (values.help) {
  console.log(
    "Capture original secondary and physical chart axes. --reference URL --output PATH [--browser chromium|firefox]",
  );
  process.exit(0);
}
if(!["chromium","firefox"].includes(values.browser))throw new Error("--browser must be chromium or firefox");
const browserType = values.browser === "firefox" ? firefox : chromium,
  browser = process.env.PW_TEST_CONNECT_WS_ENDPOINT
    ? await browserType.connect(process.env.PW_TEST_CONNECT_WS_ENDPOINT, {
        exposeNetwork: process.env.PW_TEST_CONNECT_EXPOSE_NETWORK,
      })
    : await browserType.launch();
const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
const result = {};
try {
  for (const secondary of ["primary", "secondary", "two", "all"])
    for (const sides of [false, true]) {
      if (sides && secondary !== "primary") continue;
      await page.goto(
        `${values.reference}/tests/chart-integrated-reference.html?workspace&plot&type=customCombo&series=price,volume,change`,
      );
      await page.waitForFunction(
        () => window.integratedChartReference?.ref?.chart,
      );
      result[`${secondary}-${sides ? "top-right" : "bottom-left"}`] =
        await page.evaluate(
          async ({ secondary, sides }) => {
            const { api, ref } = window.integratedChartReference;
            if (secondary !== "primary")
              api.updateChart({
                type: "rangeChartUpdate",
                chartId: ref.chartId,
                seriesChartTypes: [
                  {
                    colId: "price",
                    chartType: "line",
                    secondaryAxis: secondary === "two" || secondary === "all",
                  },
                  { colId: "volume", chartType: "line", secondaryAxis: true },
                  {
                    colId: "change",
                    chartType: "line",
                    secondaryAxis: secondary === "all",
                  },
                ],
              });
            const proxy = ref.chart;
            await proxy.waitForUpdate();
            if (sides && secondary === "primary") {
              const options = proxy.getOptions();
              proxy.update({
                ...options,
                axes: options.axes.map((axis) => ({
                  ...axis,
                  position: axis.position === "bottom" ? "top" : "right",
                })),
              });
              await proxy.waitForUpdate();
            }
            const chart = proxy.chart;
            return {
              plot: chart.seriesRect,
              axes: chart.axes.map((axis) => ({
                type: axis.type,
                position: axis.position,
                domain: axis.scale.domain,
              })),
              series: chart.series.map((series) => ({
                field: series.properties.yKey,
                points: series.contextNodeData?.nodeData.map((node) => ({
                  x: node.point.x,
                  y: node.point.y,
                })),
              })),
            };
          },
          { secondary, sides },
        );
    }
  for (const type of ["line", "groupedColumn"])
    for (const categoryType of ["number", "time"]) {
      await page.goto(
        `${values.reference}/tests/chart-integrated-reference.html?workspace&plot&type=${type}&series=price,volume,change`,
      );
      await page.waitForFunction(
        () => window.integratedChartReference?.ref?.chart,
      );
      result[`${type}-${categoryType}`] = await page.evaluate(
        async ({ categoryType }) => {
          const { api, ref } = window.integratedChartReference,
            proxy = ref.chart,
            values =
              categoryType === "number"
                ? [1, 10, 20]
                : [
                    Date.UTC(2026, 0, 1),
                    Date.UTC(2026, 0, 10),
                    Date.UTC(2026, 1, 1),
                  ];
          api.setGridOption(
            "rowData",
            values.map((sector, index) => ({
              sector,
              price: [10, -5, 20][index],
              volume: (index + 1) * 100,
              change: [3, -2, 4][index],
            })),
          );
          await new Promise((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(resolve)),
          );
          await proxy.waitForUpdate();
          api.openChartToolPanel({ chartId: ref.chartId, panel: "format" });
        },
        { categoryType },
      );
      await page
        .locator(".ag-group-title-bar:visible")
        .filter({ hasText: "Horizontal Axis" })
        .click();
      await page
        .getByRole("combobox", { name: "Axis Type", exact: true })
        .click();
      await page
        .getByRole("option", {
          name: categoryType === "number" ? "Number" : "Time",
          exact: true,
        })
        .click();
      await page.evaluate(() => {
        const { api, ref } = window.integratedChartReference;
        api.closeChartToolPanel({ chartId: ref.chartId });
      });
      await page.waitForFunction(
        () =>
          window.integratedChartReference.ref.chart.chart.seriesRect.width >
          500,
      );
      result[`${type}-${categoryType}`] = await page.evaluate(async () => {
        const proxy = window.integratedChartReference.ref.chart;
        await proxy.waitForUpdate();
        const chart = proxy.chart;
        return {
          plot: chart.seriesRect,
          axes: chart.axes.map((axis) => ({
            type: axis.type,
            position: axis.position,
            domain: axis.scale.domain.map(Number),
          })),
          series: chart.series.map((series) => ({
            field: series.properties.yKey,
            points: series.contextNodeData?.nodeData.map((node) => ({
              x: node.point?.x ?? node.x,
              y: node.point?.y ?? node.y,
              width: node.width,
              height: node.height,
            })),
          })),
        };
      });
    }
  await writeFile(values.output, JSON.stringify(result, null, 2) + "\n");
} finally {
  await browser.close();
}
