import { expect, test } from "@playwright/test";
import { connectFred, fred } from "./fixtures/fredSearch";
import { saveDashboard, waitForWorkspace } from "./helpers";

test("FRED pivot and grouping survive sidebar updates, chart toggles, save, and reload", async ({
  page,
}, info) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const widget = await connectFred(page);
  const widgetId = (await widget.getAttribute("id"))!;
  const attachLine = async (name: string) => {
    const storage = await page.evaluate(async () => {
      const path = "/src/lib/state/app.ts";
      const { useAppStore } = await import(/* @vite-ignore */ path);
      const dashboard = location.pathname.split("/").at(-1)!;
      return useAppStore
        .getState()
        .items[
          dashboard
        ]?.data?.widgets?.find((current) => current.name === "Fred Search")
        ?.storage;
    });
    const traces = await widget
      .locator(".workspace-chart-plot")
      .evaluate((element: HTMLElement & { data?: Record<string, unknown>[] }) =>
        element.data?.map(({ type, mode, name, x, y, marker, visible }) => ({
          type,
          mode,
          name,
          x,
          y,
          marker,
          visible,
        })),
      );
    await info.attach(name, {
      body: JSON.stringify({ storage, traces }, null, 2),
      contentType: "application/json",
    });
  };
  await widget.getByRole("button", { name: "Columns", exact: true }).click();
  const panel = widget.locator(".table-columns-panel");
  await expect(panel).toBeVisible();
  await panel
    .getByRole("checkbox", { name: "Pivot Mode", exact: true })
    .check();
  await expect(
    panel.getByRole("checkbox", { name: "Pivot Mode", exact: true }),
  ).toBeChecked();
  await panel
    .getByRole("textbox", { name: "Filter Columns Input" })
    .fill("Frequency");
  await panel
    .locator('[data-column-field="frequency"] .native-column-grip')
    .dragTo(panel.locator('[data-zone="group"]'));
  await expect(
    panel.locator('[data-zone="group"] [data-field="frequency"]'),
  ).toBeVisible();
  await panel
    .getByRole("textbox", { name: "Filter Columns Input" })
    .fill("Seasonal Adjustment Short");
  await panel
    .locator(
      '[data-column-field="seasonal_adjustment_short"] .native-column-grip',
    )
    .dragTo(panel.locator('[data-zone="pivot"]'));
  await expect(
    panel.locator(
      '[data-zone="pivot"] [data-field="seasonal_adjustment_short"]',
    ),
  ).toBeVisible();
  await panel
    .getByRole("textbox", { name: "Filter Columns Input" })
    .fill("Popularity");
  await panel
    .locator('[data-column-field="popularity"] .native-column-grip')
    .dragTo(panel.locator('[data-zone="value"]'));
  await expect(
    panel.locator('[data-zone="value"] [data-field="popularity"]'),
  ).toBeVisible();
  await panel.getByRole("textbox", { name: "Filter Columns Input" }).fill("");
  await expect(
    widget
      .getByRole("columnheader")
      .filter({ hasText: /sum\(Popularity\)|Popularity/ })
      .first(),
  ).toBeVisible();
  await saveDashboard(page);
  await expect
    .poll(async () => {
      const path = "/src/lib/state/app.ts";
      return page.evaluate(async (path) => {
        const { useAppStore } = await import(/* @vite-ignore */ path);
        const dashboard = location.pathname.split("/").at(-1)!;
        const current = useAppStore
          .getState()
          .items[
            dashboard
          ]?.data?.widgets?.find((value: any) => value.name === "Fred Search");
        const saved = current?.data?.table?.columnState?.default_pivot;
        return { pivot: saved?.pivot, aggregation: saved?.aggregation };
      }, path);
    })
    .toEqual({
      pivot: { pivotMode: true, pivotColIds: ["seasonal_adjustment_short"] },
      aggregation: { aggregationModel: [{ colId: "popularity", aggFunc: "sum" }] },
    });
  await page.reload();
  await waitForWorkspace(page);
  await expect(panel).toBeVisible();
  await expect(
    panel.getByRole("checkbox", { name: "Pivot Mode", exact: true }),
  ).toBeChecked();
  for (const [zone, field] of [
    ["group", "frequency"],
    ["pivot", "seasonal_adjustment_short"],
    ["value", "popularity"],
  ])
    await expect(
      panel.locator(`[data-zone="${zone}"] [data-field="${field}"]`),
    ).toBeVisible();
  await widget.locator("button:has(svg#chevrons-left)").click();
  await widget.locator("#chart-view-button").click({ timeout: 10_000 });
  await expect(
    widget.getByRole("img", { name: "groupedColumn chart", exact: true }),
  ).toBeVisible();
  await expect(
    widget
      .locator(
        ".workspace-chart-plot .js-line:visible,.workspace-chart-plot .point path:visible",
      )
      .first(),
  ).toBeVisible();
  await expect(
    widget.getByText("No data available to be charted.", { exact: true }),
  ).toHaveCount(0);
  for (const prefix of ["NSA", "SA"])
    await expect(
      widget.getByRole("switch", {
        name: new RegExp(`^${prefix} - Popularity,`),
      }),
    ).toBeVisible();
  await widget.getByRole("button", { name: "Options", exact: true }).click();
  await page
    .getByRole("menuitem", { name: "Chart settings", exact: true })
    .click();
  await widget.getByRole("tab", { name: "Chart", exact: true }).click();
  await widget.getByRole("button", { name: "Line", exact: true }).click();
  await expect(
    widget.getByRole("img", { name: "line chart", exact: true }),
  ).toBeVisible();
  try {
    await expect(
      widget.locator(".workspace-chart-plot .scatterlayer path.point:visible"),
    ).toHaveCount(3);
  } finally {
    await attachLine("pivot-line.json");
  }
  await widget.locator("#chart-view-button").click({ timeout: 10_000 });
  await expect(
    panel.getByRole("checkbox", { name: "Pivot Mode", exact: true }),
  ).toBeChecked();
  await expect(
    panel.locator('[data-zone="group"] [data-field="frequency"]'),
  ).toBeVisible();
  const first = (await widget
    .locator('.grid-cell[data-row="0"][data-col="0"]')
    .boundingBox())!;
  const last = (await widget
    .locator('.grid-cell[data-row="2"][data-col="2"]')
    .boundingBox())!;
  await page.mouse.move(first.x + first.width / 2, first.y + first.height / 2);
  await page.mouse.down();
  await page.mouse.move(last.x + last.width / 2, last.y + last.height / 2, {
    steps: 6,
  });
  await page.mouse.up();
  await expect(widget.locator(".grid-cell.range-selected")).toHaveCount(9);
  await widget
    .locator('.grid-cell[data-row="0"][data-col="1"]')
    .click({ button: "right" });
  await expect(widget.locator(".grid-cell.range-selected")).toHaveCount(9);
  await page.getByRole("menuitem", { name: "Chart", exact: true }).hover();
  await expect(
    page.getByRole("menuitem", { name: "Bar", exact: true }),
  ).not.toHaveAttribute("aria-disabled", "true");
  await page.getByRole("menuitem", { name: "Bar", exact: true }).hover();
  await page.getByRole("menuitem", { name: "Grouped", exact: true }).click();
  const child = page
    .locator(".group\\/widget")
    .filter({ has: page.getByText(/Fred Search\s+- Chart/, { exact: true }) });
  await expect(
    child.getByRole("img", { name: "groupedColumn chart", exact: true }),
  ).toBeVisible();
  const childId = (await child.getAttribute("id"))!;
  for (const prefix of ["NSA", "SA"])
    await expect(
      child.getByRole("switch", {
        name: new RegExp(`^${prefix} - sum\\(Popularity\\),`),
      }),
    ).toBeVisible();
  await expect(
    child.locator(".workspace-chart-plot .point path:visible").first(),
  ).toBeVisible();
  const snapshot = await page.evaluate(async () => {
    const path = "/src/lib/state/app.ts";
    const { useAppStore } = await import(/* @vite-ignore */ path);
    const dashboard = location.pathname.split("/").at(-1)!;
    return useAppStore
      .getState()
      .items[
        dashboard
      ]?.data?.widgets?.find((current) => current.widgetId === "ag_chart_from_table")
      ?.storage?.rowData;
  });
  expect(snapshot).toHaveLength(3);
  expect(
    snapshot.reduce(
      (sum: number, row: Record<string, unknown>) =>
        sum +
        Object.entries(row)
          .filter(
            ([key, value]) =>
              key.startsWith("pivot_") && typeof value === "number",
          )
          .reduce((total, [, value]) => total + Number(value), 0),
      0,
    ),
  ).toBe(
    fred.response.results.reduce(
      (sum: number, row: { popularity: number }) => sum + row.popularity,
      0,
    ),
  );
  await page
    .locator(`.react-grid-item[data-widget-id="${widgetId}"]`)
    .scrollIntoViewIfNeeded();
  await expect(widget).toBeVisible();
  await panel
    .getByRole("checkbox", { name: "Pivot Mode", exact: true })
    .uncheck();
  await expect(panel).toBeVisible();
  await expect(
    panel.locator('[data-zone="group"] [data-field="frequency"]'),
  ).toBeVisible();
  await expect
    .poll(async () =>
      page.evaluate(async () => {
        const path = "/src/lib/state/app.ts";
        const { useAppStore } = await import(/* @vite-ignore */ path);
        const dashboard = location.pathname.split("/").at(-1)!;
        return useAppStore
          .getState()
          .items[
            dashboard
          ]?.data?.widgets?.find((current) => current.name === "Fred Search")
          ?.storage?.isPivotMode;
      }),
    )
    .toBe(false);
  await saveDashboard(page);
  await page.reload();
  await waitForWorkspace(page);
  await expect(panel).toBeVisible();
  await expect(
    panel.getByRole("checkbox", { name: "Pivot Mode", exact: true }),
  ).not.toBeChecked();
  await expect(
    panel.locator('[data-zone="group"] [data-field="frequency"]'),
  ).toBeVisible();
  await page
    .locator(`.react-grid-item[data-widget-id="${childId}"]`)
    .scrollIntoViewIfNeeded();
  await expect(
    child.locator(".workspace-chart-plot .point path:visible").first(),
  ).toBeVisible();
  await page
    .locator(`.react-grid-item[data-widget-id="${widgetId}"]`)
    .scrollIntoViewIfNeeded();
  await expect(widget).toBeVisible();
  await widget.locator("button:has(svg#chevrons-left)").click();
  await widget.locator("#chart-view-button").click({ timeout: 10_000 });
  await expect(
    widget.getByRole("img", { name: "line chart", exact: true }),
  ).toBeVisible();
  await widget.locator("#chart-view-button").click({ timeout: 10_000 });
  await panel
    .getByRole("checkbox", { name: "Pivot Mode", exact: true })
    .check();
  await widget.locator("#chart-view-button").click({ timeout: 10_000 });
  await expect(
    widget.getByRole("img", { name: "line chart", exact: true }),
  ).toBeVisible();
  try {
    await expect(
      widget.locator(".workspace-chart-plot .scatterlayer path.point:visible"),
    ).toHaveCount(3);
  } finally {
    await attachLine("restored-pivot-line.json");
  }
  expect(
    errors.filter((error) => /pivot|chart|perspective|ownership/i.test(error)),
  ).toEqual([]);
});
