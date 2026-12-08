import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { chromium, firefox } from "playwright";
const { values } = parseArgs({
  options: {
    help: { type: "boolean", short: "h" },
    reference: { type: "string", short: "r" },
    output: { type: "string", short: "o" },
    "rect-directory": { type: "string", short: "p" },
    browser: { type: "string", short: "b", default: "chromium" },
  },
});
if (values.help) {
  console.log(
    "Capture original continuous chart geometry and rectangle pixels.\nUsage: bun tests/charts/capture-source-continuous.mjs --reference URL --output PATH [--rect-directory DIR] [--browser chromium|firefox]\nPW_TEST_CONNECT_WS_ENDPOINT and PW_TEST_CONNECT_EXPOSE_NETWORK support a remote browser.",
  );
  process.exit(0);
}
if (!values.reference || !values.output)
  throw new Error("Provide --reference and --output; use --help for usage.");
if (!["chromium", "firefox"].includes(values.browser))
  throw new Error("--browser must be chromium or firefox");
const browserType = values.browser === "firefox" ? firefox : chromium,
  browser = process.env.PW_TEST_CONNECT_WS_ENDPOINT
    ? await browserType.connect(process.env.PW_TEST_CONNECT_WS_ENDPOINT, {
        exposeNetwork: process.env.PW_TEST_CONNECT_EXPOSE_NETWORK,
      })
    : await browserType.launch(),
  page = await browser.newPage({ viewport: { width: 1280, height: 720 } }),
  result = {};
