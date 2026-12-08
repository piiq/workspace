import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";

async function createTableChart(page: Page) {
  await page.goto("/tests/table/renderer.html");
  await page.waitForFunction(() => window["table"]);
  await page.evaluate(async () => {
    const table = window["table"];
    await table.updateGridOptions({
      rowData: [
        {
          label: "A",
          other: "One",
          symbol: "AAA",
          name: "Security A",
          price: 10,
          volume: 100,
        },
        {
          label: "B",
          other: "Two",
          symbol: "AAA",
          name: "Security A",
          price: 20,
          volume: 200,
        },
        {
          label: "C",
          other: "Three",
          symbol: "BBB",
          name: "Security B",
          price: 30,
          volume: 300,
        },
        {
          label: "D",
          other: "Four",
          symbol: "BBB",
          name: "Security B",
          price: 40,
          volume: 400,
        },
      ],
      columnDefs: [
        { field: "label", chartDataType: "category" },
        { field: "other", chartDataType: "category" },
        { field: "symbol", chartDataType: "category" },
        { field: "name", chartDataType: "excluded" },
        { field: "price", cellDataType: "number", chartDataType: "series" },
        { field: "volume", cellDataType: "number", chartDataType: "series" },
      ],
    });
    await table.whenReady();
    const container = document.createElement("div");
    container.style.cssText =
      "position:fixed;left:40px;top:40px;width:800px;height:450px";
    document.body.append(container);
    window["tableChart"] = table.createRangeChart({
      chartType: "line",
      category: "label",
      categoryExplicit: true,
      seriesExplicit: false,
      cellRange: {
        columns: ["label", "price"],
        rowStartIndex: 0,
        rowEndIndex: 1,
      },
      chartContainer: container,
    });
    await window["tableChart"].ready;
  });
}

test("table charts update their selected row bounds, columns and legend context", async ({
  page,
}) => {
  await createTableChart(page);
  const before = await page.evaluate(() => ({
    values: window["tableChart"].getData().map((row) => row.price),
    context: window["tableChart"].getModel().seriesContext,
  }));
  expect(before).toEqual({ values: [10, 20], context: "Security A" });
  const after = await page.evaluate(async () => {
    const chart = window["tableChart"];
    chart.update({
      cellRange: {
        columns: ["label", "volume"],
        rowStartIndex: 2,
        rowEndIndex: 3,
      },
    });
    await chart.ready;
    return {
      labels: chart.getData().map((row) => row.label),
      values: chart.getData().map((row) => row.volume),
      series: chart.getModel().series,
      context: chart.getModel().seriesContext,
    };
  });
  expect(after).toEqual({
    labels: ["C", "D"],
    values: [300, 400],
    series: ["volume"],
    context: "Security B",
  });
});

test("a delayed projection cannot replace a newer category and series choice", async ({
  page,
}) => {
  await createTableChart(page);
  await page.evaluate(() => {
    const table = window["table"],
      project = table.getChartProjection.bind(table);
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    window["releaseProjection"] = release;
    let first = true;
    table.getChartProjection = async (...args) => {
      const result = await project(...args);
      if (first) {
        first = false;
        window["projectionBlocked"] = true;
        await gate;
      }
      return result;
    };
    window["tableChart"].update({ category: "other", series: ["volume"] });
  });
  await page.waitForFunction(() => window["projectionBlocked"]);
  const result = await page.evaluate(async () => {
    const chart = window["tableChart"];
    chart.update({ category: "label", series: ["price"] });
    window["releaseProjection"]();
    await chart.ready;
    return {
      category: chart.getModel().category,
      series: chart.getModel().series,
      values: chart.getData().map((row) => row.price),
    };
  });
  expect(result).toEqual({
    category: "label",
    series: ["price"],
    values: [10, 20],
  });
});

