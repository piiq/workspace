import { expect, test, type Page } from "@playwright/test";
async function snapshot(page: Page, native: boolean) {
  return page.evaluate(async (native) => {
    if (native) {
      const proxy = window["integratedChartReference"].ref.chart;
      await proxy.waitForUpdate();
      const chart = proxy.chart;
      return {
        plot: chart.seriesRect,
        box: document
          .querySelector("#integrated-reference canvas")!
          .getBoundingClientRect()
          .toJSON(),
        zoom: chart.modulesManager.getModule("zoom").getZoom(),
        axis: chart.modulesManager
          .getModule("zoom")
          .domProxy.axes.find((a) => a.direction === "y")
          .div.getElement()
          .getBoundingClientRect()
          .toJSON(),
      };
    }
    const chart = window["chart"];
    await chart.ready;
    const m = chart.getModel(),
      host =
        document.querySelector<HTMLElement>(
          ".workspace-chart-scene-host:has(.workspace-chart-scene)",
        ) ?? document.querySelector<HTMLElement>(".workspace-chart-plot")!,
      scene = (host.querySelector(".workspace-chart-scene") as any)?.__scene,
      l = (host as any)._fullLayout,
      p = scene?.plot ?? {
        x: l.xaxis._offset,
        y: l.yaxis._offset,
        width: l.xaxis._length,
        height: l.yaxis._length,
      },
      domain = scene?.domains ?? {
        x: l.meta.workspaceDomains.xaxis,
        y: l.meta.workspaceDomains.yaxis,
      },
      box = host.getBoundingClientRect(),
      path = "/src/lib/charts/axis-hit-bounds.ts",
      { plotAxisHitBounds } = await import(/* @vite-ignore */ path),
      bounds = scene?.axisBounds ?? plotAxisHitBounds(host, m),
      zoom = {};
    for (const axis of ["x", "y"]) {
      const d = domain[axis],
        r = m.options.zoom[axis === "x" ? "rangeX" : "rangeY"] ?? d;
      zoom[axis] = {
        min: (r[0] - d[0]) / (d[1] - d[0]),
        max: (r[1] - d[0]) / (d[1] - d[0]),
      };
    }
    return {
      plot: p,
      box: box.toJSON(),
      zoom,
      axis: { ...bounds.y, x: bounds.y.x + box.x, y: bounds.y.y + box.y },
    };
  }, native);
}
for (const profile of ["workspace", "stock"])
  for (const type of ["groupedBar", "rangeBar"])
    test(`${profile} ${type} horizontal wheel and toolbar preserve native axis behavior`, async ({
      page,
      context,
    }) => {
      test.skip(
        !process.env.WORKSPACE_REFERENCE_URL,
        "Original Workspace reference server required.",
      );
      const source = await context.newPage();
      await source.goto(
        `${process.env.WORKSPACE_REFERENCE_URL}/tests/chart-integrated-reference.html?${profile}&plot&type=${type}&direction=horizontal&data=count20&series=price`,
      );
      await source.waitForFunction(
        () => document.body.dataset.ready === "true",
      );
      if (profile === "stock" && type === "rangeBar")
        await source.evaluate(async () => {
          const p = window["integratedChartReference"].ref.chart,
            o = p.getOptions();
          o.series = o.series.map((s) => ({ ...s, direction: "horizontal" }));
          o.axes = o.axes.map((a) => ({
            ...a,
            position: a.type === "category" ? "left" : "bottom",
          }));
          p.update(o);
          await p.waitForUpdate();
        });
      await page.goto("/tests/charts/renderer.html");
      await page.waitForFunction(() => window["chart"]);
      await page.evaluate(
        async ({ profile, type }) => {
          const path = "/src/lib/charts/createChart.tsx",
            { createChart } = await import(/* @vite-ignore */ path);
          window["chart"].destroyChart();
          const root = document.getElementById("root")!;
          root.style.cssText = "width:600px;height:400px";
          const chart = createChart(root, {
            data: Array.from({ length: 20 }, (_, i) => ({
              sector: String.fromCharCode(65 + i),
              price: (i + 1) * 10,
            })),
            columns: window["chartColumns"],
            model: {
              profile: profile === "stock" ? "stock" : undefined,
              chartType: type,
              category: "sector",
              series: ["price"],
            },
            theme: profile === "stock" ? "light" : "dark",
          });
          window["chart"] = chart;
          await chart.ready;
          const m = chart.getModel();
          m.options.direction = "horizontal";
          m.options.animation.enabled = false;
          chart.update(m);
          await chart.ready;
        },
        { profile, type },
      );
      const same = async () => {
        const expected = await snapshot(source, true),
          actual = await snapshot(page, false);
        for (const axis of ["x", "y"])
          for (const end of ["min", "max"])
            expect(actual.zoom[axis][end]).toBeCloseTo(
              expected.zoom[axis][end],
              8,
            );
      };
      for (const [target, native] of [
        [source, true],
        [page, false],
      ] as const) {
        const s = await snapshot(target, native);
        await target.mouse.move(
          s.box.x + s.plot.x + s.plot.width * 0.6,
          s.box.y + s.plot.y + s.plot.height * 0.4,
        );
        await target.mouse.wheel(0, -150);
      }
      await same();
      for (const [target, native] of [
        [source, true],
        [page, false],
      ] as const) {
        const s = await snapshot(target, native),
          b = s.axis;
        await target.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
        await target.mouse.down();
        await target.mouse.move(b.x + b.width / 2, b.y + b.height / 2 - 50, {
          steps: 10,
        });
        await target.mouse.up();
      }
      await same();
      for (const action of ["Zoom in", "Zoom out"]) {
        for (const target of [source, page]) {
          const button = target.getByRole("button", {
            name: action,
            exact: true,
          });
          await button.focus();
          await button.click();
        }
        await same();
      }
      await source.close();
    });
