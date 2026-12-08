import { expect, test } from "@playwright/test";
import { connectPluginBackend } from "./fixtures/pluginBackend";
import { saveDashboard, waitForWorkspace } from "./helpers";

for (const format of ["legacy", "nested"] as const) {
  test(`table cell actions and hover cards preserve ${format} manifest metadata`, async ({
    page,
  }) => {
    const fixture = await connectPluginBackend(page, {
      plugin: false,
      cellActions: format,
    });
    const widget = fixture.plugin;
    await widget.getByText("Company details", { exact: true }).hover();
    await expect(
      page.getByRole("heading", { name: "Instrument details", exact: true }),
    ).toBeVisible();
    await expect(
      page.getByText("Issuer: Acme Inc", { exact: true }),
    ).toBeVisible();
    await widget.getByText("MSFT", { exact: true }).click();
    await expect(widget.getByRole("textbox")).toHaveValue("MSFT");
    await expect(
      widget.getByRole("gridcell", { name: "MSFT", exact: true }),
    ).toHaveCount(2);
    await saveDashboard(page);
    await page.reload();
    await waitForWorkspace(page);
    await expect(widget.getByRole("textbox")).toHaveValue("MSFT");
    await widget.getByText("Company details", { exact: true }).hover();
    await expect(
      page.getByText("Issuer: Acme Inc", { exact: true }),
    ).toBeVisible();
  });
}
