import { expect, test } from "@playwright/test";

for (const type of [
  "groupedColumn",
  "stackedColumn",
  "normalizedColumn",
  "groupedBar",
  "stackedBar",
  "normalizedBar",
  "line",
  "stackedLine",
  "normalizedLine",
  "area",
  "stackedArea",
  "normalizedArea",
  "histogram",
  "scatter",
  "bubble",
  "columnLineCombo",
  "areaColumnCombo",
  "customCombo",
])
  test(`${type} initial motion uses native geometry and settles before ready`, async ({
    page,
  }) => {
    await page.goto("/tests/charts/renderer.html");
    await page.waitForFunction(() => window["chart"]);
    const result = await page.evaluate(async (type) => {
      const chart = window["chart"];
      await chart.ready;
      chart.update({ chartType: type });
      await chart.ready;
      const element = document.querySelector(".workspace-chart-plot") as any,
        path = "/src/lib/charts/plot-motion.ts",
        { animatePlot } = await import(path),
        model = chart.getModel(),
        frames: FrameRequestCallback[] = [],
        original = requestAnimationFrame;
      model.options.animation = { enabled: true, duration: 100 };
      window.requestAnimationFrame = (callback) => {
        frames.push(callback);
        return frames.length;
      };
      try {
        const motion = animatePlot(element, model),
          start = performance.now(),
          sample = (elapsed?: number) => {
            if (elapsed !== undefined) frames.shift()?.(start + elapsed);
            return {
              running: element.dataset.animationProgress !== undefined,
              progress: Number(element.dataset.animationProgress),
              bars: [...element.querySelectorAll(".barlayer .point path")].map(
                (p: any) => {
                  const b = p.getBBox();
                  return { width: b.width, height: b.height };
                },
              ),
              clips: [
                ...element.querySelectorAll(
                  "clipPath[id^='workspace-chart-motion'] rect",
                ),
              ].map((r: any) => Number(r.getAttribute("width"))),
              markers: [
                ...element.querySelectorAll(".scatterlayer .point"),
              ].map((p: any) => p.getAttribute("transform")),
            };
          },
          initial = sample(),
          middle = sample(50),
          end = sample(125);
        await motion.finished;
        return {
          initial,
          middle,
          end,
          width: element._fullLayout.xaxis._length,
          horizontal: model.options.direction === "horizontal",
        };
      } finally {
        window.requestAnimationFrame = original;
      }
    }, type);
    expect(result.initial.running).toBe(true);
    expect(result.end.running).toBe(false);
    for (const [index, bar] of result.middle.bars.entries()) {
      const key = result.horizontal ? "width" : "height";
      expect(result.initial.bars[index][key]).toBeLessThanOrEqual(1);
      expect(
        Math.abs(
          bar[key] -
            result.end.bars[index][key] *
              Math.sin((result.middle.progress * Math.PI) / 2),
        ),
      ).toBeLessThanOrEqual(2);
    }
    for (const width of result.middle.clips)
      expect(
        Math.abs(
          width -
            result.width * Math.sin((result.middle.progress * Math.PI) / 2),
        ),
      ).toBeLessThan(3);
    if (["scatter", "bubble"].includes(type))
      for (const transform of result.middle.markers)
        expect(transform).toMatch(/scale\(0\.7/);
  });

test("enabled animation preserves plot DOM during actual data updates", async ({
  page,
}) => {
  await page.goto("/tests/charts/renderer.html");
  await page.waitForFunction(() => window["chart"]);
  await page.evaluate(async () => {
    const chart = window["chart"];
    await chart.ready;
    const model = chart.getModel();
    model.options.animation = { enabled: true, duration: 150 };
    chart.update(model);
    await chart.ready;
  });
  const result = await page.evaluate(async () => {
    const chart = window["chart"],
      plot = document.querySelector(".workspace-chart-plot"),
      svg = plot.querySelector("svg.main-svg");
    chart.setData(
      window["chartRows"].map((row) => ({ ...row, price: row.price + 10 })),
      window["chartColumns"],
    );
    await chart.ready;
    return {
      samePlot: document.querySelector(".workspace-chart-plot") === plot,
      sameSvg: plot.querySelector("svg.main-svg") === svg,
      rows: chart.getData().length,
      firstValue: chart.getData()[0].price,
      transition: (plot as any).layout.transition?.duration,
      ready: document
        .querySelector(".workspace-chart")
        .getAttribute("data-ready"),
    };
  });
  expect(result).toEqual({
    samePlot: true,
    sameSvg: true,
    rows: 24,
    firstValue: 20,
    transition: 150,
    ready: "true",
  });
});
