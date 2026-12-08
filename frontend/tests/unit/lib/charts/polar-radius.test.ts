import { expect, it } from "vitest";
import { changeControl } from "~/lib/charts/control-bindings";
import { chartControlSchemas } from "~/lib/charts/control-schema";
import { normalizeModel } from "~/lib/charts/model";

it.each([
  ["radialColumn", 0.5],
  ["radialBar", 0.2],
] as const)("preserves a zero inner radius for %s", (chartType, defaultRadius) => {
  const initial = normalizeModel({ chartType });
  expect(initial.options!.polarInnerRadius).toBe(defaultRadius);
  const control = chartControlSchemas[chartType].fields.find(
    (field) => field.label === "Inner Radius",
  )!;
  const changed = changeControl(initial, control, 0, chartType);
  const saved = normalizeModel(JSON.parse(JSON.stringify(changed)));
  expect(saved.options!.polarInnerRadius).toBe(0);
});
