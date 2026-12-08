import { expect, test } from "@playwright/test";

test("explicit chart overrides affect paint and type changes clear transient series styles", async ({
  page,
}) => {
  await page.goto("/tests/charts/renderer.html");
  await page.waitForFunction(() => window["chart"]);
  await page.evaluate(async () => {
    await window["chart"].ready;
    window["chart"].update({
      chartThemeOverrides: {
        common: {
          background: { fill: "#220033" },
          tooltip: { enabled: false, mode: "compact" },
        },
        bar: { series: { fillOpacity: 0.2, strokeWidth: 4 } },
      },
    });
    await window["chart"].ready;
  });
  expect(
    await page.evaluate(() => ({
      background: window["chart"].getModel().options.background,
      tooltip: window["chart"].getModel().options.tooltip,
      mode: window["chart"].getModel().options.tooltipMode,
    })),
  ).toEqual({ background: "#220033", tooltip: false, mode: "compact" });
  const paint = await page
    .locator(".barlayer .point path")
    .first()
    .evaluate((path) => {
      const s = getComputedStyle(path);
      return { fill: s.fillOpacity, stroke: s.strokeWidth };
    });
  expect(paint).toEqual({ fill: "0.2", stroke: "4px" });
  await page.evaluate(async () => {
    window["chart"].update({ chartType: "stackedColumn" });
    await window["chart"].ready;
  });
  expect(
    await page.evaluate(
      () => window["chart"].getModel().options.series.price.fillOpacity,
    ),
  ).toBe(1);
  expect(
    await page
      .locator(".barlayer .point path")
      .first()
      .evaluate((path) => getComputedStyle(path).fillOpacity),
  ).toBe("1");
});
