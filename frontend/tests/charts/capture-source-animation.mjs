import { chromium, firefox } from "@playwright/test";
import { writeFile } from "node:fs/promises";
import { parseArgs } from "node:util";

const { values } = parseArgs({
  options: {
    reference: { type: "string", short: "r", default: "http://127.0.0.1:4181" },
    output: {
      type: "string",
      short: "o",
      default: "tests/charts/fixtures/source-animation-layouts.json",
    },
    help: { type: "boolean", short: "h" },
    browser: { type: "string", short: "b", default: "chromium" },
  },
});
if (values.help) {
  console.log(
    "Capture original chart motion geometry. --reference URL --output PATH [--browser chromium|firefox]\nPW_TEST_CONNECT_WS_ENDPOINT and PW_TEST_CONNECT_EXPOSE_NETWORK support a remote browser.",
  );
  process.exit(0);
}
if (!["chromium", "firefox"].includes(values.browser))
  throw new Error("--browser must be chromium or firefox");
const browserType = values.browser === "firefox" ? firefox : chromium,
  browser = process.env.PW_TEST_CONNECT_WS_ENDPOINT
    ? await browserType.connect(process.env.PW_TEST_CONNECT_WS_ENDPOINT, {
        exposeNetwork: process.env.PW_TEST_CONNECT_EXPOSE_NETWORK,
      })
    : await browserType.launch(),
  page = await browser.newPage({ viewport: { width: 800, height: 600 } }),
  result = {};
try {
  for (const type of [
    "radarLine",
    "radarArea",
    "radialColumn",
    "radialBar",
    "nightingale",
    "rangeBar",
    "rangeArea",
    "boxPlot",
    "waterfall",
    "funnel",
    "coneFunnel",
    "pyramid",
    "treemap",
    "sunburst",
    "heatmap",
  ]) {
    await page.goto(
      `${values.reference}/tests/chart-integrated-reference.html?workspace&plot&type=${type}&data=repeated&series=price`,
    );
    await page.waitForFunction(
      () => window.integratedChartReference?.ref?.chart,
    );
    result[type] = await page.evaluate(async () => {
      const proxy = window.integratedChartReference.ref.chart;
      await proxy.waitForUpdate();
      const chart = proxy.chart,
        series = chart.series[0],
        manager = chart.ctx.animationManager,
        actual = manager.animate,
        animations = [];
      manager.animate = (options) => {
        animations.push(options);
        return { stop() {} };
      };
      try {
        series.animateEmptyUpdateReady(
          series.getAnimationData?.(chart.seriesRect) ?? {
            datumSelection: series.itemSelection ?? series.datumSelection,
            labelSelection: series.labelSelection,
            contextData: series.contextNodeData,
            paths: series.paths,
          },
        );
      } finally {
        manager.animate = actual;
      }
      const samples = [];
      for (const progress of [0, 0.25, 0.5, 0.75, 1]) {
        for (const animation of animations) {
          if (progress === 0) animation.onPlay?.();
          const interpolate = (from, to) =>
            typeof from === "number" && typeof to === "number"
              ? from + (to - from) * progress
              : from && to && typeof from === "object"
                ? Object.fromEntries(
                    Object.keys(from).map((key) => [
                      key,
                      interpolate(from[key], to[key]),
                    ]),
                  )
                : to;
          animation.onUpdate?.(interpolate(animation.from, animation.to));
        }
        const svg = document.createElementNS(
          "http://www.w3.org/2000/svg",
          "svg",
        );
        document.body.append(svg);
        const shapes = [],
          visit = (node, visible = true) => {
            visible &&= node.visible !== false;
            node.updatePath?.();
            const d = node.svgPathData?.((x, y) =>
              window.chartReferenceTransformPoint(node, x, y),
            );
            if (
              visible &&
              d &&
              node.fill &&
              node.fill !== "none" &&
              node.fillOpacity !== 0
            ) {
              const path = document.createElementNS(svg.namespaceURI, "path");
              path.setAttribute("d", d);
              svg.append(path);
              const b = path.getBBox();
              if (b.width && b.height)
                shapes.push({
                  x: b.x,
                  y: b.y,
                  width: b.width,
                  height: b.height,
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
        visit(series.contentGroup);
        svg.remove();
        samples.push({ progress, shapes });
      }
      const simple = (value) =>
        value && typeof value === "object"
          ? Object.fromEntries(
              Object.entries(value).filter(
                ([, v]) =>
                  v === null ||
                  ["number", "string", "boolean"].includes(typeof v),
              ),
            )
          : value;
      return {
        plot: chart.seriesRect,
        animations: animations.map(({ phase, duration, delay, from, to }) => ({
          phase,
          duration,
          delay,
          from: simple(from),
          to: simple(to),
        })),
        samples,
      };
    });
  }
  await writeFile(values.output, JSON.stringify(result, null, 2) + "\n");
} finally {
  await browser.close();
}
