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
      default: "tests/charts/fixtures/source-statistical-labels.json",
    },
  },
});
if (values.help) {
  console.log("Capture original range labels. --reference URL --output PATH [--browser chromium|firefox]");
  process.exit(0);
}
if(!["chromium","firefox"].includes(values.browser))throw new Error("--browser must be chromium or firefox");
const browserType = values.browser === "firefox" ? firefox : chromium,
  browser = process.env.PW_TEST_CONNECT_WS_ENDPOINT
    ? await browserType.connect(process.env.PW_TEST_CONNECT_WS_ENDPOINT, {
        exposeNetwork: process.env.PW_TEST_CONNECT_EXPOSE_NETWORK,
      })
    : await browserType.launch(),
  page = await browser.newPage({ viewport: { width: 800, height: 600 } }),
  result = {};
try {
  for (const type of ["rangeBar", "rangeArea"])
    for (const direction of type === "rangeBar"
      ? ["vertical", "horizontal"]
      : ["vertical"])
      for (const placement of type === "rangeBar"
        ? ["inside", "outside"]
        : ["outside"]) {
        await page.goto(
          `${values.reference}/tests/chart-integrated-reference.html?workspace&plot&type=${type}&data=repeated&series=price&direction=${direction}`,
        );
        await page.waitForFunction(
          () => window.integratedChartReference?.ref?.chart,
        );
        await page.evaluate(() => {
          const { api, ref } = window.integratedChartReference;
          api.openChartToolPanel({ chartId: ref.chartId, panel: "format" });
        });
        await page.waitForSelector(".ag-group-title-bar");
        await page.evaluate(() => {
          const checkbox = [
            ...document.querySelectorAll("input[type=checkbox]"),
          ].find(
            (input) =>
              document
                .getElementById(input.getAttribute("aria-labelledby"))
                ?.textContent?.trim() === "Labels",
          );
          if (!checkbox) throw Error("Source label switch is missing");
          checkbox.click();
        });
        await page.evaluate(
          async ({ placement, type }) => {
            const { api, ref } = window.integratedChartReference;
            const proxy = ref.chart;
            await proxy.waitForUpdate();
            if (type === "rangeBar")
              api.updateChart({
                type: "rangeChartUpdate",
                chartId: ref.chartId,
                chartThemeOverrides: {
                  "range-bar": {
                    series: { label: { enabled: true, placement } },
                  },
                },
              });
            api.closeChartToolPanel({ chartId: ref.chartId });
            await proxy.waitForUpdate();
          },
          { placement, type },
        );
        await page.waitForFunction(
          () =>
            window.integratedChartReference.ref.chart.chart.seriesRect.width >
            500,
        );
        result[`${type}-${direction}-${placement}`] = await page.evaluate(
          async () => {
            const proxy = window.integratedChartReference.ref.chart;
            await proxy.waitForUpdate();
            const chart = proxy.chart,
              labels = [];
            const visit = (node, visible = true) => {
              visible &&= node.visible !== false;
              if (visible && node.text) {
                const p = window.chartReferenceTransformPoint(
                  node,
                  node.x,
                  node.y,
                );
                labels.push({
                  text: node.text,
                  x: p.x,
                  y: p.y,
                  font: {
                    fontFamily: node.fontFamily,
                    fontSize: node.fontSize,
                    fontWeight: String(node.fontWeight ?? 400),
                    color: node.fill,
                  },
                  align: node.textAlign,
                  baseline: node.textBaseline,
                });
              }
              for (const child of node.children
                ? [
                    ...(typeof node.children === "function"
                      ? node.children()
                      : node.children),
                  ]
                : [])
                visit(child, visible);
            };
            for (const series of chart.series) visit(series.labelGroup);
            return { plot: chart.seriesRect, labels };
          },
        );
      }
  await writeFile(values.output, JSON.stringify(result, null, 2) + "\n");
} finally {
  await browser.close();
}
