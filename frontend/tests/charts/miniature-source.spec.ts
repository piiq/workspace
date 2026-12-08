import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
const source = JSON.parse(
  readFileSync(
    process.env.WORKSPACE_CHART_MINIATURE_SOURCE_LAYOUTS ??
      new URL("./fixtures/source-miniature-layouts.json", import.meta.url),
    "utf8",
  ),
);
const continuousSource = JSON.parse(
  readFileSync(
    process.env.WORKSPACE_CHART_CONTINUOUS_SOURCE_LAYOUTS ??
      new URL("./fixtures/source-continuous-layouts.json", import.meta.url),
    "utf8",
  ),
);
for (const type of ["rangeArea", "rangeBar"])
  test(`${type} miniature matches source nonuniform numeric categories`, async ({
    page,
  }) => {
    await page.goto("/tests/charts/renderer.html");
    await page.waitForFunction(() => window["chart"]);
    await page.evaluate(async (type) => {
      document.getElementById("root")!.style.cssText =
        "width:600px;height:400px";
      const chart = window["chart"],
        categories =
          type === "rangeArea" ? [1, 2, 100] : [1, 1, 2, 2, 100, 100],
        values = type === "rangeArea" ? [10, 5, 20] : [10, 20, 5, 15, 20, 25];
      chart.setData(
        categories.map((sector, i) => ({ sector, price: values[i] })),
        [
          {
            field: "sector",
            headerName: "Sector",
            chartDataType: "category",
            cellDataType: "number",
          },
          {
            field: "price",
            headerName: "Price",
            chartDataType: "series",
            cellDataType: "number",
          },
        ],
      );
      chart.update({ chartType: type, series: ["price"] });
      await chart.ready;
      const model = chart.getModel();
      model.options.navigator = {
        enabled: true,
        miniChart: true,
        height: 18,
        min: 0,
        max: 1,
      };
      model.options.axes.x.type = "number";
      chart.update(model);
      await chart.ready;
    }, type);
    const mini = page.locator(".workspace-chart-mini .workspace-chart-scene");
    await expect(mini).toBeVisible();
    const actual = await mini.evaluate((element: any) => ({
      scene: element.__scene,
      paths: [...element.querySelectorAll("path[data-scene-mark]")].map(
        (path: any) => {
          const r = path.getBBox();
          return { x: r.x, y: r.y, width: r.width, height: r.height };
        },
      ),
    }));
    expect(actual.scene.plot.height).toBe(18);
    const expected = continuousSource[`${type}:number`].mini;
    expect(actual.scene.plot).toEqual(expected.plot);
    expect(actual.scene.domains.x).toEqual(
      expected.axes.find((axis: any) => axis.position === "bottom").domain,
    );
    if (type === "rangeArea") {
      const points = [
        ...actual.scene.nodes
          .find((node: any) => node.kind === "path" && node.mark === undefined)
          .d.matchAll(/[ML]([^,]+),([^MLZ]+)/g),
      ]
        .slice(0, 3)
        .map((m: any) => ({ x: Number(m[1]), y: Number(m[2]) }));
      const native = expected.series[0].nodes
        .filter((node: any) => node.itemId === "high")
        .map((node: any) => node.point);
      for (const [index, point] of points.entries()) {
        expect(point.x).toBeCloseTo(native[index].x, 6);
        expect(point.y).toBeCloseTo(native[index].y, 6);
      }
      expect(
        actual.scene.nodes
          .filter((node: any) => node.kind === "text")
          .map((node: any) => node.text),
      ).toEqual(
        expected.axes
          .find((axis: any) => axis.position === "bottom")
          .labels.map((label: any) => label.text),
      );
    } else {
      expect(actual.paths).toEqual(expected.series[0].paint);
    }
  });
