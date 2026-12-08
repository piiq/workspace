import { expect, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { waitForWorkspace } from "../helpers";

export const fred = JSON.parse(
  readFileSync(new URL("./fred-search.json", import.meta.url), "utf8"),
);

export async function connectFred(page: Page, sourceCells = false) {
  const url = `http://workspace-pivot.test/${Date.now()}`;
  await page.route(`${url}/**`, async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("widgets.json"))
      return route.fulfill({
        json: {
          fred: {
            ...fred.widget,
            ...(sourceCells
              ? {
                  data: {
                    ...fred.widget.data,
                    table: {
                      ...fred.widget.data.table,
                      columnsDefs: fred.widget.data.table.columnsDefs.map(
                        (column: Record<string, unknown>) =>
                          column.field === "series_id" ||
                          column.field === "title"
                            ? { ...column, renderFn: ["greenRed"] }
                            : column,
                      ),
                    },
                  },
                }
              : {}),
            gridData: { w: 40, h: 16 },
          },
        },
      });
    if (path.includes("fred_search"))
      return route.fulfill({ json: fred.response });
    return route.fulfill({ json: {} });
  });
  await page.goto("/app/widgets");
  await waitForWorkspace(page);
  await page.getByTestId("widgets-library-add-data").click();
  await page.getByRole("tab", { name: "Apps", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog
    .getByLabel("Name", { exact: true })
    .fill(`FRED pivot ${Date.now()}`);
  await dialog.getByLabel("URL", { exact: true }).fill(url);
  await dialog.getByRole("button", { name: "Test", exact: true }).click();
  await expect(
    dialog.getByText("1 Widget found", { exact: false }),
  ).toBeVisible();
  await dialog.getByRole("button", { name: "Add", exact: true }).click();
  await page
    .getByRole("button", { name: "Add to new dashboard", exact: true })
    .click();
  await page.waitForURL(/\/app\/[a-f0-9-]+$/);
  const widget = page
    .locator(".group\\/widget")
    .filter({ has: page.getByText("Fred Search", { exact: true }) });
  await expect(
    widget.getByRole("gridcell", { name: "JCXFECTH", exact: true }),
  ).toBeVisible();
  return widget;
}
