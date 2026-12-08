import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
const reference = JSON.parse(
  readFileSync(
    process.env.WORKSPACE_CHART_SOURCE_LAYOUTS ??
      new URL("./fixtures/source-specialized-layouts.json", import.meta.url),
    "utf8",
  ),
);
for (const dataset of ["base", "repeated"])
  for (const type of [
    "radarLine",
    "radarArea",
    "radialColumn",
    "radialBar",
    "nightingale",
  ])
    test(`${type} ${dataset} actual polar scene matches original data, bounds and labels`, async ({
      page,
    }, info) => {
      await page.goto(
        `/tests/charts/renderer.html${reference.profile === "stock" ? "?profile=stock" : ""}`,
      );
      await page.waitForFunction(() => window["chart"]);
      const actual = await page.evaluate(
        async ({ dataset, type }) => {
          const chart = window["chart"],
            root = document.getElementById("root")!;
          root.style.cssText = "width:600px;height:400px";
          const rows =
            dataset === "repeated"
              ? [10, 20, -5, 15, 30].map((price, id) => ({
                  sector: id < 3 ? "Alpha" : "Beta",
                  price,
                  volume: (id + 1) * 100,
                  change: id + 1,
                }))
              : [
                  { sector: "Alpha", price: 10, volume: 100, change: 3 },
                  { sector: "Beta", price: -5, volume: 200, change: -2 },
                  { sector: "Gamma", price: 20, volume: 300, change: 4 },
                ];
          chart.setData(rows, [
            {
              field: "sector",
              headerName: "Sector",
              chartDataType: "category",
            },
            ...["price", "volume", "change"].map((field) => ({
              field,
              headerName: field[0].toUpperCase() + field.slice(1),
              chartDataType: "series",
              cellDataType: "number",
            })),
          ]);
          chart.update({
            chartType: type,
            category: "sector",
            series: ["price", "volume", "change"],
          });
          await chart.ready;
          await new Promise((resolve) => requestAnimationFrame(resolve));
          await chart.ready;
          const host = document.querySelector(".workspace-chart-scene") as any,
            scene = host.__scene,
            outer = root.getBoundingClientRect(),
            box = host.getBoundingClientRect(),
            dx = box.x - outer.x,
            dy = box.y - outer.y,
            svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
          document.body.append(svg);
          svg.style.cssText = "position:fixed;left:-10000px;top:0";
          const shapes = [];
          for (const node of scene.nodes) {
            if (node.kind !== "path" || !node.paint.fill) continue;
            const path = document.createElementNS(
              "http://www.w3.org/2000/svg",
              "path",
            );
            path.setAttribute("d", node.d);
            svg.append(path);
            const b = path.getBBox();
            if (b.width && b.height)
              shapes.push({
                x: b.x + dx,
                y: b.y + dy,
                width: b.width,
                height: b.height,
                fill: node.paint.fill,
                stroke: node.paint.stroke,
                strokeWidth: node.paint.strokeWidth ?? 0,
                fillOpacity: node.paint.fillOpacity ?? 1,
              });
          }
          svg.remove();
          return {
            plot: { ...scene.plot, x: scene.plot.x + dx, y: scene.plot.y + dy },
            polar: {
              ...scene.domains.polar,
              cy: scene.domains.polar.cy + dy,
              cx: scene.domains.polar.cx + dx,
            },
            shapes,
            marks: scene.marks,
            labels: scene.nodes
              .filter((node) => node.kind === "text")
              .map((node) => ({
                text: node.text,
                x: node.x + dx,
                y: node.y + dy,
                fontSize: node.font.fontSize,
                fontFamily: node.font.fontFamily,
                fill: node.font.color,
                anchor:
                  node.align === "right"
                    ? "end"
                    : node.align === "left"
                      ? "start"
                      : "middle",
              })),
          };
        },
        { dataset, type },
      );
      const expected = reference.datasets[dataset][type];
      await info.attach("actual-polar", {
        body: JSON.stringify(actual, null, 2),
        contentType: "application/json",
      });
      expect(actual.plot).toEqual(expected.plot);
      expect(actual.polar.radius).toBe(expected.series[0].radius);
      const shapes = expected.shapes.filter(
        (shape) =>
          shape.attrs.fill &&
          shape.attrs.fill !== "none" &&
          shape.width &&
          shape.height,
      );
      expect(actual.shapes).toHaveLength(shapes.length);
      for (const [index, shape] of shapes.entries()) {
        for (const key of ["x", "y", "width", "height"])
          expect
            .soft(actual.shapes[index][key], `${type} ${index} ${key}`)
            .toBeCloseTo(shape[key], 3);
        expect.soft(actual.shapes[index].fill).toBe(shape.attrs.fill);
      }
      const labels = expected.labels.filter(
        (label) => !["Price", "Volume", "Change"].includes(label.text),
      );
      expect(actual.labels).toHaveLength(labels.length);
      for (const label of labels) {
        const candidate = actual.labels.find(
          (actual) =>
            actual.text === label.text &&
            Math.abs(actual.x - label.x) < 0.001 &&
            Math.abs(actual.y - label.y) < 0.001,
        );
        expect
          .soft(candidate, `${label.text}@${label.x},${label.y}`)
          .toBeDefined();
      }
    });
