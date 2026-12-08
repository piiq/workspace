import { expect, test } from "@playwright/test";
for (const shape of [
  "circle",
  "square",
  "diamond",
  "triangle",
  "plus",
  "cross",
  "heart",
])
  test(`${shape} Cartesian marker paths match the native renderer`, async ({
    page,
    context,
  }) => {
    test.skip(
      !process.env.WORKSPACE_REFERENCE_URL,
      "Original Workspace reference server required.",
    );
    const source = await context.newPage();
    await source.goto(
      `${process.env.WORKSPACE_REFERENCE_URL}/tests/chart-integrated-reference.html?workspace&plot&type=scatter&series=price,volume`,
    );
    await source.waitForFunction(() => document.body.dataset.ready === "true");
    const expected = await source.evaluate(async (shape) => {
      const p = window["integratedChartReference"].ref.chart;
      await p.updateDelta({
        series: p.getOptions().series.map((s) => ({ ...s, shape, size: 18 })),
      });
      await p.waitForUpdate();
      const n = p.chart.series[0].datumSelection.nodes()[0];
      n.updatePath?.();
      return { d: n.svgPathData(), x: n.x, y: n.y };
    }, shape);
    await page.goto("/tests/charts/renderer.html");
    await page.waitForFunction(() => window["chart"]);
    const result = await page.evaluate(
      async ({ shape, expected }) => {
        const chart = window["chart"];
        document.getElementById("root")!.style.cssText =
          "width:600px;height:400px";
        chart.setData(
          [
            { sector: "Alpha", price: 10, volume: 100, change: 3 },
            { sector: "Beta", price: -5, volume: 200, change: -2 },
            { sector: "Gamma", price: 20, volume: 300, change: 4 },
          ],
          [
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
          chartType: "scatter",
          category: "sector",
          series: ["price", "volume"],
        });
        await chart.ready;
        const m = chart.getModel();
        m.options.series.volume.markerShape = shape;
        m.options.series.volume.markerSize = 18;
        chart.update(m);
        await chart.ready;
        const actual = document.querySelector<SVGPathElement>(
            ".scatterlayer .point",
          )!,
          native = document.createElementNS(
            "http://www.w3.org/2000/svg",
            "path",
          );
        native.setAttribute("d", expected.d);
        actual.ownerSVGElement!.append(native);
        const samples = [0, 0.13, 0.41, 0.8, 1].map((f) => {
          const a = actual.getPointAtLength(actual.getTotalLength() * f),
            b = native.getPointAtLength(native.getTotalLength() * f);
          return { x: a.x - (b.x - expected.x), y: a.y - (b.y - expected.y) };
        });
        native.remove();
        return samples;
      },
      { shape, expected },
    );
    for (const delta of result) {
      expect(Math.abs(delta.x)).toBeLessThan(0.001);
      expect(Math.abs(delta.y)).toBeLessThan(0.001);
    }
    await source.close();
  });

test("combo shadows and dash styles follow their own traces and clear when disabled", async ({
  page,
}) => {
  await page.goto("/tests/charts/renderer.html");
  await page.waitForFunction(() => window["chart"]);
  const result = await page.evaluate(async () => {
    const chart = window["chart"];
    chart.update({ chartType: "columnLineCombo" });
    await chart.ready;
    const m = chart.getModel();
    m.options.series.volume.shadow = true;
    m.options.series.volume.shadowX = 8;
    m.options.series.price.lineDashLength = 6;
    chart.update(m);
    await chart.ready;
    const traces = () =>
        [
          ...document.querySelectorAll<SVGGElement>(
            ".scatterlayer .trace,.barlayer .trace",
          ),
        ].map((n: any) => ({
          field: n.__data__[0].trace.customdata[0].field,
          filter: n.style.filter,
          dash: n.querySelector(".point path")?.style.strokeDasharray ?? "",
        })),
      before = traces();
    const next = chart.getModel();
    next.options.series.volume.shadow = false;
    chart.update(next);
    await chart.ready;
    return { before, after: traces() };
  });
  expect(result.before.find((n) => n.field === "volume")?.filter).toContain(
    "8px",
  );
  expect(Number.parseFloat(result.before.find((n) => n.field === "price")?.dash ?? "")).toBe(6);
  expect(result.after.every((n) => n.filter === "")).toBe(true);
});