test("Miniature preserves the original empty time axis for ISO statistical categories", async ({
  page,
}) => {
  await page.goto("/tests/charts/renderer.html");
  await page.waitForFunction(() => window["chart"]);
  await page.evaluate(async () => {
    const chart = window["chart"];
    chart.setData(
      [1, 2, 3].map((m, i) => ({
        date: `2026-0${m}-01`,
        price: [10, -5, 20][i],
      })),
      [
        { field: "date", headerName: "Date", chartDataType: "category" },
        {
          field: "price",
          headerName: "Price",
          chartDataType: "series",
          cellDataType: "number",
        },
      ],
    );
    chart.update({
      chartType: "rangeArea",
      category: "date",
      series: ["price"],
    });
    await chart.ready;
    const model = chart.getModel();
    model.options.navigator = {
      enabled: true,
      miniChart: true,
      height: 18,
      min: 0,
      max: 1,
    };
    model.options.axes.x.type = "time";
    chart.update(model);
    await chart.ready;
  });
  const mini = page.locator(".workspace-chart-mini .workspace-chart-scene");
  await expect(mini).toBeVisible();
  expect(
    await mini.evaluate((element: any) => ({
      nodes: element.__scene.nodes,
      marks: element.__scene.marks,
      x: element.__scene.domains.x,
    })),
  ).toEqual({ nodes: [], marks: [], x: [] });
});
for (const [name, type] of Object.entries({
  "Range Bar": "rangeBar",
  "Range Area": "rangeArea",
  "Box Plot": "boxPlot",
  Waterfall: "waterfall",
  Heatmap: "heatmap",
  "Grouped Bar": "groupedBar",
}))
  test(`${name} miniature matches original series family and full-data geometry`, async ({
    page,
  }, info) => {
    await page.goto("/tests/charts/renderer.html");
    await page.waitForFunction(() => window["chart"]);
    await page.evaluate(async (type) => {
      document.getElementById("root")!.style.cssText =
        "width:600px;height:400px";
      const rows = [
          { sector: "Alpha", price: 10 },
          { sector: "Beta", price: -5 },
          { sector: "Gamma", price: 20 },
        ],
        columns = [
          { field: "sector", headerName: "Sector", chartDataType: "category" },
          {
            field: "price",
            headerName: "Price",
            chartDataType: "series",
            cellDataType: "number",
          },
        ];
      window["chart"].setData(rows, columns);
      window["chart"].update({
        chartType: type,
        category: "sector",
        series: ["price"],
      });
      await window["chart"].ready;
      const model = window["chart"].getModel();
      model.options.navigator = {
        enabled: true,
        miniChart: true,
        height: 18,
        min: 0,
        max: 1,
      };
      window["chart"].update(model);
      await window["chart"].ready;
    }, type);
    const root = page.locator(".workspace-chart-mini .workspace-chart-scene");
    await expect(root).toBeVisible();
    const actual = await root.evaluate((el: any) => {
      const s = el.__scene;
      return {
        plot: s.plot,
        domains: s.domains,
        marks: s.marks,
        nodes: s.nodes,
        paths: [...el.querySelectorAll("path[data-scene-mark]")].map(
          (p: any) => {
            const r = p.getBBox();
            return { x: r.x, y: r.y, width: r.width, height: r.height };
          },
        ),
      };
    });
    await info.attach("scene", {
      body: JSON.stringify(actual, null, 2),
      contentType: "application/json",
    });
    expect(actual.plot.x).toBe(0);
    expect(actual.plot.y).toBe(0);
    expect(actual.plot.height).toBe(18);
    expect(actual.plot.width).toBeCloseTo(source[name].module.width, 5);
    if (type === "groupedBar") {
      expect(actual.nodes).toEqual([]);
      return;
    }
    const labels = actual.nodes.filter((n: any) => n.kind === "text");
    expect(labels.map((n: any) => n.font.fontSize)).toEqual(
      labels.map(() => 10),
    );
    const expected = source[name].series[0].nodes;
    if (type === "heatmap") {
      const cells = actual.nodes.filter((n: any) => n.kind === "path");
      expect(cells).toHaveLength(3);
      expect(cells.map((n: any) => n.paint.fill)).toEqual([
        "black",
        "black",
        "black",
      ]);
      expect(labels.map((n: any) => n.text)).toEqual(["Price"]);
    } else if (type !== "rangeArea") {
      expect(actual.marks).toHaveLength(expected.length);
      if (type === "waterfall" || type === "rangeBar")
        for (const [index, node] of expected.entries()) {
          const path = actual.paths[index];
          expect(path.x).toBeCloseTo(node.x, 5);
          expect(path.y).toBeCloseTo(node.y, 5);
          expect(path.width).toBeCloseTo(
            type === "waterfall" ? Math.round(node.width) : node.width,
            5,
          );
          expect(path.height).toBeCloseTo(node.height, 5);
        }
    }
  });
