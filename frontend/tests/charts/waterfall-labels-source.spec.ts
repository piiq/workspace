import { expect, test } from "@playwright/test";
for (const horizontal of [false, true])
  test(`Waterfall ${horizontal ? "horizontal" : "vertical"} item labels match original placements and formatters`, async ({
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
    await page.goto("/tests/charts/renderer.html");
    await page.waitForFunction(() => window["chart"]);
    await page.evaluate(async (horizontal) => {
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
      const m = chart.getModel();
      m.options.direction = horizontal ? "horizontal" : "vertical";
      m.options.legend.enabled = false;
      m.options.legend.enabledExplicit = true;
      chart.update(m);
      await chart.ready;
    }, horizontal);
    const captures = [];
    for (const placement of [
      "inside-center",
      "inside-start",
      "inside-end",
      "outside-start",
      "outside-end",
    ]) {
      const expected = await native.evaluate(async (placement) => {
        const proxy = window["integratedChartReference"].ref.chart,
          options = proxy.getOptions();
        options.legend = { ...options.legend, enabled: false };
        options.series = options.series.map((s) => ({
          ...s,
          item: Object.fromEntries(
            ["positive", "negative", "total"].map((key) => [
              key,
              {
                ...s.item?.[key],
                label: {
                  ...s.item?.[key]?.label,
                  enabled: true,
                  placement,
                  formatter: ({ value }) => `Value ${value}`,
                },
              },
            ]),
          ),
        }));
        proxy.update(options);
        await proxy.waitForUpdate();
        const series = proxy.chart.series[0];
        return {
          plot: proxy.chart.seriesRect,
          labels: series.labelSelection
            .nodes()
            .filter((n) => n.visible)
            .map((n) => ({
              text: n.text,
              x: n.x + proxy.chart.seriesRect.x,
              y: n.y + proxy.chart.seriesRect.y,
              align: n.textAlign,
              baseline: n.textBaseline,
              fontSize: n.fontSize,
              fontFamily: n.fontFamily,
            })),
        };
      }, placement);
      const actual = await page.evaluate(async (placement) => {
        const chart = window["chart"],
          m = chart.getModel();
        m.options.series.price.labels = true;
        m.options.series.price.labelPlacement = placement;
        m.options.series.price.labelFormatter = ({ value }) => `Value ${value}`;
        chart.update(m);
        await chart.ready;
        const scene = (document.querySelector(".workspace-chart-scene") as any)
          .__scene;
        return {
          plot: scene.plot,
          labels: scene.nodes
            .filter((n) => n.kind === "text" && n.text.startsWith("Value"))
            .map((n) => ({
              text: n.text,
              x: n.x,
              y: n.y,
              align: n.align,
              baseline: n.baseline,
              fontSize: n.font.fontSize,
              fontFamily: n.font.fontFamily,
            })),
        };
      }, placement);
      captures.push({ placement, expected, actual });
      await info.attach(placement, {
        body: JSON.stringify(captures, null, 2),
        contentType: "application/json",
      });
      expect(actual.plot).toEqual(expected.plot);
      expect(actual.labels).toEqual(expected.labels);
    }
    await native.close();
  });
