import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
const reference = JSON.parse(
  readFileSync(
    process.env.WORKSPACE_CHART_SOURCE_LAYOUTS ??
      new URL("./fixtures/source-specialized-layouts.json", import.meta.url),
    "utf8",
  ),
);
const cases = ["funnel", "coneFunnel", "pyramid"] as const;
for (const dataset of ["base", "repeated"] as const)
  for (const type of cases)
    test(`${type} ${dataset} actual scene matches original Workspace paint and label geometry`, async ({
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
          const data =
            dataset === "repeated"
              ? [10, 20, -5, 15, 30].map((price, id) => ({
                  id,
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
          chart.setData(data, [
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
          while (true) {
            const element = document.querySelector(
                ".workspace-chart-scene",
              ) as any,
              area = document.querySelector(
                ".workspace-chart-plot-area",
              ) as HTMLElement;
            if (
              element?.__scene?.width === area.clientWidth &&
              element?.__scene?.height === area.clientHeight
            )
              break;
            await new Promise((resolve) => requestAnimationFrame(resolve));
            await chart.ready;
          }
          const scene = (
              document.querySelector(".workspace-chart-scene") as any
            ).__scene,
            svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
          svg.setAttribute("width", "600");
          svg.setAttribute("height", "400");
          svg.style.cssText =
            "position:fixed;left:-10000px;top:0;visibility:hidden";
          document.body.append(svg);
          const color = document.createElement("canvas").getContext("2d")!,
            shapes = [];
          for (const node of scene.nodes) {
            if (node.kind !== "path" || !node.paint.fill) continue;
            const path = document.createElementNS(
              "http://www.w3.org/2000/svg",
              "path",
            );
            path.setAttribute("d", node.d);
            if (node.transform) path.setAttribute("transform", node.transform);
            svg.append(path);
            const b = path.getBBox(),
              m = path.getCTM()!,
              a = new DOMPoint(b.x, b.y).matrixTransform(m),
              z = new DOMPoint(b.x + b.width, b.y + b.height).matrixTransform(
                m,
              );
            if (!b.width || !b.height) continue;
            color.fillStyle = node.paint.fill;
            shapes.push({
              x: Math.min(a.x, z.x),
              y: Math.min(a.y, z.y),
              width: Math.abs(z.x - a.x),
              height: Math.abs(z.y - a.y),
              fill: color.fillStyle,
              fillOpacity: node.paint.fillOpacity ?? 1,
              strokeWidth: node.paint.strokeWidth ?? 0,
            });
          }
          svg.remove();
          return {
            plot: scene.plot,
            shapes,
            labels: scene.nodes
              .filter((node) => node.kind === "text")
              .map((node) => ({
                text: node.text,
                x: node.x,
                y: node.y,
                fontSize: `${node.font.fontSize}px`,
                fontFamily: node.font.fontFamily,
                fontWeight: String(node.font.fontWeight ?? 400),
                fill: node.font.color,
                anchor:
                  node.align === "right"
                    ? "end"
                    : node.align === "center"
                      ? "middle"
                      : "start",
              })),
          };
        },
        { dataset, type },
      );
      const source = reference.datasets[dataset][type];
      const expected = source.shapes
        .filter(
          (shape: any) =>
            shape.attrs.fill &&
            shape.attrs.fill !== "none" &&
            shape.width &&
            shape.height,
        )
        .map((shape: any) => ({
          x: shape.x,
          y: shape.y,
          width: shape.width,
          height: shape.height,
          fill: shape.attrs.fill,
          fillOpacity: Number(shape.attrs["fill-opacity"] ?? 1),
          strokeWidth: Number(shape.attrs["stroke-width"] ?? 0),
        }));
      expect(actual.plot).toEqual(source.plot);
      expect(actual.shapes).toHaveLength(expected.length);
      for (const [index, shape] of actual.shapes.entries()) {
        for (const key of ["x", "y", "width", "height"] as const)
          expect(shape[key], `${type} ${index} ${key}`).toBeCloseTo(
            expected[index][key],
            4,
          );
        expect(shape.fill, `${type} ${index}fill`).toBe(expected[index].fill);
        expect(shape.fillOpacity, `${type} ${index} opacity`).toBe(
          expected[index].fillOpacity,
        );
        expect(shape.strokeWidth, `${type} ${index} stroke`).toBe(
          expected[index].strokeWidth,
        );
      }
      expect(actual.labels).toHaveLength(source.labels.length);
      for (const [index, label] of actual.labels.entries()) {
        const native = source.labels[index];
        for (const key of [
          "text",
          "fontSize",
          "fontFamily",
          "fontWeight",
          "fill",
          "anchor",
        ] as const)
          expect(label[key], `${type} ${index} ${key}`).toBe(native[key]);
        expect(label.x).toBeCloseTo(native.x, 8);
        expect(label.y).toBeCloseTo(native.y, 8);
      }
      await info.attach("scene", {
        body: JSON.stringify(actual, null, 2),
        contentType: "application/json",
      });
    });
