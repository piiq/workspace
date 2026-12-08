import { expect, test, type Request } from "@playwright/test";
import { readFileSync } from "node:fs";
import { saveDashboard, waitForWorkspace } from "./helpers";

const savedCpi = JSON.parse(
  readFileSync(
    new URL("../charts/fixtures/saved-cpi-chart.json", import.meta.url),
    "utf8",
  ),
);

test("saved grouped CPI data restores its chart, menu, and theme navigation", async ({
  page,
}) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  let syncRequest: Request | undefined;
  page.on("request", (request) => {
    if (request.url().endsWith("/pro/dash/sync") && request.method() === "POST")
      syncRequest = request;
  });
  const name = `CPI regression ${Date.now()}`;
  await page.goto("/app/widgets");
  await waitForWorkspace(page);
  await page.getByTestId("widgets-library-add-data").click();
  await page.getByRole("tab", { name: "File", exact: true }).click();
  const uploaded = page.waitForResponse(
    (response) =>
      response.url().endsWith("/pro/files") &&
      response.request().method() === "POST",
  );
  await page
    .locator("#data-connector-upload")
    .setInputFiles("tests/charts/fixtures/cpi-quarterly-yoy.json");
  expect((await uploaded).ok()).toBe(true);
  await expect(
    page
      .getByRole("tabpanel", { name: "File", exact: true })
      .locator("svg#check"),
  ).toBeVisible();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.getByLabel("Name", { exact: true }).fill(name);
  await page.getByRole("button", { name: "Upload", exact: true }).click();
  await page
    .getByRole("button", { name: "Add to new dashboard", exact: true })
    .click();
  await page.waitForURL(/\/app\/[a-f0-9-]+$/);
  const dashboardUrl = page.url(),
    tabId = new URL(dashboardUrl).pathname.split("/").at(-1)!;
  await expect(
    page.getByRole("gridcell").filter({ hasText: "2010-01-01" }).first(),
  ).toBeVisible();
  await saveDashboard(page);
  const headers = {
    authorization: syncRequest!.headers().authorization,
    origin: new URL(dashboardUrl).origin,
  };
  const response = await page.request.get(syncRequest!.url(), { headers });
  expect(response.ok()).toBe(true);
  const dashboard = (await response.json()).owned[tabId].content;
  const current = dashboard.data.widgets.find((widget) => widget.name === name);
  current.data = { ...current.data, table: savedCpi.table };
  current.storage = {
    ...current.storage,
    chartView: { enabled: false, chartType: "line" },
    default: { ...current.storage?.default, chartModel: savedCpi.chartModel },
    chartModel: savedCpi.chartModel,
  };
  const saved = await page.request.post(syncRequest!.url(), {
    headers,
    data: { items: { [tabId]: dashboard } },
  });
  expect(saved.ok()).toBe(true);
  await page.reload();
  await waitForWorkspace(page);
  const widget = page
    .locator(".group\\/widget")
    .filter({ has: page.getByText(name, { exact: true }) });
  await expect(widget.getByText("denmark", { exact: true })).toBeVisible();
  await expect(
    widget.getByRole("gridcell").filter({ hasText: "2010-01-01" }).first(),
  ).toBeVisible();
  await widget.locator("#chart-view-button").click();
  await expect(
    widget.getByRole("img", { name: "line chart", exact: true }),
  ).toBeVisible();
  await expect(
    widget.getByRole("button", { name: "Columns", exact: true }),
  ).not.toBeVisible();
  await expect(
    widget.locator(".workspace-chart-plot .js-line").first(),
  ).toHaveAttribute("d", /[ML]/);
  const paint = await widget
    .locator(".workspace-chart-plot .js-line")
    .first()
    .evaluate((path) => ({
      stroke: parseFloat(getComputedStyle(path).strokeWidth),
      visibility: getComputedStyle(path).visibility,
      height: path.getBoundingClientRect().height,
    }));
  expect(paint.stroke).toBeGreaterThan(0);
  expect(paint.height).toBeGreaterThan(0);
  expect(paint.visibility).toBe("visible");
  await expect(
    widget.getByText("No data available to be charted.", { exact: true }),
  ).toHaveCount(0);
  await expect(widget.locator(".workspace-chart-grouped-axis text")).toHaveText(
    ["australia", "denmark"],
  );
  expect(
    await widget
      .locator(".workspace-chart-plot")
      .evaluate((plot: any) => new Set(plot.data[0].x).size),
  ).toBe(2);
  await expect(
    widget.getByRole("button", { name: "Chart menu", exact: true }),
  ).toHaveCount(0);
  if (
    !(await widget
      .getByRole("tab", { name: "Actions", exact: true })
      .isVisible())
  ) {
    await widget.getByRole("button", { name: "Options", exact: true }).click();
    await page
      .getByRole("menuitem", { name: "Chart settings", exact: true })
      .click();
  }
  await widget.getByRole("tab", { name: "Actions", exact: true }).click();
  await widget
    .getByRole("button", { name: "Advanced Settings", exact: true })
    .click();
  await expect(
    page.getByRole("dialog", { name: "Advanced Settings", exact: true }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await widget.getByRole("tab", { name: "Chart", exact: true }).click();
  const pressed = widget.locator(
    "[aria-label='Chart themes'] button[aria-pressed=true]",
  );
  const initial = await pressed.getAttribute("aria-label");
  await widget
    .getByRole("button", { name: "Next chart theme", exact: true })
    .click();
  await expect(pressed).not.toHaveAttribute("aria-label", initial!);
  await widget
    .getByRole("button", { name: "Previous chart theme", exact: true })
    .click();
  await expect(pressed).toHaveAttribute("aria-label", initial!);
  await widget.getByRole("tab", { name: "Set Up", exact: true }).click();
  await widget.getByRole("combobox", { name: "Category", exact: true }).click();
  await page.getByRole("option", { name: "Date", exact: true }).click();
  await expect
    .poll(() =>
      widget.locator(".workspace-chart-plot").evaluate((plot: any) => ({
        values: plot.data[0].y.filter(Number.isFinite).length,
        dates: plot._fullLayout.xaxis.ticktext.some((text) =>
          /^2010-/.test(text),
        ),
      })),
    )
    .toEqual({ values: 61, dates: true });
  await saveDashboard(page);
  await page.reload();
  await waitForWorkspace(page);
  await expect(
    widget.getByRole("img", { name: "line chart", exact: true }),
  ).toBeVisible();
  await expect(
    widget.locator(".workspace-chart-plot .js-line").first(),
  ).toBeVisible();
  await expect(
    widget.getByText("No data available to be charted.", { exact: true }),
  ).toHaveCount(0);
  await expect
    .poll(() =>
      widget
        .locator(".workspace-chart-plot")
        .evaluate((plot: any) =>
          plot._fullLayout.xaxis.ticktext.some((text) => /^2010-/.test(text)),
        ),
    )
    .toBe(true);
  expect(
    errors.filter((error) =>
      /aggregate|chart|perspective|maximum update/i.test(error),
    ),
  ).toEqual([]);
});
