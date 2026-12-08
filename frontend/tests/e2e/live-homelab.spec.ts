import { expect, test } from "@playwright/test";
import ExcelJS from "exceljs";
import { readFile } from "node:fs/promises";
import { saveDashboard, waitForWorkspace } from "./helpers";

const backendURL = process.env.PLAYWRIGHT_LIVE_BACKEND_URL?.replace(/\/+$/, "");
const agentURL = process.env.PLAYWRIGHT_LIVE_AGENT_URL?.replace(/\/+$/, "");
test.skip(
  !backendURL || !agentURL,
  "Set PLAYWRIGHT_LIVE_BACKEND_URL and PLAYWRIGHT_LIVE_AGENT_URL to run real OpenBB/allocator acceptance.",
);

test("live OpenBB Apps, EURUSD table, and allocator agent manifests", async ({
  page,
}, testInfo) => {
  test.setTimeout(180_000);
  const queriedAgents: string[] = [];
  page.on("request", (request) => {
    if (request.url().startsWith(`${agentURL}/v1/query`))
      queriedAgents.push(request.url());
  });
  await page.goto("/app/widgets");
  await waitForWorkspace(page);
  await page.getByTestId("widgets-library-add-data").click();
  await page.getByRole("tab", { name: "Apps", exact: true }).click();
  const connection = page.getByRole("dialog");
  await connection
    .getByLabel("Name", { exact: true })
    .fill("Homelab OpenBB live acceptance");
  await connection.getByLabel("URL", { exact: true }).fill(backendURL!);
  const widgetsResponse = page.waitForResponse(
    (response) =>
      response.url() === `${backendURL}/widgets.json` && response.ok(),
  );
  const appsResponse = page.waitForResponse(
    (response) => response.url() === `${backendURL}/apps.json` && response.ok(),
  );
  await connection.getByRole("button", { name: "Test", exact: true }).click();
  const widgets = await (await widgetsResponse).json();
  const apps = await (await appsResponse).json();
  expect(widgets.currency_price_historical_ecb_obb).toMatchObject({
    type: "table",
    name: "Historical",
  });
  expect(apps).toContainEqual(
    expect.objectContaining({ name: "ECB Explorer" }),
  );
  await expect(
    connection.getByText(`${Object.keys(widgets).length} Widgets found`, {
      exact: false,
    }),
  ).toBeVisible();
  await expect(
    connection.getByText(`${apps.length} Apps found`, { exact: false }),
  ).toBeVisible();
  await connection.getByRole("button", { name: "Add", exact: true }).click();
  await expect(connection).toHaveCount(0);

  await page
    .getByPlaceholder("Search for widgets")
    .fill("Currency Historical Price");
  const currency = page.locator(
    '[data-widget-id="currency_price_historical_ecb_obb"]',
  );
  await expect(currency).toBeVisible();
  await currency.hover();
  await currency.locator("button").last().click();
  await page
    .getByRole("button", { name: "Create New Dashboard", exact: true })
    .click();
  await page.getByRole("button", { name: "Add widgets", exact: true }).click();
  await page
    .getByRole("button", { name: "See Dashboard", exact: true })
    .click();
  await page.waitForURL(/\/app\/[a-f0-9-]+$/);
  const dashboardURL = page.url();
  const widget = page
    .locator(".group\\/widget")
    .filter({ has: page.getByText("Historical", { exact: true }) });
  await expect(widget).toBeVisible();
  const symbol = widget
    .locator('button[aria-haspopup="menu"]')
    .filter({ has: page.locator("span.truncate") })
    .first();
  await symbol.click();
  await page.getByPlaceholder("Search", { exact: true }).fill("EURUSD");
  const pricesResponse = page.waitForResponse((response) => {
    const url = new URL(response.url());
    return (
      url.origin === backendURL &&
      url.pathname === "/api/v1/currency/price/historical" &&
      url.searchParams.get("symbol") === "EURUSD" &&
      response.ok()
    );
  });
  await page.getByText("EURUSD", { exact: true }).click();
  await page.keyboard.press("Escape");
  const payload = await (await pricesResponse).json();
  expect(payload.results.length).toBeGreaterThan(0);
  expect(payload.results[0]).toMatchObject({
    date: expect.any(String),
    close: expect.any(Number),
  });
  await expect(
    widget
      .getByRole("gridcell")
      .filter({ hasText: /^\d{4}-\d{2}-\d{2}/ })
      .first(),
  ).toBeVisible({ timeout: 30_000 });
  await widget.getByRole("button", { name: "Options", exact: true }).click();
  await page.getByRole("menuitem", { name: "Export", exact: true }).click();
  const exportDialog = page.getByRole("dialog").filter({
    has: page.getByRole("heading", { name: "Export widget", exact: true }),
  });
  await exportDialog.getByRole("radio", { name: "XLSX", exact: true }).click();
  const downloading = page.waitForEvent("download");
  await exportDialog
    .getByRole("button", { name: "Export", exact: true })
    .click();
  const output = testInfo.outputPath("eurusd.xlsx");
  await (await downloading).saveAs(output);
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(new Uint8Array(await readFile(output)).buffer);
  const rows = workbook.worksheets[0].getSheetValues().filter(Array.isArray);
  expect(
    rows.some((row) => {
      const values = row.map((value) =>
        value instanceof Date ? value.toISOString().slice(0, 10) : value,
      );
      return (
        values.includes(payload.results[0].date) &&
        values.includes(payload.results[0].close)
      );
    }),
  ).toBe(true);
  await saveDashboard(page);
  await page.reload();
  await waitForWorkspace(page);
  await expect(widget.getByRole("gridcell").first()).toBeVisible({
    timeout: 30_000,
  });
  await expect(
    widget.getByRole("button", { name: "EURUSD", exact: true }),
  ).toBeVisible();

  await page.goto("/app");
  await page.getByPlaceholder("Search for apps").fill("ECB Explorer");
  await expect(
    page.getByText("ECB Explorer", { exact: true }).first(),
  ).toBeVisible();
  await page.goto("/app/ai");
  await page.getByRole("button", { name: "Add Agent", exact: true }).click();
  const agentDialog = page.getByRole("dialog");
  await agentDialog.getByLabel("URL", { exact: true }).fill(agentURL!);
  const manifestResponse = page.waitForResponse(
    (response) => response.url() === `${agentURL}/agents.json` && response.ok(),
  );
  await agentDialog.getByRole("button", { name: "Test", exact: true }).click();
  const manifest = await (await manifestResponse).json();
  expect(manifest.allocator_bot).toMatchObject({
    name: "Allocator Bot",
    endpoints: { query: `${agentURL}/v1/query` },
    features: { streaming: true },
  });
  await expect(
    agentDialog.getByText("1 agent found", { exact: true }),
  ).toBeVisible();
  await agentDialog.getByRole("button", { name: "Add", exact: true }).click();
  const agentCard = page.locator("div.group.rounded-md.border").filter({
    has: page.getByText("Allocator Bot", { exact: true }),
  });
  await expect(
    agentCard.getByText("Allocator Bot", { exact: true }),
  ).toBeVisible();
  await page.reload();
  await waitForWorkspace(page);
  await expect(
    agentCard.getByText("Allocator Bot", { exact: true }),
  ).toBeVisible();
  expect(queriedAgents).toEqual([]);
  await page.goto(dashboardURL);
  await expect(widget.getByRole("gridcell").first()).toBeVisible({
    timeout: 30_000,
  });
});
