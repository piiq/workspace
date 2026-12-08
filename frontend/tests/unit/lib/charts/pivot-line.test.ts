import { expect, it } from "vitest";
import { changeControl } from "~/lib/charts/control-bindings";
import { chartControlSchemas } from "~/lib/charts/control-schema";
import { normalizeModel, transitionChartType } from "~/lib/charts/model";

const columns = [
  { field: "category", chartDataType: "category" as const },
  { field: "NSA", chartDataType: "series" as const },
  { field: "SA", chartDataType: "series" as const },
];
const rows = [
  { category: "US", NSA: 146, SA: null },
  { category: "CA", NSA: null, SA: 309 },
  { category: "GB", NSA: 37, SA: null },
];
const model = (pivotChart: boolean) =>
  normalizeModel(
    {
      chartType: "line",
      category: "category",
      series: ["NSA", "SA"],
      pivotChart,
    },
    columns,
    rows,
  );

it("keeps sparse pivot line values visible without changing ordinary line defaults", () => {
  expect(
    Object.values(model(true).options!.series).map((style) => style.markers),
  ).toEqual([true, true]);
  expect(
    Object.values(model(false).options!.series).map((style) => style.markers),
  ).toEqual([false, false]);
});

it.each(["stackedLine", "normalizedLine"] as const)(
  "keeps sparse pivot %s values visible",
  (chartType) => {
    const next = normalizeModel(
      {
        chartType,
        category: "category",
        series: ["NSA", "SA"],
        pivotChart: true,
      },
      columns,
      rows,
    );
    expect(next.options!.series.NSA.markers).toBe(true);
    expect(next.options!.series.SA.markers).toBe(true);
  },
);

it("preserves a marker disable through saving and pivot type changes", () => {
  const control = chartControlSchemas.line.fields.find(
    (field) => field.label === "Markers" && field.type === "checkbox",
  )!;
  const disabled = changeControl(model(true), control, false, "line");
  const saved = normalizeModel(
    JSON.parse(JSON.stringify(disabled)),
    columns,
    rows,
  );
  expect(saved.options!.series.NSA.markers).toBe(false);
  expect(saved.options!.series.SA.markersExplicit).toBe(true);
  const column = transitionChartType(saved, {
    ...saved,
    chartType: "groupedColumn",
  });
  const line = transitionChartType(column, { ...column, chartType: "line" });
  const restored = normalizeModel(line, columns, rows);
  expect(restored.options!.series.NSA.markers).toBe(false);
  expect(restored.options!.series.SA.markers).toBe(false);
});

it("retains configured marker geometry when sparse pivot points need a marker", () => {
  const initial = model(true);
  initial.options!.series.NSA.markerSize = 13;
  initial.options!.series.NSA.markerShape = "diamond";
  const column = transitionChartType(initial, {
    ...initial,
    chartType: "groupedColumn",
  });
  const line = normalizeModel(
    transitionChartType(column, { ...column, chartType: "line" }),
    columns,
    rows,
  );
  expect(line.options!.series.NSA).toMatchObject({
    markers: true,
    markerSize: 13,
    markerShape: "diamond",
  });
});
