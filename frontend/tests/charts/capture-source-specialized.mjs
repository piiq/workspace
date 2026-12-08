import { writeFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import { chromium, firefox } from "playwright";
import { chartTypes } from "../../src/lib/charts/types.ts";

const { values } = parseArgs({
  options: {
    help: { type: "boolean", short: "h" },
    reference: { type: "string", short: "r" },
    output: { type: "string", short: "o" },
    types: { type: "string", short: "t" },
    browser: { type: "string", short: "b", default: "chromium" },
    tooltips: { type: "boolean", short: "u", default: false },
    stock: { type: "boolean", short: "s", default: false },
  },
});
if (values.help) {
  console.log(
    "Capture original Workspace chart geometry, editor defaults or tooltip content.\nUsage: node tests/charts/capture-source-specialized.mjs --reference http://127.0.0.1:4179 --output tests/charts/fixtures/source-specialized-layouts.json [--types radarLine,rangeBar] [--browser chromium|firefox] [--tooltips]\nPW_TEST_CONNECT_WS_ENDPOINT connects to an existing Playwright browser server; PW_TEST_CONNECT_EXPOSE_NETWORK forwards local reference URLs.",
  );
  process.exit(0);
}
if (!values.reference || !values.output)
  throw new Error(
    "Provide --reference and --output; use --help for the capture command.",
  );
if (!["chromium", "firefox"].includes(values.browser))
  throw new Error("--browser must be chromium or firefox");
const browserType = values.browser === "firefox" ? firefox : chromium,
  types = values.types?.split(",") ?? chartTypes.map(([type]) => type),
  browser = process.env.PW_TEST_CONNECT_WS_ENDPOINT
    ? await browserType.connect(process.env.PW_TEST_CONNECT_WS_ENDPOINT, {
        exposeNetwork: process.env.PW_TEST_CONNECT_EXPOSE_NETWORK,
      })
    : await browserType.launch(),
  page = await browser.newPage({ viewport: { width: 1280, height: 900 } }),
  captures = {
    profile: values.stock ? "stock" : "workspace-integrated",
    width: 600,
    height: 400,
    datasets: {},
  };
try {
  for (const dataset of ["base", "repeated"]) {
    const cases = {};
    for (const type of types) {
      const query = new URLSearchParams({
        ...(values.stock ? { stock: "" } : { workspace: "" }),
        plot: "",
        type,
        series: "price,volume,change",
        ...(dataset === "repeated" ? { data: "repeated" } : {}),
      });
      await page.goto(
        `${values.reference.replace(/\/$/, "")}/tests/chart-integrated-reference.html?${query}`,
      );
      await page.waitForFunction(() => document.body.dataset.ready === "true");
      if (values.tooltips) {
        cases[type] = await page.evaluate(async () => {
          const proxy = window.integratedChartReference.ref.chart;
          await proxy.waitForUpdate();
          return proxy.chart.series.map((series) => {
            const hierarchy = ["treemap", "sunburst"].includes(series.type),
              index = hierarchy
                ? Math.max(
                    0,
                    series.rootNode.children.findIndex(
                      (node) => node.sumSize > 0,
                    ),
                  )
                : 0;
            return {
              type: series.type,
              xKey: series.properties.xKey,
              yKey: series.properties.yKey,
              sizeKey: series.properties.sizeKey,
              angleKey: series.properties.angleKey,
              tooltip: series.getTooltipContent(hierarchy ? [index] : index),
            };
          });
        });
        process.stdout.write(
          `${dataset} ${type}: ${cases[type].length} tooltips\n`,
        );
        continue;
      }
      cases[type] = await page.evaluate(async () => {
        const proxy = window.integratedChartReference.ref.chart;
        await proxy.waitForUpdate();
        await document.fonts.ready;
        const chart = proxy.chart,
          project = (value, depth = 3, seen = new WeakSet()) => {
            if (
              value === null ||
              ["number", "string", "boolean"].includes(typeof value)
            )
              return value;
            if (value instanceof Date) return value.toISOString();
            if (
              !value ||
              depth <= 0 ||
              typeof value !== "object" ||
              seen.has(value)
            )
              return undefined;
            seen.add(value);
            if (Array.isArray(value))
              return value.map((item) =>
                project(item, depth - 1, new WeakSet()),
              );
            return Object.fromEntries(
              Object.entries(value)
                .filter(
                  ([key]) =>
                    ![
                      "series",
                      "context",
                      "parent",
                      "ctx",
                      "chart",
                      "properties",
                      "datum",
                    ].includes(key),
                )
                .flatMap(([key, item]) => {
                  const result = project(item, depth - 1, seen);
                  return result === undefined ? [] : [[key, result]];
                }),
            );
          };
        const svg = await proxy.__toSVG({ width: 600, height: 400 }),
          wrapper = document.createElement("div");
        wrapper.innerHTML = svg;
        const root = wrapper.querySelector("svg");
        root.style.cssText =
          "position:fixed;left:-10000px;top:0;width:600px;height:400px;visibility:hidden";
        document.body.append(root);
        const plot = project(chart.seriesRect),
          color = document.createElement("canvas").getContext("2d"),
          shapes = [];
        for (const element of root.querySelectorAll(
          "path,rect,circle,polygon,line",
        )) {
          if (element.closest("defs")) continue;
          const fill = element.getAttribute("fill"),
            stroke = element.getAttribute("stroke"),
            box = element.getBBox(),
            matrix = element.getCTM();
          if (!matrix || (!box.width && !box.height)) continue;
          const first = new DOMPoint(box.x, box.y).matrixTransform(matrix),
            last = new DOMPoint(
              box.x + box.width,
              box.y + box.height,
            ).matrixTransform(matrix),
            bounds = {
              x: Math.min(first.x, last.x),
              y: Math.min(first.y, last.y),
              width: Math.abs(last.x - first.x),
              height: Math.abs(last.y - first.y),
            };
          if (
            bounds.x < plot.x - 1 ||
            bounds.y < plot.y - 1 ||
            bounds.x + bounds.width > plot.x + plot.width + 1 ||
            bounds.y + bounds.height > plot.y + plot.height + 1
          )
            continue;
          const attrs = Object.fromEntries(
            [...element.attributes]
              .filter(
                (attr) => !["id", "class", "clip-path"].includes(attr.name),
              )
              .map((attr) => [attr.name, attr.value]),
          );
          if (fill && fill !== "none") {
            color.fillStyle = fill;
            attrs.fill = color.fillStyle;
          }
          if (stroke && stroke !== "none") {
            color.fillStyle = stroke;
            attrs.stroke = color.fillStyle;
          }
          shapes.push({
            tag: element.tagName.toLowerCase(),
            ...bounds,
            attrs,
            matrix: {
              a: matrix.a,
              b: matrix.b,
              c: matrix.c,
              d: matrix.d,
              e: matrix.e,
              f: matrix.f,
            },
          });
        }
        const labels = [...root.querySelectorAll("text")].map((element) => {
          const matrix = element.getCTM(),
            point = new DOMPoint(
              Number(element.getAttribute("x")),
              Number(element.getAttribute("y")),
            ).matrixTransform(matrix),
            s = getComputedStyle(element);
          return {
            text: element.textContent,
            x: point.x,
            y: point.y,
            fontSize: s.fontSize,
            fontFamily: s.fontFamily,
            fontWeight: s.fontWeight,
            fill: element.getAttribute("fill"),
            anchor: element.getAttribute("text-anchor"),
          };
        });
        root.remove();
        return {
          plot,
          axes: chart.axes.map((axis) => ({
            type: axis.type,
            position: axis.position,
            domain: project(axis.scale.domain),
            range: project(axis.scale.range),
            label: project(axis.label),
            tick: project(axis.tick),
            line: project(axis.line),
            gridLine: project(axis.gridLine),
          })),
          series: chart.series.map((series) => ({
            type: series.type,
            properties: project(series.properties.toJson(), 5),
            nodes: (
              series.contextNodeData?.nodeData ??
              series.nodeData ??
              []
            ).map((node) => project(node, 3)),
            centerX: series.centerX,
            centerY: series.centerY,
            radius: series.radius,
          })),
          shapes,
          labels,
        };
      });
      if (dataset === "base") {
        await page.evaluate(() => {
          const { api, ref } = window.integratedChartReference;
          api.openChartToolPanel({ chartId: ref.chartId, panel: "format" });
        });
        await page.locator(".ag-group-title-bar").first().waitFor();
        cases[type].controls = await page.evaluate(() => {
          const panel = document,
            path = (element) => {
              const titles = [];
              for (
                let group = element.closest(".ag-group");
                group;
                group = group.parentElement?.closest(".ag-group")
              ) {
                const title = group
                  .querySelector(":scope > .ag-group-title-bar")
                  ?.textContent?.trim();
                if (title) titles.unshift(title);
              }
              return titles;
            },
            bounds = (element) => {
              const rect = element.getBoundingClientRect(),
                panel = element
                  .closest(".ag-chart-menu-panel")
                  ?.getBoundingClientRect();
              return rect.width && rect.height
                ? {
                    x: rect.x - (panel?.x ?? 0),
                    y: rect.y - (panel?.y ?? 0),
                    width: rect.width,
                    height: rect.height,
                  }
                : undefined;
            },
            groups = [...panel.querySelectorAll(".ag-group-title-bar")]
              .map((el) => el.textContent.trim())
              .filter(Boolean),
            fields = [...panel.querySelectorAll(".ag-labeled")]
              .map((el) => {
                const label = el
                  .querySelector(".ag-label")
                  ?.textContent?.trim();
                if (!label) return;
                const input = el.querySelector("input"),
                  picker = el.querySelector("[role=combobox]"),
                  color = el.querySelector(".ag-color-picker-value"),
                  toolbar = el.closest(".ag-group-toolbar"),
                  styles = getComputedStyle(el);
                return {
                  label,
                  path: path(el),
                  type: color
                    ? "color"
                    : (input?.type ?? picker?.getAttribute("role") ?? ""),
                  value:
                    input?.type === "checkbox"
                      ? input.checked
                      : (color?.textContent ??
                        input?.value ??
                        picker?.textContent.trim()),
                  disabled:
                    input?.disabled ??
                    picker?.getAttribute("aria-disabled") === "true",
                  hiddenToolbar: !!toolbar?.classList.contains("ag-hidden"),
                  bounds: bounds(el),
                  font: {
                    family: styles.fontFamily,
                    size: styles.fontSize,
                    weight: styles.fontWeight,
                    color: styles.color,
                  },
                  min: input?.min || undefined,
                  max: input?.max || undefined,
                  step: input?.step || undefined,
                  reference: el.getAttribute("data-ref") || undefined,
                };
              })
              .filter(Boolean);
          return {
            groups,
            fields,
            groupDetails: [
              ...panel.querySelectorAll(".ag-group-title-bar"),
            ].map((element) => ({
              title: element.textContent?.trim(),
              path: path(element),
              expanded: element.getAttribute("aria-expanded"),
              bounds: bounds(element),
            })),
          };
        });
      }
      process.stdout.write(
        `${dataset} ${type}: ${cases[type].shapes.length} vectors\n`,
      );
    }
    captures.datasets[dataset] = cases;
  }
  await writeFile(
    values.output,
    JSON.stringify(values.tooltips ? captures.datasets : captures, null, 2) +
      "\n",
  );
} finally {
  await browser.close();
}
