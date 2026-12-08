import { expect, test } from "@playwright/test";

test("FRED timestamps with UTC offsets render, update and export without date coercion errors", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/tests/table/renderer.html");
  await page.waitForFunction(() => window["table"]?.engine?.total === 10000);
  const rows = [
    {
      series_id: "JCXFECTH",
      observation_start: "2026-01-01",
      observation_end: "2029-01-01",
      last_updated: "2026-09-16T14:09:27-05:00",
      realtime_end: "9999-12-31",
    },
    {
      series_id: "PCE",
      observation_start: "1959-01-01",
      observation_end: "2026-10-01",
      last_updated: "2026-12-07T08:12:34.123+05:30",
      realtime_end: "2026-12-07",
    },
    {
      series_id: "EMPTY",
      observation_start: null,
      observation_end: null,
      last_updated: null,
      realtime_end: null,
    },
  ];
  await page.evaluate(async (rows) => {
    const table = window["table"];
    await table.updateGridOptions({
      columnDefs: Object.keys(rows[0]).map((field) => ({
        field,
        useValueFormatterForExport: false,
      })),
      rowData: rows,
      getRowId: ({ data }) => data.series_id,
    });
    await table.whenReady();
  }, rows);
  await expect(
    page.getByRole("gridcell", { name: "JCXFECTH", exact: true }),
  ).toBeVisible();
  expect(
    await page.evaluate(() => window["table"].getDisplayedRowCount()),
  ).toBe(3);
  expect(await page.evaluate(() => window["table"].getDataAsCsv())).toContain(
    rows[0].last_updated,
  );
  const updated = { ...rows[0], last_updated: "2026-12-07T08:12:34+05:30" };
  const raw = await page.evaluate(async (updated) => {
    const table = window["table"];
    table.applyTransactionAsync({ update: [updated] });
    await table.flushAsyncTransactions();
    await table.whenReady();
    return table.engine.rawData(table.state);
  }, updated);
  expect(raw).toContainEqual(updated);
  expect(await page.evaluate(() => window["table"].getDataAsCsv())).toContain(
    updated.last_updated,
  );
  await page.evaluate(async () => {
    const table = window["table"];
    table.setFilterModel({
      observation_start: {
        filterType: "date",
        type: "greaterThan",
        dateFrom: "2020-01-01",
      },
    });
    await table.whenReady();
  });
  await expect(
    page.getByRole("gridcell", { name: "JCXFECTH", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("gridcell", { name: "PCE", exact: true }),
  ).toHaveCount(0);
  expect(errors).toEqual([]);
});
