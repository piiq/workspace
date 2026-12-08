import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";

const current = JSON.parse(
  readFileSync(
    new URL("../e2e/fixtures/header-sparkline-current.json", import.meta.url),
    "utf8",
  ),
);

for (const scale of [1, 1.25])
  test(`current FRED trend geometry fits its cell through resize and refresh at ${scale * 100}% scale`, async ({
    browser,
  }, info) => {
    const context = await browser.newContext({ deviceScaleFactor: scale });
    const page = await context.newPage();
    await page.goto("/tests/table/renderer.html");
    await page.waitForFunction(() => window["table"]?.engine?.total === 10000);
    await page.evaluate(
      ({ columns, rows }) => {
        const api = window["table"];
        api.setGridOption("columnDefs", columns);
        api.setGridOption("rowData", rows);
      },
      {
        columns:
          current.definitions.fred_economy_release_table_custom_obb.data.table.columnsDefs.filter(
            (column: { field: string }) =>
              ["series", "trend"].includes(column.field),
          ),
        rows: current.responses.release,
      },
    );
    const sparkline = page.locator(".native-sparkline svg").first();
    await expect(sparkline).toBeVisible();
    const geometry = () =>
      sparkline.evaluate((node: SVGSVGElement) => {
        const svg = node.getBoundingClientRect(),
          cell = node.closest(".grid-cell")!.getBoundingClientRect(),
          view = node.viewBox.baseVal;
        return {
          width: svg.width,
          height: svg.height,
          viewWidth: view.width,
          viewHeight: view.height,
          left: svg.left - cell.left,
          right: cell.right - svg.right,
          top: svg.top - cell.top,
          bottom: cell.bottom - svg.bottom,
          cellHeight: cell.height,
        };
      });
    const initial = await geometry();
    expect(initial.height).toBe(30);
    expect(
      Math.min(initial.left, initial.right, initial.top, initial.bottom),
    ).toBeGreaterThanOrEqual(0);
    expect(initial.width).toBeCloseTo(initial.viewWidth, 1);
    expect(initial.height).toBe(initial.viewHeight);
    await page.evaluate(async () => {
      window["table"].applyColumnState({
        state: [{ colId: "trend", width: 280 }],
      });
      await window["table"].whenReady();
    });
    await expect.poll(async () => (await geometry()).width).toBe(268);
    await page.evaluate(async () => {
      window["table"].setGridOption("rowHeight", 48);
      await window["table"].whenReady();
    });
    await expect.poll(async () => (await geometry()).height).toBe(46);
    const previous = await sparkline.locator("polyline").getAttribute("points");
    await page.evaluate(async (rows) => {
      const api = window["table"];
      api.setGridOption("rowData", [
        { ...rows[0], trend: [...rows[0].trend].reverse() },
        ...rows.slice(1),
      ]);
      await api.whenReady();
    }, current.responses.release);
    await expect(sparkline.locator("polyline")).not.toHaveAttribute(
      "points",
      previous!,
    );
    const updated = await geometry();
    expect(
      Math.min(updated.left, updated.right, updated.top, updated.bottom),
    ).toBeGreaterThanOrEqual(0);
    expect(updated.width).toBeCloseTo(updated.viewWidth, 1);
    expect(updated.height).toBe(updated.viewHeight);
    await sparkline.screenshot({
      path: info.outputPath("fred-trend-resized.png"),
    });
    await context.close();
  });

test("manifest sparklines leave missing or invalid values empty and render valid history", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/tests/table/renderer.html");
  await page.waitForFunction(() => window["table"]?.engine?.total === 10000);
  await page.evaluate(async () => {
    await window["table"].updateGridOptions({
      columnDefs: [
        { field: "symbol" },
        { field: "trend", sparkline: { type: "line", dataField: "history" } },
      ],
      rowData: [
        { symbol: "VALID", trend: null, history: [1, 2, 3] },
        { symbol: "NULL", trend: null, history: null },
        { symbol: "MISSING" },
        { symbol: "TEXT", history: "N/A" },
        { symbol: "OBJECT", history: { close: 1 } },
        { symbol: "EMPTY", history: [] },
      ],
    });
  });
  await expect(
    page.locator(
      '.grid-cell[data-row="0"][data-col="1"] .native-sparkline svg',
    ),
  ).toBeVisible();
  await expect(page.locator(".native-sparkline svg")).toHaveCount(1);
  for (const row of [1, 2, 3, 4, 5])
    await expect(
      page.locator(
        `.grid-cell[data-row="${row}"][data-col="1"] .native-sparkline`,
      ),
    ).toBeEmpty();
  await expect(
    page.getByRole("gridcell", { name: "EMPTY", exact: true }),
  ).toBeVisible();
  expect(errors).toEqual([]);
});
