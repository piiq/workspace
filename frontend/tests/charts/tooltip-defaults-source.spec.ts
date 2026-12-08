import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";

const source = JSON.parse(
  readFileSync(
    new URL("./fixtures/source-specialized-layouts.json", import.meta.url),
    "utf8",
  ),
);

test("all chart tooltip defaults and type transitions match the original editor", async ({
  page,
}) => {
  await page.goto("/tests/charts/renderer.html");
  await page.waitForFunction(() => window["chart"]);
  const actual = await page.evaluate(async () => {
    const modelPath = "/src/lib/charts/model.ts",
      typesPath = "/src/lib/charts/types.ts";
    const { normalizeModel, transitionChartType } = await import(modelPath);
    const { chartTypes } = await import(typesPath);
    let previous = normalizeModel({ chartType: "pie" });
    return chartTypes.map(([chartType]) => {
      const fresh = normalizeModel({ chartType });
      const transitioned = transitionChartType(
        previous,
        normalizeModel({ ...previous, chartType }),
      );
      previous = transitioned;
      const explicit = normalizeModel({
        chartType,
        options: { tooltipMode: "single" } as any,
      });
      return {
        chartType,
        fresh: fresh.options!.tooltipMode,
        transitioned: transitioned.options!.tooltipMode,
        explicit: explicit.options!.tooltipMode,
      };
    });
  });
  for (const item of actual) {
    const native = source.datasets.base[item.chartType].controls.fields.find(
      (field) => field.reference === "tooltipMode",
    );
    const mode = native.value === "Multiple" ? "shared" : "single";
    expect(item.fresh, item.chartType).toBe(mode);
    expect(item.transitioned, item.chartType).toBe(mode);
    expect(item.explicit, item.chartType).toBe("single");
  }
});
