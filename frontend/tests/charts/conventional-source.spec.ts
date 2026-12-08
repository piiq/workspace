import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";

const reference = JSON.parse(
  readFileSync(
    process.env.WORKSPACE_CHART_SOURCE_LAYOUTS ??
      new URL("./fixtures/source-specialized-layouts.json", import.meta.url),
    "utf8",
  ),
);
const types = [
  "groupedColumn",
  "stackedColumn",
  "normalizedColumn",
  "groupedBar",
  "stackedBar",
  "normalizedBar",
  "line",
  "stackedLine",
  "normalizedLine",
  "area",
  "stackedArea",
  "normalizedArea",
  "scatter",
  "bubble",
  "histogram",
  "columnLineCombo",
  "areaColumnCombo",
  "customCombo",
];

for (const dataset of ["base", "repeated"] as const)
  for (const type of types)
    test(`${type} ${dataset} rendered domains, bounds and data positions match original Workspace`, async ({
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
          const el = document.querySelector(".workspace-chart-plot") as any,
            outer = root.getBoundingClientRect(),
            box = el.getBoundingClientRect(),
            layout = el._fullLayout,
            plot = layout._size;
          return {
            plot: {
              x: box.x - outer.x + layout.xaxis._offset,
              y: box.y - outer.y + layout.yaxis._offset,
              width: layout.xaxis._length,
              height: layout.yaxis._length,
            },
            axes: [
              { position: "bottom", domain: layout.xaxis.range },
              { position: "left", domain: layout.yaxis.range },
            ],
            series: el.calcdata.map((items: any[], index: number) => ({
              type: el._fullData[index].type,
              points: items.map((item) => ({
                x: layout.xaxis.l2p(item.x),
                y: layout.yaxis.l2p(item.y),
                size: item.ms ?? el._fullData[index].marker?.size,
              })),
            })),
            bars: Array.from(el.querySelectorAll(".barlayer .trace")).map(
              (trace: any) =>
                Array.from(trace.querySelectorAll(".point path")).map(
                  (path: SVGGraphicsElement) => {
                    const b = path.getBBox();
                    return { x: b.x, y: b.y, width: b.width, height: b.height };
                  },
                ),
            ),
          };
        },
        { dataset, type },
      );
      await info.attach("rendered-geometry", {
        body: JSON.stringify(actual),
        contentType: "application/json",
      });
      const source = reference.datasets[dataset][type];
      expect.soft(actual.plot, `${type} plot`).toEqual(source.plot);
      for (const axis of source.axes.filter(
        (axis: any) => axis.type === "number",
      ))
        expect
          .soft(
            actual.axes.find((item) => item.position === axis.position)!.domain,
            `${type} ${axis.position} domain`,
          )
          .toEqual(axis.domain);
      if (type === "histogram") {
        expect.soft(actual.bars[0]).toHaveLength(source.series[0].nodes.length);
      } else {
        expect.soft(actual.series).toHaveLength(source.series.length);
        for (const [index, series] of source.series.entries()) {
          if (series.type === "bar") {
            continue;
          } else {
            expect
              .soft(actual.series[index]?.points)
              .toHaveLength(series.nodes.length);
            for (const [i, node] of series.nodes.entries()) {
              for (const key of ["x", "y"] as const)
                expect
                  .soft(
                    Math.abs(
                      actual.series[index]?.points[i]?.[key] - node.point[key],
                    ),
                    `${type} point${index}:${i} ${key}`,
                  )
                  .toBeLessThanOrEqual(0.00501);
              if (type === "scatter" || type === "bubble")
                expect
                  .soft(
                    actual.series[index]?.points[i]?.size,
                    `${type} marker${i}`,
                  )
                  .toBeCloseTo(node.point.size, 4);
            }
          }
        }
      }
      const barColors = source.series.map((series: any, index: number) =>
        ["bar", "histogram"].includes(series.type)
          ? ["#5090dc", "#ffa03a", "#459d55"][index]
          : null,
      );
      const expectedBars = source.shapes.filter(
        (shape: any) =>
          shape.tag === "path" && barColors.includes(shape.attrs.fill),
      );
      const bars = actual.bars.flat();
      expect.soft(bars).toHaveLength(expectedBars.length);
      for (const [index, bar] of bars.entries()) {
        const expected = expectedBars[index];
        for (const key of ["x", "y", "width", "height"] as const)
          expect
            .soft(
              bar[key] +
                (key === "x" ? actual.plot.x : key === "y" ? actual.plot.y : 0),
              `${type} painted bar${index} ${key}`,
            )
            .toBeCloseTo(expected[key], 1);
      }
    });
