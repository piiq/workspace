import { expect, it } from "vitest";
import { modelFromRenderOptions, normalizeModel } from "~/lib/charts/model";

it("preserves per-series tooltip settings from rendered chart options", () => {
  const model = normalizeModel(
    modelFromRenderOptions({
      series: [
        { type: "line", xKey: "date", yKey: "price", tooltip: { enabled: false } },
        { type: "line", xKey: "date", yKey: "volume", tooltip: { enabled: true } },
        { type: "line", xKey: "date", yKey: "change" },
      ],
    }),
  );
  expect(model.options!.series.price.tooltip).toBe(false);
  expect(model.options!.series.volume.tooltip).toBe(true);
  expect(model.options!.series.change.tooltip).toBe(true);
});
