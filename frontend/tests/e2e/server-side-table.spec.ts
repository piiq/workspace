import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { serveTableBackend } from "./fixtures/tableBackend";
import { saveDashboard, waitForWorkspace } from "./helpers";

test("built-in server-side tables preserve requests, exports, Markdown results, and saved charts", async ({
  page,
}, info) => {
  test.setTimeout(180_000);
  const server = await serveTableBackend();
  const editorWorkerFailures: string[] = [];
  page.on("console", (message) => {
    if (
      /could not create web worker|falling back to loading web worker code in main thread/i.test(
        message.text(),
      )
    )
      editorWorkerFailures.push(message.text());
  });
  const refreshAndExport = (id: string) =>
    page.evaluate(async (id) => {
      const path = "/src/lib/widgetData.ts";
      const widgets = await import(path);
      const completed = await widgets.refreshWidgetData(id);
      return { completed, exported: await widgets.exportWidgetData(id) };
    }, id);
  try {
    await page.goto("/app/widgets");
    await waitForWorkspace(page);
    await page.getByTestId("widgets-library-add-data").click();
    await page.getByRole("tab", { name: "Apps", exact: true }).click();
    const dialog = page.getByRole("dialog");
    await dialog
      .getByLabel("Name", { exact: true })
      .fill(`Table prices ${Date.now()}`);
    await dialog.getByLabel("URL", { exact: true }).fill(server.url);
    await dialog.getByRole("button", { name: "Test", exact: true }).click();
    await expect(
      dialog.getByText("4 Widgets found", { exact: false }),
    ).toBeVisible();
    await dialog.getByRole("button", { name: "Add", exact: true }).click();
    await page
      .getByRole("button", { name: "Add to new dashboard", exact: true })
      .click();
    await page.waitForURL(/\/app\/[a-f0-9-]+$/);
    const widget = (name: string) =>
      page
        .locator(".group\\/widget")
        .filter({ has: page.getByText(name, { exact: true }) });
    const core = widget("Core prices");
    const community = widget("Simple prices");
    const ssrm = widget("Server prices");
    const advanced = widget("SQL prices");
    await advanced.getByRole("button", { name: "Run", exact: true }).click();
    for (const table of [community, core, ssrm, advanced]) {
      await expect(
        table.getByRole("gridcell", { name: "AAPL", exact: true }),
      ).toBeVisible({ timeout: 15_000 });
    }
    await expect
      .poll(() =>
        server.requests.some(
          (request) =>
            request.path === "/sql" &&
            request.body?.query === "SELECT symbol, price FROM prices",
        ),
      )
      .toBe(true);
    expect(editorWorkerFailures).toEqual([]);
    await ssrm
      .getByRole("columnheader", { name: "Symbol", exact: true })
      .click();
    await expect
      .poll(() =>
        server.requests.some(
          (request) =>
            request.path === "/server" &&
            request.body?.sortModel?.some((sort) => sort.colId === "symbol"),
        ),
      )
      .toBe(true);
    const id = (await ssrm.getAttribute("id"))!;
    const exported = await page.evaluate(async (id) => {
      const path = "/src/lib/widgetData.ts";
      return (await import(path)).exportWidgetData(id);
    }, id);
    expect(JSON.stringify(exported)).toContain("AAPL");
    server.state.price = 456;
    const refreshed = await refreshAndExport(id);
    expect(refreshed.completed).toBe(true);
    expect(refreshed.exported.data).toContainEqual(
      expect.objectContaining({ symbol: "AAPL", price: 456 }),
    );
    await expect(
      ssrm.getByRole("gridcell", { name: /^456(?:\.00)?$/ }),
    ).toBeVisible();
    await ssrm.getByRole("button", { name: "Options", exact: true }).click();
    await page.getByRole("menuitem", { name: "Export", exact: true }).click();
    const exportDialog = page.getByRole("dialog").filter({
      has: page.getByRole("heading", { name: "Export widget", exact: true }),
    });
    await exportDialog.getByRole("radio", { name: "CSV", exact: true }).click();
    const downloading = page.waitForEvent("download");
    await exportDialog
      .getByRole("button", { name: "Export", exact: true })
      .click();
    const downloaded = await downloading;
    const exportPath = info.outputPath("prices.csv");
    await downloaded.saveAs(exportPath);
    expect(await readFile(exportPath, "utf8")).toContain("AAPL");
    const advancedId = (await advanced.getAttribute("id"))!;
    server.state.commentary =
      "Quarterly commentary describes the local price dataset. "
        .repeat(3)
        .trim();
    expect((await refreshAndExport(advancedId)).completed).toBe(true);
    await expect(
      advanced.getByText(server.state.commentary, { exact: true }),
    ).toBeVisible();
    await expect(advanced.getByRole("grid")).toHaveCount(0);
    server.state.commentary =
      "Revised commentary contains the refreshed quarterly price analysis. "
        .repeat(3)
        .trim();
    const markdown = await refreshAndExport(advancedId);
    expect(markdown.completed).toBe(true);
    expect(markdown.exported.data).toEqual([
      { commentary: server.state.commentary },
    ]);
    await expect(
      advanced.getByText(server.state.commentary, { exact: true }),
    ).toBeVisible();
    server.state.commentary = "";
    expect((await refreshAndExport(advancedId)).completed).toBe(true);
    await expect(
      advanced.getByRole("gridcell", { name: "AAPL", exact: true }),
    ).toBeVisible();
    await core.locator("#chart-view-button").click();
    await expect(
      core.getByRole("img", { name: "groupedColumn chart", exact: true }),
    ).toBeVisible();
    await page.evaluate(async () => {
      const path = "/src/lib/state/theme.ts";
      (await import(path)).useThemeStore.getState().setTheme("light");
    });
    await expect(page.locator("html")).not.toHaveClass(/dark/);
    await expect(
      core.getByRole("img", { name: "groupedColumn chart", exact: true }),
    ).toBeVisible();
    await core.getByText("Core prices", { exact: true }).click();
    await saveDashboard(page);
    await page.reload();
    await waitForWorkspace(page);
    await expect(
      ssrm.getByRole("gridcell", { name: "AAPL", exact: true }),
    ).toBeVisible({ timeout: 15_000 });
    await expect(
      core.getByRole("img", { name: "groupedColumn chart", exact: true }),
    ).toBeVisible();
    await expect(
      ssrm.getByRole("columnheader", { name: "Symbol", exact: true }),
    ).toHaveAttribute("aria-sort", "ascending");
  } finally {
    await server.close();
  }
});
