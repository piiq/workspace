import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
const reference = JSON.parse(
  readFileSync(
    process.env.WORKSPACE_CHART_SOURCE_LAYOUTS ??
      new URL("./fixtures/source-specialized-layouts.json", import.meta.url),
    "utf8",
  ),
);
async function captureScene(
  page: any,
  {
    dataset = "base",
    type,
    nested = false,
    spacing = false,
    count = false,
    missing = false,
    constant = false,
    stock = false,
  }: {
    dataset?: string;
    type: string;
    nested?: boolean;
    spacing?: boolean;
    count?: boolean;
    missing?: boolean;
    constant?: boolean;
    stock?: boolean;
  },
) {
  await page.goto("/tests/charts/renderer.html");
  await page.waitForFunction(() => window["chart"]);
  return page.evaluate(
    async ({
      dataset,
      type,
      nested,
      spacing,
      count,
      missing,
      constant,
      stock,
    }) => {
      let chart = window["chart"];
      const root = document.getElementById("root")!;
      root.style.cssText = "width:600px;height:400px";
      const data = constant
        ? [
            { sector: "A", price: 100, volume: 100 },
            { sector: "B", price: 100, volume: 100 },
          ]
        : missing
          ? [
              { sector: "A", price: null, volume: 100 },
              { sector: "B", price: 10, volume: 100 },
              { sector: "C", price: 20, volume: null },
            ]
          : dataset === "repeated"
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
      if (stock) {
        const modulePath = "/src/lib/charts/createChart.tsx",
          { createChart } = await import(/* @vite-ignore */ modulePath);
        chart.destroyChart();
        chart = createChart(root, {
          data,
          columns: [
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
          ],
          model: {
            profile: "stock",
            chartType: type,
            category: "sector",
            series: ["price", "volume", "change"],
          },
          theme: "light",
        });
        window["chart"] = chart;
        await chart.ready;
      }
      chart.setData(
        data.map((row, id) => ({ ...row, date: `2026-0${id + 1}-01` })),
        [
          ...(nested
            ? [{ field: "date", headerName: "Date", chartDataType: "category" }]
            : []),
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
        ],
      );
      chart.update({
        chartType: type,
        category: "sector",
        categories: nested ? ["sector", "date"] : ["sector"],
        series: count
          ? []
          : missing || constant
            ? ["price", "volume"]
            : ["price", "volume", "change"],
      });
      await chart.ready;
      if (spacing) {
        const model = chart.getModel();
        chart.update({
          options: {
            ...model.options,
            series: {
              ...model.options.series,
              price: {
                ...model.options.series.price,
                groupPadding: 12,
                groupGap: 8,
                tilePadding: 10,
                tileGap: 4,
              },
            },
          },
        });
        await chart.ready;
      }
      await new Promise((resolve) => requestAnimationFrame(resolve));
      await chart.ready;
      while (true) {
        const element = document.querySelector(".workspace-chart-scene") as any,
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
      const scene = (document.querySelector(".workspace-chart-scene") as any)
          .__scene,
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
          z = new DOMPoint(b.x + b.width, b.y + b.height).matrixTransform(m);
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
    { dataset, type, nested, spacing, count, missing, constant, stock },
  );
}
const cases = ["heatmap", "treemap", "sunburst"] as const;
for (const dataset of ["base", "repeated"] as const)
  for (const type of cases)
    test(`${type} ${dataset} actual scene matches original Workspace paint and label geometry`, async ({
      page,
    }, info) => {
      const actual = await captureScene(page, {
        dataset,
        type,
        stock: reference.profile === "stock",
      });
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
        expect(label.x).toBeCloseTo(native.x, 4);
        expect(label.y).toBeCloseTo(native.y, 4);
      }
      await info.attach("scene", {
        body: JSON.stringify(actual, null, 2),
        contentType: "application/json",
      });
    });

const nestedReference = JSON.parse(
  readFileSync(
    process.env.WORKSPACE_CHART_HIERARCHY_SOURCE_LAYOUTS ??
      new URL("./fixtures/source-hierarchy-nested.json", import.meta.url),
    "utf8",
  ),
);
for (const variant of [
  "treemap",
  "treemapSpacing",
  "sunburst",
  "treemapCount",
  "sunburstCount",
  "treemapMissing",
  "heatmapMissing",
  "heatmapConstant",
])
  test(`${variant} nested category layout and source group/tile spacing`, async ({
    page,
  }, info) => {
    const type = variant.startsWith("treemap")
      ? "treemap"
      : variant.startsWith("heatmap")
        ? "heatmap"
        : "sunburst";
    const actual = await captureScene(page, {
      type,
      nested: ["treemap", "treemapSpacing", "sunburst"].includes(variant),
      spacing: variant === "treemapSpacing",
      count: variant.endsWith("Count"),
      missing: variant.endsWith("Missing"),
      constant: variant.endsWith("Constant"),
    });
    const source = nestedReference[variant];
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
      expect(label.x).toBeCloseTo(native.x, 4);
      expect(label.y).toBeCloseTo(native.y, 4);
    }

    await info.attach("scene", {
      body: JSON.stringify(actual, null, 2),
      contentType: "application/json",
    });
  });

const stockReference = JSON.parse(
  readFileSync(
    process.env.WORKSPACE_CHART_STOCK_SOURCE_LAYOUTS ??
      new URL("./fixtures/source-stock-layouts.json", import.meta.url),
    "utf8",
  ),
);
for (const type of cases)
  test(`${type} stock theme matches original Table Settings chart surface`, async ({
    page,
  }, info) => {
    const actual = await captureScene(page, { type, stock: true }),
      source = stockReference.datasets.base[type];
    await info.attach("stock-scene", {
      body: JSON.stringify({ actual, source }, null, 2),
      contentType: "application/json",
    });
    expect(actual.plot).toEqual(source.plot);
    const shapes = source.shapes.filter(
      (shape: any) =>
        shape.attrs.fill &&
        shape.attrs.fill !== "none" &&
        shape.width &&
        shape.height,
    );
    expect(actual.shapes).toHaveLength(shapes.length);
    for (const [index, shape] of actual.shapes.entries()) {
      const expected = shapes[index];
      for (const key of ["x", "y", "width", "height"] as const)
        expect(shape[key]).toBeCloseTo(expected[key], 4);
      expect(shape.fill).toBe(expected.attrs.fill);
    }
    expect(actual.labels).toHaveLength(source.labels.length);
    for (const [index, label] of actual.labels.entries()) {
      const expected = source.labels[index];
      for (const key of [
        "text",
        "fontSize",
        "fontFamily",
        "fontWeight",
        "fill",
        "anchor",
      ] as const)
        expect(
          key === "fill" && label[key] === "white" ? "#ffffff" : label[key],
        ).toBe(
          key === "fill" && expected[key] === "white"
            ? "#ffffff"
            : expected[key],
        );
      expect(label.x).toBeCloseTo(expected.x, 4);
      expect(label.y).toBeCloseTo(expected.y, 4);
    }
  });
