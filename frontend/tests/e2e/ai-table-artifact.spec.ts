import { expect, test } from "@playwright/test";
import { connectPluginBackend } from "./fixtures/pluginBackend";
import { saveDashboard, waitForWorkspace } from "./helpers";

test("streamed AI table artifacts mount Perspective, sort, copy, create a widget and persist", async ({
  page,
  context,
}) => {
  test.setTimeout(120_000);
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const fixture = await connectPluginBackend(page, {
    plugin: false,
    tableArtifact: true,
  });
  await page.goto("/app/ai?tab=ai-agents");
  await page.getByRole("button", { name: "Add Agent", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("URL", { exact: true }).fill(fixture.url);
  await dialog.getByRole("button", { name: "Test", exact: true }).click();
  await expect(dialog.getByRole("button", { name: "Add", exact: true })).toBeEnabled();
  await dialog.getByRole("button", { name: "Add", exact: true }).click();
  await expect(dialog).not.toBeVisible();
  await page.goto(fixture.dashboardUrl);
  await waitForWorkspace(page);
  await page
    .locator("#expand-copilot-btn")
    .evaluate((button: HTMLButtonElement) => button.click());
  const input = page.locator("#copilot-input");
  await input.fill("Show table artifact");
  await page.locator("#send-copilot-message").click();
  const artifact = page.locator('#message-box [id="Local streamed prices"]');
  await expect(
    artifact.locator(".workspace-table-artifact.perspective-table"),
  ).toBeVisible();
  const table = artifact.getByRole("grid");
  await expect(
    table.getByRole("columnheader", { name: "Market Cap", exact: true }),
  ).toBeVisible();
  await expect(
    table.getByRole("gridcell", { name: "AAPL", exact: true }),
  ).toBeVisible();
  await expect(
    table.getByRole("gridcell", { name: "MSFT", exact: true }),
  ).toBeVisible();
  await expect(
    table.getByRole("gridcell", { name: "NVDA", exact: true }),
  ).toBeVisible();
  const symbol = table.getByRole("columnheader", { name: "Symbol", exact: true });
  await symbol.click();
  await expect(symbol).toHaveAttribute("aria-sort", "ascending");
  await symbol.click();
  await expect(symbol).toHaveAttribute("aria-sort", "descending");
  await expect(table.locator('.grid-cell[data-row="0"][data-col="0"]')).toHaveText(
    "NVDA",
  );
  await artifact.getByTestId("copy-table-button").click();
  await expect
    .poll(() => page.evaluate(() => navigator.clipboard.readText()))
    .toBe("AAPL\t1234.5678\ttrue\nMSFT\t2345.6789\tfalse\nNVDA\t3456.789\t");
  await artifact.getByTestId("create-widget-from-table-button").click();
  const created = page
    .locator(".group\\/widget")
    .filter({ has: page.getByText("Local streamed prices", { exact: true }) });
  await expect(
    created.getByRole("gridcell", { name: "AAPL", exact: true }),
  ).toBeVisible();
  await expect(
    created.getByRole("columnheader", { name: "Market Cap", exact: true }),
  ).toBeVisible();
  await saveDashboard(page);
  await page.reload();
  await waitForWorkspace(page);
  await expect(
    created.getByRole("gridcell", { name: "AAPL", exact: true }),
  ).toBeVisible();
  await expect(
    created.getByRole("columnheader", { name: "Market Cap", exact: true }),
  ).toBeVisible();
});
