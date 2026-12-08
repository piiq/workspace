import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";

const source = JSON.parse(
  readFileSync(
    process.env.WORKSPACE_CHART_SOURCE_FIGURE_AXES ??
      new URL("./fixtures/source-figure-axes.json", import.meta.url),
    "utf8",
  ),
);

for (const name of [
  "primary-bottom-left",
  "primary-top-right",
  "secondary-bottom-left",
  "two-bottom-left",
  "all-bottom-left",
])
  test(`conventional ${name} domains and painted points match original Workspace`, async ({
    page,
  }) => {
    await page.goto("/tests/charts/renderer.html");
    await page.waitForFunction(() => window["chart"]);
    const actual = await page.evaluate(async (name) => {
      const chart = window["chart"];
      await chart.ready;
      document.getElementById("root")!.style.cssText =
        "width:600px;height:400px";
      chart.setData(
        [
          { sector: "Alpha", price: 10, volume: 100, change: 3 },
          { sector: "Beta", price: -5, volume: 200, change: -2 },
          { sector: "Gamma", price: 20, volume: 300, change: 4 },
        ],
        [
          { field: "sector", headerName: "Sector", chartDataType: "category" },
          ...["price", "volume", "change"].map((field) => ({
            field,
            headerName: field[0].toUpperCase() + field.slice(1),
            cellDataType: "number",
            chartDataType: "series",
          })),
        ],
      );
      chart.update({
        chartType: "customCombo",
        category: "sector",
        series: ["price", "volume", "change"],
      });
      await chart.ready;
      const model = chart.getModel();
      if (!name.startsWith("primary"))
        model.seriesChartTypes = model.series.map((field) => ({
          colId: field,
          chartType: "line",
          secondaryAxis:
            field === "volume" ||
            name.startsWith("all") ||
            (name.startsWith("two") && field === "price"),
        }));
      if (name.endsWith("top-right")) {
        model.options.axes.x.position = "top";
        model.options.axes.y.position = "right";
      }
      chart.update(model);
      await chart.ready;
      const element = document.querySelector(".workspace-chart-plot") as any,
        layout = element._fullLayout,
        box = element.getBoundingClientRect(),
        outer = document.getElementById("root")!.getBoundingClientRect();
      return {
        plot: {
          x: box.x - outer.x + layout._size.l,
          y: box.y - outer.y + layout._size.t,
          width: layout._size.w,
          height: layout._size.h,
        },
        axes: [
          layout.yaxis.range,
          ...(layout.yaxis2 ? [layout.yaxis2.range] : []),
          ...(layout.yaxis3 ? [layout.yaxis3.range] : []),
        ],
        series: element.calcdata.map((items: any[]) => {
          const trace = items[0].trace,
            x = layout[`xaxis${(trace.xaxis ?? "x").slice(1)}`],
            y = layout[`yaxis${(trace.yaxis ?? "y").slice(1)}`];
          return {
            field: trace.customdata[0].field,
            points: items.map((item) => ({
              x: x.l2p(item.x),
              y: y.l2p(item.y),
            })),
          };
        }),
      };
    }, name);
    const expected = source[name];
    expect(actual.plot).toEqual(expected.plot);
    expect(actual.axes).toEqual(
      expected.axes
        .filter((axis) => axis.type === "number")
        .map((axis) => axis.domain),
    );
    for (const [index, series] of actual.series.entries()) {
      expect(series.field).toBe(expected.series[index].field);
      for (const [pointIndex, point] of series.points.entries())
        for (const coordinate of ["x", "y"])
          expect(
            Math.abs(
              point[coordinate] -
                expected.series[index].points[pointIndex][coordinate],
            ),
          ).toBeLessThan(0.00501);
    }
  });

for (const type of ["line", "groupedColumn"])
  for (const categoryType of ["number", "time"])
    test(`conventional ${type} ${categoryType} Axis Type matches original UI`, async ({
      page,
    }) => {
      await page.goto("/tests/charts/renderer.html");
      await page.waitForFunction(() => window["chart"]);
      const actual = await page.evaluate(
        async ({ type, categoryType }) => {
          const chart = window["chart"],
            root = document.getElementById("root")!;
          await chart.ready;
          root.style.cssText = "width:600px;height:400px";
          const values =
            categoryType === "number"
              ? [1, 10, 20]
              : [
                  Date.UTC(2026, 0, 1),
                  Date.UTC(2026, 0, 10),
                  Date.UTC(2026, 1, 1),
                ];
          chart.setData(
            values.map((sector, i) => ({
              sector,
              price: [10, -5, 20][i],
              volume: (i + 1) * 100,
              change: [3, -2, 4][i],
            })),
            [
              { field: "sector", chartDataType: "category" },
              ...["price", "volume", "change"].map((field) => ({
                field,
                cellDataType: "number",
                chartDataType: "series",
              })),
            ],
          );
          chart.update({
            chartType: type,
            category: "sector",
            series: ["price", "volume", "change"],
          });
          await chart.ready;
          const model = chart.getModel();
          model.options.axes.x.type = categoryType;
          chart.update(model);
          await chart.ready;
          const element = document.querySelector(
              ".workspace-chart-plot",
            ) as any,
            layout = element._fullLayout,
            box = element.getBoundingClientRect(),
            outer = root.getBoundingClientRect();
          return {
            plot: {
              x: box.x - outer.x + layout._size.l,
              y: box.y - outer.y + layout._size.t,
              width: layout._size.w,
              height: layout._size.h,
            },
            domain: layout.xaxis.range.map((value) =>
              categoryType === "time" ? +new Date(value) : Number(value),
            ),
            points: element.calcdata.map((items: any[]) =>
              items.map((item) => ({
                x: layout.xaxis.l2p(item.x ?? item.p),
                y: layout.yaxis.l2p(item.y ?? item.s),
              })),
            ),
            bars: [...element.querySelectorAll(".barlayer .trace")].map(
              (trace: Element) =>
                [...trace.querySelectorAll<SVGPathElement>(".point path")].map(
                  (path) => {
                    const b = path.getBBox();
                    return { x: b.x, y: b.y, width: b.width, height: b.height };
                  },
                ),
            ),
          };
        },
        { type, categoryType },
      );
      const expected = source[`${type}-${categoryType}`];
      expect.soft(actual.plot).toEqual(expected.plot);
      expect.soft(actual.domain).toEqual(expected.axes[0].domain);
      if (type === "line")
        for (const [series, points] of actual.points.entries())
          for (const [index, point] of points.entries())
            for (const coordinate of ["x", "y"])
              expect
                .soft(
                  Math.abs(
                    point[coordinate] -
                      expected.series[series].points[index][coordinate],
                  ),
                )
                .toBeLessThan(0.00501);
      else
        for (const [series, bars] of actual.bars.entries())
          for (const [index, bar] of bars.entries()) {
            const source = expected.series[series].points[index];
            expect.soft(bar).toEqual({
              x: Math.round(source.x),
              y: Math.round(source.y),
              width: Math.max(
                1,
                Math.round(source.x + source.width) - Math.round(source.x),
              ),
              height: Math.max(
                1,
                Math.round(source.y + source.height) - Math.round(source.y),
              ),
            });
          }
    });
