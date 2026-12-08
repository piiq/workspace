import { chromium, firefox } from "playwright";
import { parseArgs } from "node:util";
import { writeFile } from "node:fs/promises";
const { values } = parseArgs({
  options: {
    help: { type: "boolean", short: "h" },
    reference: { type: "string", short: "r" },
    output: { type: "string", short: "o" },
    browser: { type: "string", short: "b", default: "chromium" },
    spacing: { type: "string", short: "s" },
  },
});
if (values.help) {
  console.log(
    "Capture original Polar Axis Title UI and native painted captions.\nUsage: node tests/charts/capture-source-polar-titles.mjs --reference http://127.0.0.1:4179 --output tests/charts/fixtures/source-polar-titles.json [--browser chromium|firefox] [--spacing pixels]",
  );
  process.exit(0);
}
if (!values.reference || !values.output)
  throw new Error(
    "Provide --reference and --output; use --help for the capture command.",
  );
if (!["chromium", "firefox"].includes(values.browser))
  throw new Error("--browser must be chromium or firefox");
if (
  values.spacing !== undefined &&
  (!Number.isFinite(Number(values.spacing)) || Number(values.spacing) < 0)
)
  throw new Error("--spacing must be a non-negative number of pixels");
const browserType = values.browser === "firefox" ? firefox : chromium,
  browser = process.env.PW_TEST_CONNECT_WS_ENDPOINT
    ? await browserType.connect(process.env.PW_TEST_CONNECT_WS_ENDPOINT, {
        exposeNetwork: process.env.PW_TEST_CONNECT_EXPOSE_NETWORK,
      })
    : await browserType.launch(),
  page = await browser.newPage(),
  result = {};
try {
  for (const type of [
    "radarLine",
    "radarArea",
    "radialColumn",
    "radialBar",
    "nightingale",
  ]) {
    const cases = {};
    for (const size of [undefined, 20]) {
      await page.goto(
        `${values.reference.replace(/\/$/, "")}/tests/chart-integrated-reference.html?workspace&plot&type=${type}&series=price,volume,change`,
      );
      await page.waitForFunction(() => document.body.dataset.ready === "true");
      await page.evaluate(() => {
        const { api, ref } = window.integratedChartReference;
        api.openChartToolPanel({ chartId: ref.chartId, panel: "format" });
      });
      await page.locator(".ag-group-title-bar").filter({ hasText: "Titles" }).click();
      await page
        .getByRole("checkbox", { name: "Polar Axis Title", exact: true })
        .check();
      await page
        .getByRole("textbox", { name: "Title", exact: true })
        .fill("Polar witness");
      if (size) {
        await page.getByRole("combobox", { name: "Size", exact: true }).click();
        await page.getByRole("option", { name: String(size), exact: true }).click();
      }
      if (values.spacing !== undefined)
        await page
          .locator(".ag-slider:visible")
          .filter({ hasText: "Spacing" })
          .locator("input[type=number]")
          .fill(values.spacing);
      await page.evaluate(() => {
        const { api, ref } = window.integratedChartReference;
        api.closeChartToolPanel({ chartId: ref.chartId });
      });
      await page.evaluate(async () => {
        await new Promise((r) => requestAnimationFrame(r));
        await window.integratedChartReference.ref.chart.waitForUpdate();
      });
      cases[size ?? "default"] = await page.evaluate(async () => {
        const proxy = window.integratedChartReference.ref.chart;
        await proxy.waitForUpdate();
        const core = proxy.chart,
          wrapper = document.createElement("div");
        wrapper.innerHTML = await proxy.__toSVG({ width: 600, height: 400 });
        const svg = wrapper.querySelector("svg");
        svg.style.cssText =
          "position:fixed;left:-10000px;top:0;width:600px;height:400px;visibility:hidden";
        document.body.append(svg);
        const labels = [...svg.querySelectorAll("text")]
          .filter((e) => e.textContent === "Polar witness")
          .map((e) => {
            const matrix = e.getCTM(),
              point = new DOMPoint(
                Number(e.getAttribute("x")),
                Number(e.getAttribute("y")),
              ).matrixTransform(matrix),
              s = getComputedStyle(e);
            return {
              text: e.textContent,
              x: point.x,
              y: point.y,
              rotation: (Math.atan2(matrix.b, matrix.a) * 180) / Math.PI,
              font: {
                fontFamily: s.fontFamily,
                fontSize: parseFloat(s.fontSize),
                fontWeight: s.fontWeight,
                color: e.getAttribute("fill"),
              },
              anchor: e.getAttribute("text-anchor"),
              baseline: e.getAttribute("dominant-baseline"),
            };
          });
        svg.remove();
        return {
          plot: core.seriesRect,
          series: core.series.map((s) => ({
            radius: s.radius,
            centerX: s.centerX,
            centerY: s.centerY,
          })),
          axes: core.axes.map((a) => ({
            type: a.type,
            title: a.title
              ? {
                  enabled: a.title.enabled,
                  text: a.title.text,
                  fontSize: a.title.fontSize,
                  fontFamily: a.title.fontFamily,
                  spacing: a.title.spacing,
                }
              : undefined,
          })),
          labels,
        };
      });
    }
    result[type] = cases;
    console.log(type, JSON.stringify(cases));
  }
  await writeFile(values.output, JSON.stringify(result, null, 2) + "\n");
} finally {
  await browser.close();
}
