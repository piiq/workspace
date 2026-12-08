import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
const source = JSON.parse(
  readFileSync(
    process.env.WORKSPACE_CHART_ANIMATION_SOURCE_LAYOUTS ??
      new URL("./fixtures/source-animation-layouts.json", import.meta.url),
    "utf8",
  ),
);
for (const type of Object.keys(source))
  test(`${type} source animation geometry and live update lifecycle`, async ({
    page,
  }, info) => {
    await page.goto("/tests/charts/renderer.html");
    await page.waitForFunction(() => window["chart"]);
    const actual = await page.evaluate(async (type) => {
      const root = document.getElementById("root")!,
        chart = window["chart"];
      root.style.cssText = "width:600px;height:400px";
      const rows = [10, 20, -5, 15, 30].map((price, id) => ({
          sector: id < 3 ? "Alpha" : "Beta",
          price,
        })),
        columns = [
          { field: "sector", headerName: "Sector", chartDataType: "category" },
          {
            field: "price",
            headerName: "Price",
            chartDataType: "series",
            cellDataType: "number",
          },
        ];
      chart.setData(rows, columns);
      chart.update({ chartType: type, category: "sector", series: ["price"] });
      await chart.ready;
      await new Promise((resolve) => requestAnimationFrame(resolve));
      await chart.ready;
      const model = chart.getModel();
      chart.update({
        ...model,
        options: {
          ...model.options,
          animation: { enabled: true, duration: 150 },
        },
      });
      await chart.ready;
      const host = document.querySelector(".workspace-chart-scene") as any,
        scene = host.__scene,
        outer = root.getBoundingClientRect(),
        box = host.getBoundingClientRect(),
        dx = box.x - outer.x,
        dy = box.y - outer.y,
        svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      svg.style.cssText = "position:fixed;left:0;top:0;visibility:hidden";
      document.body.append(svg);
      const samples = [0.25, 0.5, 0.75].map((progress) => {
        const elapsed = type.startsWith("radar")
            ? progress
            : ((Math.asin(progress) * 2) / Math.PI) *
              (["sunburst", "pyramid"].includes(type) ? 0.5 : 1),
          shapes = [];
        for (const final of scene.nodes) {
          const node = final.motion?.(elapsed) ?? final;
          if (node.kind !== "path" || !node.paint.fill) continue;
          const path = document.createElementNS(
            svg.namespaceURI,
            "path",
          ) as SVGPathElement;
          path.setAttribute("d", node.d);
          if (node.transform) path.setAttribute("transform", node.transform);
          svg.append(path);
          const b = path.getBBox(),
            m = path.getCTM()!,
            a = new DOMPoint(b.x, b.y).matrixTransform(m),
            z = new DOMPoint(b.x + b.width, b.y + b.height).matrixTransform(m);
          if (b.width && b.height)
            shapes.push({
              x: Math.min(a.x, z.x) + dx,
              y: Math.min(a.y, z.y) + dy,
              width: Math.abs(z.x - a.x),
              height: Math.abs(z.y - a.y),
            });
        }
        return { progress, shapes };
      });
      svg.remove();
      const canvas = host.querySelector("canvas"),
        before = canvas.toDataURL();
      chart.setData(
        rows.map((row, index) => ({
          ...row,
          price: Math.abs(row.price) * 2 + index + 1,
        })),
        columns,
      );
      await chart.ready;
      return {
        samples,
        updated: canvas.toDataURL() !== before,
        running: canvas.dataset.animationProgress !== undefined,
      };
    }, type);
    await info.attach("motion", {
      body: JSON.stringify(actual, null, 2),
      contentType: "application/json",
    });
    const order = (a, b) => a.x - b.x || a.y - b.y || a.width - b.width;
    for (const sample of actual.samples) {
      const expected = source[type].samples
          .find((item) => item.progress === sample.progress)
          .shapes.sort(order),
        shapes = sample.shapes.sort(order);
      expect(shapes).toHaveLength(expected.length);
      for (const [index, shape] of shapes.entries())
        for (const key of ["x", "y", "width", "height"])
          expect
            .soft(shape[key], `${sample.progress} ${index} ${key}`)
            .toBeCloseTo(expected[index][key], 3);
    }
    expect(actual.updated).toBe(true);
    expect(actual.running).toBe(false);
  });
