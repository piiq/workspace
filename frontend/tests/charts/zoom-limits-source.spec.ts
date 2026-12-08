import { expect, test } from "@playwright/test";
for (const type of ["groupedColumn", "rangeBar"])
  test(`${type} native toolbar anchors and minimum visible items match Workspace`, async ({
    page,
    context,
  }) => {
    test.skip(
      !process.env.WORKSPACE_REFERENCE_URL,
      "Original Workspace reference server required.",
    );
    const source = await context.newPage();
    await source.goto(
      `${process.env.WORKSPACE_REFERENCE_URL}/tests/chart-integrated-reference.html?workspace&plot&type=${type}&data=count20&series=price`,
    );
    await source.waitForFunction(() => document.body.dataset.ready === "true");
    await page.goto("/tests/charts/renderer.html");
    await page.waitForFunction(() => window["chart"]);
    await page.evaluate(async (type) => {
      const c = window["chart"];
      await c.ready;
      document.getElementById("root")!.style.cssText =
        "width:600px;height:400px";
      c.setData(
        Array.from({ length: 20 }, (_, i) => ({
          sector: String.fromCharCode(65 + i),
          price: (i + 1) * 10,
        })),
        window["chartColumns"],
      );
      await c.ready;
      c.update({ chartType: type, series: ["price"] });
      await c.ready;
    }, type);
    for (const action of [
      "Zoom in",
      "Zoom out",
      ...Array.from({ length: 16 }, () => "Zoom in"),
    ]) {
      const buttons = [
        source.getByRole("button", { name: action, exact: true }),
        page.getByRole("button", { name: action, exact: true }),
      ];
      const disabled = await buttons[0].getAttribute("aria-disabled");
      expect(await buttons[1].getAttribute("aria-disabled")).toBe(disabled);
      if (disabled === "true") continue;
      for (const button of buttons) {
        await button.focus();
        await button.click();
      }
      const expected = await source.evaluate(async () => {
          const p = window["integratedChartReference"].ref.chart;
          await p.waitForUpdate();
          return p.chart.modulesManager.getModule("zoom").getZoom().x;
        }),
        actual = await page.evaluate(async () => {
          const c = window["chart"];
          await c.ready;
          const m = c.getModel(),
            scene = (document.querySelector(".workspace-chart-scene") as any)
              ?.__scene,
            layout = (document.querySelector(".workspace-chart-plot") as any)
              ._fullLayout,
            d = scene?.domains.x ?? layout.meta.workspaceDomains.xaxis,
            r = m.options.zoom.rangeX;
          return {
            min: (r[0] - d[0]) / (d[1] - d[0]),
            max: (r[1] - d[0]) / (d[1] - d[0]),
          };
        });
      expect(actual.min).toBeCloseTo(expected.min, 8);
      expect(actual.max).toBeCloseTo(expected.max, 8);
    }
    await source.close();
  });
