import { expect, test, type Page } from "@playwright/test";
import { writeFile } from "node:fs/promises";

async function ready(page: Page) {
  await page.waitForFunction(() => window["chart"]);
  await page.evaluate(async () => await window["chart"].ready);
}
async function snapshot(page: Page) {
  return page.evaluate(async () => {
    const chart = window["chart"];
    await chart.ready;
    const model = chart.getModel(),
      element =
        document.querySelector<HTMLElement>(
          ".workspace-chart-scene-host:has(.workspace-chart-scene)",
        ) ?? document.querySelector<HTMLElement>(".workspace-chart-plot")!,
      scene = (element.querySelector(".workspace-chart-scene") as any)?.__scene,
      plot = (element as any)._fullLayout;
    return {
      model,
      domain: scene?.domains?.x ?? plot?.meta?.workspaceDomains?.xaxis,
      plot: scene?.plot ?? {
        x: plot?.xaxis._offset,
        y: plot?.yaxis._offset,
        width: plot?.xaxis._length,
        height: plot?.yaxis._length,
      },
      box: element.getBoundingClientRect().toJSON(),
      marks: scene
        ? scene.nodes
            .filter((node: any) => node.kind === "path")
            .map((node: any) => node.d)
        : [...element.querySelectorAll(".cartesianlayer .trace path")].map(
            (path) => ({
              d: path.getAttribute("d"),
              box: path.getBoundingClientRect().toJSON(),
            }),
          ),
      range: plot?.xaxis.range,
    };
  });
}
for (const type of ["groupedColumn", "rangeBar", "waterfall", "heatmap"])
  test(`${type} wheel and pan retain full domains and synchronize Navigator`, async ({
    page,
  }, info) => {
    await page.goto("/tests/charts/renderer.html");
    await ready(page);
    await page.evaluate(async (type) => {
      const chart = window["chart"],
        rows = Array.from({ length: 40 }, (_, i) => ({
          sector: `Category ${Math.floor(i / 2)}`,
          price: i % 2 ? 20 + i : 10 + i,
          volume: 80 + i,
        })),
        columns = [
          { field: "sector", headerName: "Sector", chartDataType: "category" },
          {
            field: "price",
            headerName: "Price",
            chartDataType: "series",
            cellDataType: "number",
          },
          {
            field: "volume",
            headerName: "Volume",
            chartDataType: "series",
            cellDataType: "number",
          },
        ];
      document.getElementById("root")!.style.cssText =
        "width:600px;height:400px";
      chart.setData(rows, columns);
      await chart.ready;
      chart.update({
        chartType: type,
        category: "sector",
        series: type === "heatmap" ? ["price", "volume"] : ["price"],
      });
      await chart.ready;
      const model = chart.getModel();
      model.options.animation.enabled = false;
      model.options.navigator.enabled = true;
      model.options.navigator.miniChart = false;
      model.options.legend.enabled = false;
      model.options.legend.enabledExplicit = true;
      chart.update(model);
      await chart.ready;
    }, type);
    const initial = await snapshot(page),
      point = {
        x: initial.box.x + initial.plot.x + initial.plot.width * 0.6,
        y: initial.box.y + initial.plot.y + initial.plot.height * 0.4,
      };
    await page.mouse.move(point.x, point.y);
    await page.mouse.wheel(0, -150);
    await expect
      .poll(
        async () =>
          (await snapshot(page)).model.options.navigator.max -
          (await snapshot(page)).model.options.navigator.min,
      )
      .toBeLessThan(1);
    const wheel = await snapshot(page),
      domain = wheel.domain,
      range = wheel.model.options.zoom.rangeX;
    expect(range[0]).toBeGreaterThanOrEqual(domain[0]);
    expect(range[1]).toBeLessThanOrEqual(domain[1]);
    expect(wheel.model.options.navigator.min).toBeCloseTo(
      (range[0] - domain[0]) / (domain[1] - domain[0]),
      10,
    );
    if (type !== "groupedColumn")
      expect(wheel.marks).not.toEqual(initial.marks);
    else expect(wheel.range.map(Number)).toEqual(range);
    await page.getByRole("button", { name: "Pan right", exact: true }).click();
    const pan = await snapshot(page);
    expect(pan.model.options.zoom.rangeX[0]).toBeGreaterThanOrEqual(range[0]);
    expect(pan.model.options.navigator.min).toBeCloseTo(
      (pan.model.options.zoom.rangeX[0] - domain[0]) / (domain[1] - domain[0]),
      10,
    );
    for (const _ of Array.from({ length: 4 })) {
      const button = page.getByRole("button", {
        name: "Zoom out",
        exact: true,
      });
      if ((await button.getAttribute("aria-disabled")) === "true") break;
      await button.click();
    }
    const full = await snapshot(page);
    expect(full.model.options.zoom.rangeX).toEqual(domain);
    expect(full.model.options.navigator.min).toBe(0);
    expect(full.model.options.navigator.max).toBe(1);
    await info.attach("ranges", {
      body: JSON.stringify({ initial, wheel, pan, full }, null, 2),
      contentType: "application/json",
    });
  });