try {
  for (const [type, axisType] of [
    ["rangeArea", "number"],
    ["rangeBar", "number"],
    ["waterfall", "number"],
    ["waterfall", "time"],
  ]) {
    const field = axisType === "time" ? "date" : "sector",
      categories =
        axisType === "time"
          ? ["2026-01-01", "2026-01-02", "2026-04-10"]
          : type === "rangeBar"
            ? [1, 1, 2, 2, 100, 100]
            : [1, 2, 100],
      prices = type === "rangeBar" ? [10, 20, 5, 15, 20, 25] : [10, 5, 20],
      rows = categories.map((value, i) => ({
        [field]: value,
        price: prices[i],
      }));
    await page.goto(
      `${values.reference.replace(/\/$/, "")}/tests/chart-integrated-reference.html?workspace&plot&type=${type}&category=${field}&series=price`,
    );
    await page.waitForFunction(() => document.body.dataset.ready === "true");
    await page.evaluate(
      (rows) =>
        window.integratedChartReference.api.setGridOption("rowData", rows),
      rows,
    );
    await page.waitForFunction(
      ({ field, last }) =>
        window.integratedChartReference.ref.chart
          .getOptions()
          .data.some((row) => {
            let value = row[field];
            if (value && typeof value === "object" && "value" in value)
              value = value.value;
            return (
              (value instanceof Date
                ? value.toISOString().slice(0, 10)
                : String(value)) === String(last)
            );
          }),
      { field, last: categories.at(-1) },
    );
    if (type === "rangeBar") {
      await page.evaluate(async () => {
        const proxy = window.integratedChartReference.ref.chart,
          options = proxy.getOptions();
        options.axes = options.axes.map((axis) =>
          axis.type === "category" ? { ...axis, type: "number" } : axis,
        );
        proxy.update(options);
        await proxy.waitForUpdate();
      });
    } else {
      await page.evaluate(() => {
        const { api, ref } = window.integratedChartReference;
        api.openChartToolPanel({ chartId: ref.chartId, panel: "format" });
      });
      await page.getByText("Horizontal Axis", { exact: true }).click();
      await page
        .locator(".ag-select:visible")
        .filter({ has: page.getByText("Axis Type", { exact: true }) })
        .getByRole("combobox")
        .click();
      await page
        .getByRole("option", {
          name: axisType === "time" ? "Time" : "Number",
          exact: true,
        })
        .click();
      await page.evaluate(async () => {
        const { api, ref } = window.integratedChartReference;
        api.closeChartToolPanel({ chartId: ref.chartId });
        await ref.chart.waitForUpdate();
      });
    }
    await page.locator(".ag-chart-menu-toolbar-button").first().click();
    await page
      .getByRole("menuitem", { name: "Advanced Settings", exact: true })
      .click();
    await page
      .getByRole("checkbox", { name: "Navigator", exact: true })
      .check();
    await page
      .getByRole("checkbox", { name: "Mini-Chart", exact: true })
      .check();
    result[`${type}:${axisType}`] = await page.evaluate(async () => {
      const proxy = window.integratedChartReference.ref.chart;
      await proxy.waitForUpdate();
      const chart = proxy.chart,
        mini = chart.modulesManager.getModule("navigator").miniChart;
      const read = (target, global) => ({
        plot: target.seriesRect,
        axes: target.axes.map((axis) => ({
          type: axis.type,
          position: axis.position,
          domain: axis.scale.domain,
          labels: axis.tickLayout.labels
            .filter((label) => label.visible)
            .map((label) => ({ text: label.text, x: label.x, y: label.y })),
        })),
        series: target.series.map((series) => ({
          nodes: (series.contextNodeData?.nodeData ?? []).map((node) =>
            Object.fromEntries(
              ["itemId", "x", "y", "width", "height", "midPoint", "point"]
                .filter((key) => key in node)
                .map((key) => [key, node[key]]),
            ),
          ),
          paint:
            series.datumSelection?.nodes().flatMap((rect) => {
              const box = rect.path?.computeBBox?.();
              if (!box) return [];
              if (!global) return [box];
              const first = window.chartReferenceTransformPoint(
                  rect,
                  box.x,
                  box.y,
                ),
                last = window.chartReferenceTransformPoint(
                  rect,
                  box.x + box.width,
                  box.y + box.height,
                );
              return [
                {
                  x: Math.min(first.x, last.x),
                  y: Math.min(first.y, last.y),
                  width: Math.abs(last.x - first.x),
                  height: Math.abs(last.y - first.y),
                },
              ];
            }) ?? [],
        })),
      });
      return { main: read(chart, true), mini: read(mini, false) };
    });
    console.log(`${type}:${axisType}`);
  }
  await writeFile(values.output, JSON.stringify(result, null, 2) + "\n");
  if (values["rect-directory"]) {
    await mkdir(values["rect-directory"], { recursive: true });
    for (const grid of [true, false]) {
      await page.goto(
        `${values.reference.replace(/\/$/, "")}/tests/chart-integrated-reference.html?workspace&plot&type=rangeBar&series=price`,
      );
      await page.waitForFunction(() => document.body.dataset.ready === "true");
      await page.evaluate(() =>
        window.integratedChartReference.api.setGridOption(
          "rowData",
          ["Alpha", "Alpha", "Beta", "Beta", "Gamma", "Gamma"].map(
            (sector, i) => ({ sector, price: [10, 20, 5, 15, 20, 25][i] }),
          ),
        ),
      );
      await page.waitForFunction(
        () =>
          window.integratedChartReference.ref.chart.getOptions().data[0]?.[
            "min:0"
          ] === 10,
      );
      const clip = await page.evaluate(async (grid) => {
        const proxy = window.integratedChartReference.ref.chart,
          options = proxy.getOptions();
        options.axes = options.axes.map((axis) =>
          axis.type === "number"
            ? { ...axis, gridLine: { ...axis.gridLine, enabled: grid } }
            : axis,
        );
        options.theme = {
          ...options.theme,
          overrides: {
            ...options.theme.overrides,
            "range-bar": {
              ...options.theme.overrides?.["range-bar"],
              series: {
                ...options.theme.overrides?.["range-bar"]?.series,
                strokeWidth: 4,
                stroke: "#00ff00",
                fill: "#ff0000",
                cornerRadius: 8,
              },
            },
          },
        };
        proxy.update(options);
        await proxy.waitForUpdate();
        const chart = proxy.chart,
          node = chart.series[0].contextNodeData.nodeData[0];
        return {
          x: chart.seriesRect.x + node.x,
          y: chart.seriesRect.y + node.y,
          width: node.width,
          height: node.height,
        };
      }, grid);
      await page.screenshot({
        path: join(
          values["rect-directory"],
          `source-rect-style-${grid ? "" : "gridless-"}${values.browser}.png`,
        ),
        clip,
      });
    }
  }
} finally {
  await browser.close();
}
