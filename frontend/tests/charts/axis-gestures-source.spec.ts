import { expect, test, type Page } from "@playwright/test";
import { writeFile } from "node:fs/promises";
async function snapshot(page: Page, native: boolean) {
  return page.evaluate(async (native) => {
    if (native) {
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
        axes: Object.fromEntries(
          zoom.domProxy.axes.map((a) => [
            a.direction,
            a.div.getElement().getBoundingClientRect().toJSON(),
          ]),
        ),
        zoom: zoom.getZoom(),
      };
    }
    const chart = window["chart"];
    await chart.ready;
    const model = chart.getModel(),
      host =
        document.querySelector<HTMLElement>(
          ".workspace-chart-scene-host:has(.workspace-chart-scene)",
        ) ?? document.querySelector<HTMLElement>(".workspace-chart-plot")!,
      scene = (host.querySelector(".workspace-chart-scene") as any)?.__scene,
      layout = (host as any)._fullLayout,
      path = "/src/lib/charts/axis-hit-bounds.ts",
      { plotAxisHitBounds } = await import(/* @vite-ignore */ path),
      axes = scene?.axisBounds ?? plotAxisHitBounds(host, model),
      box = host.getBoundingClientRect(),
      domains = scene?.domains ?? {
        x: layout.meta.workspaceDomains.xaxis,
        y: layout.meta.workspaceDomains.yaxis,
      },
      zoom = {};
    for (const axis of ["x", "y"]) {
      const d = domains[axis],
        r = model.options.zoom[axis === "x" ? "rangeX" : "rangeY"] ?? d;
      zoom[axis] = {
        min: (r[0] - d[0]) / (d[1] - d[0]),
        max: (r[1] - d[0]) / (d[1] - d[0]),
      };
    }
    return {
      plot: scene?.plot ?? {
        x: layout.xaxis._offset,
        y: layout.yaxis._offset,
        width: layout.xaxis._length,
        height: layout.yaxis._length,
      },
      box: box.toJSON(),
      axes: Object.fromEntries(
        Object.entries(axes).map(([axis, b]: [string, any]) => [
          axis,
          { ...b, x: b.x + box.x, y: b.y + box.y },
        ]),
      ),
      zoom,
    };
  }, native);
}
for (const profile of ["workspace", "stock"])
  for (const type of ["groupedColumn", "groupedBar", "rangeBar", "waterfall"])
    test(`${profile} ${type} axis-label drags match Source +/-50px viewport scaling`, async ({
      page,
      context,
    }, info) => {
      test.skip(
        !process.env.WORKSPACE_REFERENCE_URL,
        "Original Workspace reference server required.",
      );
      const source = await context.newPage();
      await source.goto(
        `${process.env.WORKSPACE_REFERENCE_URL}/tests/chart-integrated-reference.html?${profile}&plot&type=${type}&data=count20&series=price`,
      );
      await source.waitForFunction(
        () => document.body.dataset.ready === "true",
      );
      await page.goto("/tests/charts/renderer.html");
      await page.waitForFunction(() => window["chart"]);
      await page.evaluate(
        async ({ type, profile }) => {
          const modulePath = "/src/lib/charts/createChart.tsx",
            { createChart } = await import(/* @vite-ignore */ modulePath),
            root = document.getElementById("root")!;
          window["chart"].destroyChart();
          root.style.cssText = "width:600px;height:400px";
          window["chart"] = createChart(root, {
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
          await window["chart"].ready;
        },
        { type, profile },
      );
      const captures = [];
      for (const axis of ["x", "y"])
        for (const delta of [-50, 50]) {
          await source.evaluate(async () => {
            const p = window["integratedChartReference"].ref.chart;
            p.chart.modulesManager.getModule("zoom").resetZoom();
            await p.waitForUpdate();
          });
          await page.evaluate(async () => {
            const chart = window["chart"],
              m = chart.getModel();
            m.options.zoom.rangeX = m.options.zoom.rangeY = undefined;
            m.options.navigator.min = 0;
            m.options.navigator.max = 1;
            chart.update(m);
            await chart.ready;
          });
          const before = [];
          for (const [target, native] of [
            [source, true],
            [page, false],
          ] as const) {
            const s = await snapshot(target, native);
            before.push(s);
            const b = s.axes[axis];
            await target.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
            await target.mouse.down();
            await target.mouse.move(
              b.x + b.width / 2 + (axis === "x" ? delta : 0),
              b.y + b.height / 2 + (axis === "y" ? delta : 0),
              { steps: 10 },
            );
            await target.mouse.up();
          }
          const expected = await snapshot(source, true),
            actual = await snapshot(page, false);
          captures.push({ axis, delta, before, expected, actual });
          await writeFile(
            info.outputPath("axis-drags.json"),
            JSON.stringify(captures, null, 2),
          );
          for (const direction of ["x", "y"]) {
            if (direction !== (type === "groupedBar" ? "y" : "x")) continue;
            expect(actual.zoom[direction].min).toBeCloseTo(
              expected.zoom[direction].min,
              8,
            );
            expect(actual.zoom[direction].max).toBeCloseTo(
              expected.zoom[direction].max,
              8,
            );
          }
        }
      await source.close();
    });