for (const type of [
  "groupedColumn",
  "line",
  "rangeBar",
  "rangeArea",
  "boxPlot",
  "waterfall",
  "heatmap",
])
  test(`${type} wheel viewport ratio matches original Workspace source`, async ({
    page,
    context,
  }, info) => {
    test.skip(
      !process.env.WORKSPACE_REFERENCE_URL,
      "Original Workspace reference server required.",
    );
    const native = await context.newPage();
    await native.goto(
      `${process.env.WORKSPACE_REFERENCE_URL}/tests/chart-integrated-reference.html?workspace&plot&type=${type}&data=count20&series=price`,
    );
    await native.waitForFunction(() => document.body.dataset.ready === "true");
    const before = await native.evaluate(async () => {
      const proxy = window["integratedChartReference"].ref.chart;
      await proxy.waitForUpdate();
      const chart = proxy.chart,
        zoom = chart.modulesManager.getModule("zoom");
      return {
        plot: chart.seriesRect,
        box: document
          .querySelector("#integrated-reference canvas")!
          .getBoundingClientRect()
          .toJSON(),
        zoom: zoom.getZoom(),
        enabled: zoom.enabled,
      };
    });
    await page.goto("/tests/charts/renderer.html");
    await ready(page);
    await page.evaluate(
      async ({ type }) => {
        const chart = window["chart"];
        document.getElementById("root")!.style.cssText =
          "width:600px;height:400px";
        const rows = Array.from({ length: 20 }, (_, i) => ({
          sector: String.fromCharCode(65 + i),
          price: (i + 1) * 10,
        }));
        chart.setData(rows, [
          { field: "sector", headerName: "Sector", chartDataType: "category" },
          {
            field: "price",
            headerName: "Price",
            chartDataType: "series",
            cellDataType: "number",
          },
        ]);
        await chart.ready;
        chart.update({
          chartType: type,
          category: "sector",
          series: ["price"],
        });
        await chart.ready;
      },
      { type },
    );
    const initial = await snapshot(page);
    for (const [target, state] of [
      [native, before],
      [page, initial],
    ] as const) {
      await target.evaluate(() =>
        window.addEventListener(
          "wheel",
          (e) =>
            (window["lastWheel"] = {
              offsetX: e.offsetX,
              clientX: e.clientX,
              target: (e.target as HTMLElement)
                .getBoundingClientRect()
                .toJSON(),
            }),
          { once: true, capture: true },
        ),
      );
      await target.mouse.move(
        state.box.x + state.plot.x + state.plot.width * 0.6,
        state.box.y + state.plot.y + state.plot.height * 0.4,
      );
      await target.mouse.wheel(0, -150);
    }
    await expect
      .poll(async () =>
        native.evaluate(
          () =>
            window["integratedChartReference"].ref.chart.chart.modulesManager
              .getModule("zoom")
              .getZoom().x.max -
            window["integratedChartReference"].ref.chart.chart.modulesManager
              .getModule("zoom")
              .getZoom().x.min,
        ),
      )
      .toBeLessThan(1);
    const source = await native.evaluate(async () => {
        const proxy = window["integratedChartReference"].ref.chart;
        await proxy.waitForUpdate();
        const chart = proxy.chart;
        return {
          plot: chart.seriesRect,
          zoom: chart.modulesManager.getModule("zoom").getZoom(),
          nodes: chart.series.map((s) =>
            (s.contextNodeData?.nodeData ?? []).map((n) => ({
              x: n.x,
              y: n.y,
              width: n.width,
              height: n.height,
              point: n.point,
            })),
          ),
        };
      }),
      actual = await snapshot(page),
      r = actual.model.options.zoom.rangeX,
      d = actual.domain;
    await info.attach("wheel-events", {
      body: JSON.stringify(
        {
          before,
          initial,
          source,
          actual,
          native: await native.evaluate(() => window["lastWheel"]),
          own: await page.evaluate(() => window["lastWheel"]),
        },
        null,
        2,
      ),
      contentType: "application/json",
    });
    expect((r[0] - d[0]) / (d[1] - d[0])).toBeCloseTo(source.zoom.x.min, 8);
    expect((r[1] - d[0]) / (d[1] - d[0])).toBeCloseTo(source.zoom.x.max, 8);
    expect(actual.marks).not.toEqual(initial.marks);
    const pans = [];
    for (const [target, state] of [
      [native, { ...source, box: before.box }],
      [page, actual],
    ] as const) {
      const x = state.box.x + state.plot.x + state.plot.width * 0.45,
        y = state.box.y + state.plot.y + state.plot.height * 0.45;
      await target.mouse.move(x, y);
      await target.mouse.down();
      for (const step of [1, 2, 3, 4, 5, 6, 7, 8]) {
        await target.mouse.move(x + step * 6, y);
        await target.waitForTimeout(20);
      }
      if (target === native)
        pans.push(
          await native.evaluate(async () => {
            const p = window["integratedChartReference"].ref.chart;
            await p.waitForUpdate();
            return p.chart.modulesManager.getModule("zoom").getZoom();
          }),
        );
      else {
        const current = await snapshot(page),
          r = current.model.options.zoom.rangeX,
          d = current.domain;
        pans.push({
          x: {
            min: (r[0] - d[0]) / (d[1] - d[0]),
            max: (r[1] - d[0]) / (d[1] - d[0]),
          },
        });
        expect(current.marks).not.toEqual(actual.marks);
        expect(current.model.options.navigator.min).toBeCloseTo(
          pans[1].x.min,
          9,
        );
      }
      await target.mouse.up();
    }
    await writeFile(
      info.outputPath("source-wheel.json"),
      JSON.stringify({ before, source, actual, pans }, null, 2),
    );
    await info.attach("source-wheel", {
      body: JSON.stringify({ before, source, actual, pans }, null, 2),
      contentType: "application/json",
    });
    expect(pans[1].x.min).toBeCloseTo(pans[0].x.min, 8);
    expect(pans[1].x.max).toBeCloseTo(pans[0].x.max, 8);
    await native.close();
  });