test("readiness and SVG export wait for a replacement table projection", async ({
  page,
}, info) => {
  await createTableChart(page);
  await page.evaluate(() => {
    const table = window["table"],
      project = table.getChartProjection.bind(table);
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    window["releaseProjection"] = release;
    let first = true;
    table.getChartProjection = async (...args) => {
      const result = await project(...args);
      if (first) {
        first = false;
        window["projectionBlocked"] = true;
        await gate;
      }
      return result;
    };
    table.setFilterModel({
      symbol: { filterType: "text", type: "equals", filter: "BBB" },
    });
  });
  await page.waitForFunction(() => window["projectionBlocked"]);
  await page.evaluate(async () => {
    const chart = window["tableChart"];
    window["chartReadySettled"] = false;
    window["chartExportSettled"] = false;
    window["pendingReady"] = chart.ready.then(() => {
      window["chartReadySettled"] = true;
    });
    window["pendingExport"] = chart.export("svg", "filtered-table").then(() => {
      window["chartExportSettled"] = true;
    });
    await new Promise<void>((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
    );
  });
  expect(
    await page.evaluate(() => ({
      ready: window["chartReadySettled"],
      exported: window["chartExportSettled"],
    })),
  ).toEqual({ ready: false, exported: false });
  const downloading = page.waitForEvent("download");
  await page.evaluate(async () => {
    window["releaseProjection"]();
    await Promise.all([window["pendingReady"], window["pendingExport"]]);
  });
  const file = info.outputPath("filtered-table.svg");
  await (await downloading).saveAs(file);
  expect(readFileSync(file, "utf8")).toContain("Security B");
  expect(
    await page.evaluate(() =>
      window["tableChart"].getData().map((row) => row.price),
    ),
  ).toEqual([30, 40]);
});

test("a replacement projection failure rejects readiness and export, then a later update recovers", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await createTableChart(page);
  const failure = await page.evaluate(async () => {
    const table = window["table"],
      chart = window["tableChart"];
    window["originalProjection"] = table.getChartProjection.bind(table);
    table.getChartProjection = async () => {
      throw new Error("Table projection is unavailable");
    };
    chart.update({
      cellRange: {
        columns: ["label", "price"],
        rowStartIndex: 2,
        rowEndIndex: 3,
      },
    });
    const ready = chart.ready.then(
      () => "resolved",
      (error) => error.message,
    );
    const exported = chart.export("svg", "failed-table").then(
      () => "resolved",
      (error) => error.message,
    );
    return Promise.all([ready, exported]);
  });
  expect(failure).toEqual([
    "Table projection is unavailable",
    "Table projection is unavailable",
  ]);
  const message = page.getByText("Table projection is unavailable", {
    exact: true,
  });
  await expect(message).toBeVisible();
  const values = await page.evaluate(async () => {
    const table = window["table"],
      chart = window["tableChart"];
    table.getChartProjection = window["originalProjection"];
    chart.update({
      cellRange: {
        columns: ["label", "price"],
        rowStartIndex: 2,
        rowEndIndex: 3,
      },
    });
    await chart.ready;
    return chart.getData().map((row) => row.price);
  });
  expect(values).toEqual([30, 40]);
  await expect(message).toHaveCount(0);
  expect(errors).toEqual([]);
});

for (const chartType of ["treemap", "sunburst"] as const)
  for (const grouped of [false, true])
    test(`${chartType} table projections retain two hierarchy levels in ${grouped ? "grouped" : "ordinary"} tables`, async ({
      page,
    }) => {
      await page.goto("/tests/table/renderer.html");
      await page.waitForFunction(() => window["table"]);
      const projection = await page.evaluate(
        async ({ chartType, grouped }) => {
          const table = window["table"];
          await table.updateGridOptions({
            rowData: [
              { region: "Europe", desk: "Macro", value: 10 },
              { region: "Europe", desk: "Credit", value: 20 },
              { region: "US", desk: "Macro", value: 30 },
              { region: "US", desk: "Credit", value: 40 },
            ],
            columnDefs: [
              {
                field: "region",
                cellDataType: "text",
                chartDataType: "category",
                enableRowGroup: true,
              },
              {
                field: "desk",
                cellDataType: "text",
                chartDataType: "category",
              },
              {
                field: "value",
                cellDataType: "number",
                chartDataType: "series",
              },
            ],
          });
          if (grouped) {
            table.setRowGroupColumns(["region"]);
            await table.whenReady();
            await table.engine.setDepth(table.state, 1);
            await table.change();
          }
          await table.whenReady();
          const result = await table.getChartProjection(
            { columns: ["region", "desk", "value"] },
            {
              chartType,
              category: "region",
              categories: ["region", "desk"],
              series: ["value"],
            },
          );
          return {
            categories: result.categories,
            rows: result.data.filter((row) => row.region && row.desk),
          };
        },
        { chartType, grouped },
      );
      if (grouped) expect(projection.categories).toEqual(["region", "desk"]);
      expect(projection.rows).toHaveLength(4);
      expect(
        projection.rows.map((row) => [row.region, row.desk, row.value]).sort(),
      ).toEqual([
        ["Europe", "Credit", 20],
        ["Europe", "Macro", 10],
        ["US", "Credit", 40],
        ["US", "Macro", 30],
      ]);
    });
