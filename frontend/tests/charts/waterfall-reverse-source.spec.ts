import { expect, test } from "@playwright/test";
for (const horizontal of [false, true])
  test(`Waterfall ${horizontal ? "horizontal" : "vertical"} reversed categories and odd connector strokes match native paint`, async ({
    page,
    context,
  }, info) => {
    test.skip(
      !process.env.WORKSPACE_REFERENCE_URL,
      "Original Workspace reference server required.",
    );
    const native = await context.newPage();
    await native.goto(
      `${process.env.WORKSPACE_REFERENCE_URL}/tests/chart-integrated-reference.html?workspace&plot&type=waterfall&series=price${horizontal ? "&direction=horizontal" : ""}`,
    );
    await native.waitForFunction(() => document.body.dataset.ready === "true");
    const expected = await native.evaluate(async () => {
      const proxy = window["integratedChartReference"].ref.chart,
        options = proxy.getOptions();
      options.legend = { ...options.legend, enabled: false };
      options.axes = options.axes.map((a) =>
        a.type === "category" ? { ...a, reverse: true } : a,
      );
      options.series = options.series.map((s) => ({
        ...s,
        line: { ...s.line, strokeWidth: 3 },
      }));
      proxy.update(options);
      await proxy.waitForUpdate();
      const chart = proxy.chart,
        s = chart.series[0],
        p = chart.seriesRect,
        points = s.contextNodeData.pointData;
      return {
        plot: p,
        paint: s.datumSelection.nodes().map((rect) => {
          const b = rect.path.computeBBox();
          return {
            x: b.x + p.x,
            y: b.y + p.y,
            width: b.width,
            height: b.height,
          };
        }),
        connectors: points.slice(1).map((point, i) => [
          { x: points[i].x2 + p.x, y: points[i].y2 + p.y },
          { x: point.x + p.x, y: point.y + p.y },
        ]),
      };
    });
    await page.goto("/tests/charts/renderer.html");
    await page.waitForFunction(() => window["chart"]);
    const actual = await page.evaluate(async (horizontal) => {
      const chart = window["chart"];
      await chart.ready;
      document.getElementById("root")!.style.cssText =
        "width:600px;height:400px";
      chart.setData(
        [
          { sector: "Alpha", price: 10 },
          { sector: "Beta", price: -5 },
          { sector: "Gamma", price: 20 },
        ],
        window["chartColumns"],
      );
      await chart.ready;
      chart.update({ chartType: "waterfall", series: ["price"] });
      await chart.ready;
      const directionModel = chart.getModel();
      directionModel.options.direction = horizontal ? "horizontal" : "vertical";
      chart.update(directionModel);
      await chart.ready;
      const m = chart.getModel();
      m.options.axes[horizontal ? "y" : "x"].reverse = true;
      m.options.series.price.connectorWidth = 3;
      m.options.legend.enabled = false;
      m.options.legend.enabledExplicit = true;
      chart.update(m);
      await chart.ready;
      const el = document.querySelector(".workspace-chart-scene") as any,
        scene = el.__scene,
        connector = scene.nodes.find(
          (n) =>
            n.kind === "path" &&
            n.mark === undefined &&
            n.paint.strokeWidth === 3,
        ),
        points = [...connector.d.matchAll(/[ML]([^,]+),([^ML]+)/g)].map(
          (v) => ({ x: Number(v[1]), y: Number(v[2]) }),
        );
      return {
        plot: scene.plot,
        paint: [...el.querySelectorAll("path[data-scene-mark]")].map(
          (p: any) => {
            const b = p.getBBox();
            return { x: b.x, y: b.y, width: b.width, height: b.height };
          },
        ),
        connectors: Array.from({ length: points.length / 2 }, (_, i) =>
          points.slice(i * 2, i * 2 + 2),
        ),
      };
    }, horizontal);
    await info.attach("reverse", {
      body: JSON.stringify({ expected, actual }, null, 2),
      contentType: "application/json",
    });
    expect(actual.plot).toEqual(expected.plot);
    expect(actual.paint).toEqual(expected.paint);
    expect(actual.connectors).toEqual(expected.connectors);
    await native.close();
  });