test("Miniature keeps the full dataset, retains source style inheritance and ignores main hidden series", async ({
  page,
}) => {
  await page.goto("/tests/charts/renderer.html");
  await page.waitForFunction(() => window["chart"]);
  await page.evaluate(async () => {
    const chart = window["chart"];
    chart.update({ chartType: "rangeArea", series: ["price"] });
    await chart.ready;
    const model = chart.getModel();
    model.options.navigator = {
      enabled: true,
      miniChart: true,
      height: 18,
      min: 0.2,
      max: 0.6,
    };
    Object.assign(model.options.series.price, {
      fill: "#ff0000",
      stroke: "#00ff00",
      strokeWidth: 5,
      visible: false,
      labels: true,
      markers: true,
    });
    chart.update(model);
    await chart.ready;
  });
  const mini = page.locator(".workspace-chart-mini .workspace-chart-scene");
  await expect(mini).toBeVisible();
  const scene = await mini.evaluate((element: any) => ({
    plot: element.__scene.plot,
    marks: element.__scene.marks,
    nodes: element.__scene.nodes,
  }));
  expect(scene.plot.height).toBe(18);
  expect(scene.marks.length).toBeGreaterThan(0);
  const area = scene.nodes.find(
    (node: any) => node.kind === "path" && node.paint.fill === "#ff0000",
  );
  expect(area.paint.stroke).toBe("#00ff00");
  expect(area.paint.strokeWidth).toBe(5);
  expect(
    scene.nodes
      .filter((node: any) => node.kind === "text")
      .every((node: any) => node.font.fontSize === 10),
  ).toBe(true);
  const total = scene.marks.length;
  await page.evaluate(async () => {
    const chart = window["chart"],
      model = chart.getModel();
    model.options.navigator.min = 0.5;
    model.options.navigator.max = 0.8;
    chart.update(model);
    await chart.ready;
  });
  expect(
    await mini.evaluate((element: any) => element.__scene.marks.length),
  ).toBe(total);
});
test("Changing chart families removes the previous miniature renderer", async ({
  page,
}) => {
  await page.goto("/tests/charts/renderer.html");
  await page.waitForFunction(() => window["chart"]);
  await page.evaluate(async () => {
    const chart = window["chart"],
      model = chart.getModel();
    model.options.navigator = {
      enabled: true,
      miniChart: true,
      height: 18,
      min: 0,
      max: 1,
    };
    chart.update(model);
    await chart.ready;
  });
  const mini = page.locator(".workspace-chart-mini");
  await expect
    .poll(() =>
      mini.evaluate(
        (el: any) =>
          !!el.querySelector(".workspace-chart-mini-plot")?._fullLayout,
      ),
    )
    .toBeTruthy();
  await page.evaluate(async () => {
    const model = window["chart"].getModel();
    model.chartType = "rangeBar";
    window["chart"].update(model);
    await window["chart"].ready;
  });
  await expect(mini.locator(".workspace-chart-scene")).toBeVisible();
  await expect(mini.locator(".workspace-chart-mini-plot")).toHaveCount(0);
  await page.evaluate(async () => {
    const model = window["chart"].getModel();
    model.chartType = "line";
    window["chart"].update(model);
    await window["chart"].ready;
  });
  await expect
    .poll(() =>
      mini.evaluate(
        (el: any) =>
          !!el.querySelector(".workspace-chart-mini-plot")?._fullLayout,
      ),
    )
    .toBeTruthy();
  await expect(mini.locator(".workspace-chart-scene")).toHaveCount(0);
});
test("Miniature inherits numeric bounds and the source waterfall reverse axis", async ({
  page,
}) => {
  await page.goto("/tests/charts/renderer.html");
  await page.waitForFunction(() => window["chart"]);
  await page.evaluate(async () => {
    document.getElementById("root")!.style.cssText = "width:600px;height:400px";
    const chart = window["chart"];
    chart.setData(
      [
        { sector: "Alpha", price: 10 },
        { sector: "Beta", price: -5 },
        { sector: "Gamma", price: 20 },
      ],
      [
        { field: "sector", headerName: "Sector", chartDataType: "category" },
        {
          field: "price",
          headerName: "Price",
          chartDataType: "series",
          cellDataType: "number",
        },
      ],
    );
    chart.update({ chartType: "waterfall", series: ["price"] });
    await chart.ready;
    const model = chart.getModel();
    model.options.navigator = {
      enabled: true,
      miniChart: true,
      height: 18,
      min: 0,
      max: 1,
    };
    model.options.axes.x.reverse = true;
    chart.update(model);
    await chart.ready;
  });
  const mini = page.locator(".workspace-chart-mini .workspace-chart-scene");
  await expect(mini).toBeVisible();
  const positions = await mini.evaluate((element: any) => {
    const box = element.getBoundingClientRect();
    return [...element.querySelectorAll("path[data-scene-mark]")].map(
      (path: any) => {
        const r = path.getBBox(),
          m = path.getScreenCTM(),
          a = new DOMPoint(r.x, r.y).matrixTransform(m),
          b = new DOMPoint(r.x + r.width, r.y + r.height).matrixTransform(m);
        return Math.min(a.x, b.x) - box.x;
      },
    );
  });
  expect(positions).toEqual(
    source.Waterfall.series[0].nodes.map((node: any) => node.x).reverse(),
  );
  await page.evaluate(async () => {
    const chart = window["chart"],
      model = chart.getModel();
    model.options.axes.y.min = 0;
    model.options.axes.y.max = 100;
    chart.update(model);
    await chart.ready;
  });
  expect(
    await mini.evaluate((element: any) => element.__scene.domains.y),
  ).toEqual([0, 100]);
});
for (const [name, type] of Object.entries({
  "Grouped Column": "groupedColumn",
  Line: "line",
  Area: "area",
  Scatter: "scatter",
  Histogram: "histogram",
}))
  test(`${name} miniature uses original raw numeric domains and exact plot extent`, async ({
    page,
  }, info) => {
    await page.goto("/tests/charts/renderer.html");
    await page.waitForFunction(() => window["chart"]);
    await page.evaluate(async (type) => {
      document.getElementById("root")!.style.cssText =
        "width:600px;height:400px";
      const rows = [
          { sector: "Alpha", price: 10, volume: 100 },
          { sector: "Beta", price: -5, volume: 200 },
          { sector: "Gamma", price: 20, volume: 300 },
        ],
        columns = [
          { field: "sector", headerName: "Sector", chartDataType: "category" },
          ...["price", "volume"].map((field) => ({
            field,
            headerName: field === "price" ? "Price" : "Volume",
            chartDataType: "series",
            cellDataType: "number",
          })),
        ];
      window["chart"].setData(rows, columns);
      window["chart"].update({
        chartType: type,
        category: "sector",
        series: type === "scatter" ? ["price", "volume"] : ["price"],
      });
      await window["chart"].ready;
      const model = window["chart"].getModel();
      model.options.navigator = {
        enabled: true,
        miniChart: true,
        height: 18,
        min: 0,
        max: 1,
      };
      window["chart"].update(model);
      await window["chart"].ready;
    }, type);
    const plot = page.locator(".workspace-chart-mini");
    await expect
      .poll(() =>
        plot.evaluate((el: any) =>
          el._fullLayout
            ? true
            : !!el.querySelector(".js-plotly-plot")?._fullLayout,
        ),
      )
      .toBeTruthy();
    const actual = await plot.evaluate((el: any) => {
      const p = el._fullLayout ? el : el.querySelector(".js-plotly-plot"),
        l = p._fullLayout;
      return {
        size: l._size,
        x: l.xaxis.range,
        y: l.yaxis.range,
        traces: p.data,
      };
    });
    await info.attach("plot", {
      body: JSON.stringify(actual, null, 2),
      contentType: "application/json",
    });
    expect(actual.size.h).toBe(18);
    expect(actual.size.w).toBeCloseTo(source[name].module.width, 5);
    const x = source[name].axes.find((axis: any) => axis.position === "bottom"),
      y = source[name].axes.find((axis: any) => axis.position === "left");
    expect(actual.y).toEqual(y.domain);
    if (x.type === "number") expect(actual.x).toEqual(x.domain);
  });
