import { expect, test } from "@playwright/test";

test("filtered Spot Rates charts repair duplicate saved fields and retain the filtered rows", async ({
  page,
}) => {
  await page.goto("/tests/table/renderer.html");
  await page.waitForFunction(() => window["table"]?.engine?.total === 10000);
  const result = await page.evaluate(async () => {
    const table = window["table"];
    const rows = Array.from({ length: 24 }, (_, index) => {
      const date = new Date(Date.UTC(2020, index, 1))
        .toISOString()
        .slice(0, 10);
      return [
        { date, maturity: "year_2", rate: 1 + index / 10 },
        { date, maturity: "year_10", rate: 3 + index / 10 },
      ];
    }).flat();
    await table.updateGridOptions({
      rowData: rows,
      columnDefs: [
        {
          field: "date",
          headerName: "Date",
          cellDataType: "dateString",
          chartDataType: "category",
        },
        { field: "maturity", headerName: "Maturity", cellDataType: "text" },
        {
          field: "rate",
          headerName: "Rate",
          cellDataType: "number",
          chartDataType: "series",
        },
      ],
    });
    table.setFilterModel({
      maturity: { filterType: "text", type: "contains", filter: "_2" },
    });
    await table.whenReady();
    const state = JSON.stringify(table.getState());
    const container = document.createElement("div");
    container.style.cssText =
      "position:fixed;left:40px;top:80px;width:900px;height:500px";
    document.body.append(container);
    const chart = table.createRangeChart({
      chartType: "line",
      cellRange: { columns: ["date", "maturity", "rate", "date", "rate"] },
      series: ["rate", "rate"],
      seriesExplicit: true,
      chartContainer: container,
    });
    await chart.ready;
    window["filteredChart"] = chart;
    document.getElementById("root")!.style.display = "none";
    return {
      series: chart.getModel().series,
      rows: chart.getData(),
      unchanged: state === JSON.stringify(table.getState()),
    };
  });
  expect(result.series).toEqual(["rate"]);
  expect(result.rows).toHaveLength(24);
  expect(result.rows.map((row) => row.rate)).toEqual(
    Array.from({ length: 24 }, (_, index) => 1 + index / 10),
  );
  expect(result.unchanged).toBe(true);
  const plot = page.locator(".workspace-chart-plot");
  await expect
    .poll(() => plot.evaluate((element: any) => element.data?.length))
    .toBe(1);
  expect(await plot.evaluate((element: any) => element.data[0].name)).toBe(
    "Rate",
  );
  expect(await plot.evaluate((element: any) => element.data[0].y.length)).toBe(
    24,
  );
  await page.evaluate(async () => {
    const table = window["table"];
    table.setFilterModel({});
    await table.whenReady();
    await window["filteredChart"].ready;
  });
  await expect
    .poll(() => plot.evaluate((element: any) => element.data[0].y.length))
    .toBe(48);
  expect(await plot.evaluate((element: any) => element.data.length)).toBe(1);
});
