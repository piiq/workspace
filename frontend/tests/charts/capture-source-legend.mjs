import { chromium, firefox } from "playwright";
import { parseArgs } from "node:util";
import { chartTypes } from "../../src/lib/charts/types.ts";
const { values } = parseArgs({
  options: {
    help: { type: "boolean", short: "h" },
    reference: { type: "string", short: "r" },
    output: { type: "string", short: "o" },
    browser: { type: "string", short: "b", default: "chromium" },
  },
});
if (values.help) {
  console.log(
    "Capture original Workspace legend data, pages, styles and Canvas geometry.\nUsage: node tests/charts/capture-source-legend.mjs --reference http://127.0.0.1:4179 --output tests/charts/fixtures/source-legend-layouts.json [--browser chromium|firefox]",
  );
  process.exit(0);
}
if (!values.reference || !values.output)
  throw new Error(
    "Provide --reference and --output; use --help for the capture command.",
  );
if (!["chromium", "firefox"].includes(values.browser))
  throw new Error("--browser must be chromium or firefox");
import { writeFile } from "node:fs/promises";
const browserType = values.browser === "firefox" ? firefox : chromium;
const browser = process.env.PW_TEST_CONNECT_WS_ENDPOINT
  ? await browserType.connect(process.env.PW_TEST_CONNECT_WS_ENDPOINT, {
      exposeNetwork: process.env.PW_TEST_CONNECT_EXPOSE_NETWORK,
    })
  : await browserType.launch();
const page = await browser.newPage();
const cases = {};
for (const [type] of chartTypes) {
  await page.goto(
    `${values.reference.replace(/\/$/, "")}/tests/chart-integrated-reference.html?workspace&plot&type=${type}&series=price,volume,change`,
  );
  await page.waitForFunction(() => document.body.dataset.ready === "true");
  cases[type] = await page.evaluate(async () => {
    const p = window.integratedChartReference.ref.chart;
    await p.waitForUpdate();
    const l = p.chart.modulesManager.getModule("legend");
    return {
      data: (l?.data ?? []).map((d) => ({
        label: d.label,
        enabled: d.enabled,
        itemId: typeof d.itemId === "object" ? String(d.itemId) : d.itemId,
        legendType: d.legendType,
        symbol: d.symbol,
        hideInLegend: d.hideInLegend,
      })),
      toggleSeries: l?.toggleSeries,
      visible: l?.visible,
      group: { x: l?.group.translationX, y: l?.group.translationY },
      bbox: l?.group.getBBox(),
      pagination: l
        ? {
            pages: l.pages.map((p) => ({ start: p.startIndex, end: p.endIndex })),
            size: l.maxPageSize,
            bbox: l.pagination.getBBox(),
            x: l.pagination.translationX,
            y: l.pagination.translationY,
            marker: l.pagination.marker.size,
            label: {
              x: l.pagination.labelNode.x,
              y: l.pagination.labelNode.y,
              text: l.pagination.labelNode.text,
            },
            next: l.pagination.nextButton.translationX,
            fill: l.pagination.activeStyle.fill,
            disabledFill: l.pagination.inactiveStyle.fill,
          }
        : undefined,
      items: l?.itemSelection.nodes().map((n) => ({
        visible: n.visible,
        x: n.translationX,
        y: n.translationY,
        bbox: n.getTextMeasureBBox(),
        label: {
          x: n.label.x,
          y: n.label.y,
          text: n.label.text,
          font: n.label.font,
          baseline: n.label.textBaseline,
        },
        lineVisible: n.line.visible,
        markerVisible: n.marker.visible,
      })),
    };
  });
  console.log(type);
}
await writeFile(values.output, JSON.stringify(cases, null, 2) + "\n");
await browser.close();
