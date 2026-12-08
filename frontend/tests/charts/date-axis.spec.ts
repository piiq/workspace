import { expect, test } from "@playwright/test";

for (const [span, expected] of [
  [536, [1, 5, 9, 13, 17, 21, 25, 29, 33, 37, 41, 45, 49, 53, 57, 61]],
  [300, [2, 10, 18, 26, 34, 42, 50, 58]],
] as const)
  test(`CPI Date labels retain native sampling in a ${span}px plot without removing data`, async ({
    page,
  }) => {
    await page.goto("/tests/charts/renderer.html");
    await page.waitForFunction(() => window["chart"]);
    const result = await page.evaluate(async (span) => {
      const layoutPath = "/src/lib/charts/layout.ts",
        modelPath = "/src/lib/charts/model.ts",
        figurePath = "/src/lib/charts/figure.ts",
        { layoutCategoryAxisTicks } = await import(layoutPath),
        { defaultAxis, normalizeModel } = await import(modelPath),
        { createChartFigure } = await import(figurePath),
        rows = [
          { date: undefined, value: undefined },
          { date: undefined, value: undefined },
          ...Array.from({ length: 61 }, (_, index) => ({
            date: new Date(Date.UTC(2010, index * 3, 1))
              .toISOString()
              .slice(0, 10),
            value: 1 + index / 10,
          })),
        ],
        labels = rows.map((row) => row.date ?? ""),
        axis = {
          ...defaultAxis(true),
          autoRotate: true,
          labelMinSpacing: 5,
          font: {
            fontFamily: "Verdana, sans-serif",
            fontSize: 11,
            color: "#fff",
          },
        },
        ticks = layoutCategoryAxisTicks(labels, axis, span, [-0.1, 62.1]),
        columns = [
          {
            field: "date",
            cellDataType: "dateString",
            chartDataType: "category",
          },
          { field: "value", cellDataType: "number", chartDataType: "series" },
        ],
        model = normalizeModel(
          {
            chartType: "line",
            category: "date",
            series: ["value"],
            prepared: true,
            options: { axes: { x: axis }, legend: { enabled: false } },
          },
          columns,
          rows,
        ),
        before = JSON.stringify(rows),
        figure = createChartFigure(rows, model, columns, {
          width: span + 64,
          height: 400,
        });
      return {
        ticks,
        domain: figure.layout.xaxis.categoryarray.length,
        points: figure.data[0].y.length,
        numeric: figure.data[0].y.filter(Number.isFinite).length,
        visible: figure.layout.xaxis.ticktext.filter(Boolean),
        unchanged: before === JSON.stringify(rows),
      };
    }, span);
    expect(result.ticks).toEqual({ indices: [...expected], rotation: -25 });
    expect(result.domain).toBe(63);
    expect(result.points).toBe(63);
    expect(result.numeric).toBe(61);
    expect(result.visible.length).toBeLessThan(20);
    expect(
      result.visible.every((label: string) => /^20\d\d-\d\d-\d\d$/.test(label)),
    ).toBe(true);
    expect(result.unchanged).toBe(true);
  });
