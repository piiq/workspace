import { expect, test, type Request } from "@playwright/test";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { saveDashboard, waitForWorkspace } from "./helpers";

const current = JSON.parse(
  readFileSync(
    new URL("./fixtures/header-sparkline-current.json", import.meta.url),
    "utf8",
  ),
);

test("current FMP parameter links and FRED sparklines retain their owning controls and cell bounds", async ({
  page,
}) => {
  test.setTimeout(120000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const server = createServer((request, response) => {
    response.setHeader("Access-Control-Allow-Origin", "*");
    response.setHeader(
      "Access-Control-Allow-Headers",
      request.headers["access-control-request-headers"] ?? "Content-Type",
    );
    if (request.method === "OPTIONS") {
      response.writeHead(204);
      response.end();
      return;
    }
    const path = new URL(request.url!, "http://localhost").pathname;
    const data =
      path === "/widgets.json"
        ? current.definitions
        : path.endsWith("/quote")
          ? current.responses.quote
          : path.endsWith("/performance")
            ? current.responses.performance
            : path.endsWith("/release_table")
              ? current.responses.release
              : path.endsWith("/symbols")
                ? [{ label: "FRHC", value: "FRHC" }]
                : path.endsWith("/release_choices")
                  ? [{ label: "Retail sales", value: "9" }]
                  : path.endsWith("/element_choices")
                    ? [{ label: "Retail sales", value: "201241" }]
                    : path.endsWith("/frequency_choices")
                      ? [{ label: "Monthly", value: "monthly" }]
                      : {};
    response.setHeader("Content-Type", "application/json");
    response.end(JSON.stringify(data));
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  let sync: Request | undefined;
  page.on("request", (request) => {
    if (request.url().endsWith("/pro/dash/sync") && request.method() === "POST")
      sync = request;
  });
  try {
    await page.goto("/app/widgets");
    await waitForWorkspace(page);
    await page.getByTestId("widgets-library-add-data").click();
    await page.getByRole("tab", { name: "Apps", exact: true }).click();
    const dialog = page.getByRole("dialog");
    await dialog
      .getByLabel("Name", { exact: true })
      .fill(`Current widget regression ${Date.now()}`);
    await dialog.getByLabel("URL", { exact: true }).fill(url);
    await dialog.getByRole("button", { name: "Test", exact: true }).click();
    await expect(
      dialog.getByText("3 Widgets found", { exact: false }),
    ).toBeVisible();
    await dialog.getByRole("button", { name: "Add", exact: true }).click();
    await page
      .getByRole("button", { name: "Add to new dashboard", exact: true })
      .click();
    await page.waitForURL(/\/app\/[a-f0-9-]+$/);
    await saveDashboard(page);
    const dashboardUrl = page.url();
    const id = new URL(dashboardUrl).pathname.split("/").at(-1)!,
      headers = {
        authorization: sync!.headers().authorization,
        origin: new URL(page.url()).origin,
      };
    // Leave the app before seeding so its unload save cannot replace the fixture.
    await page.goto("about:blank");
    const saved = await page.request.get(sync!.url(), { headers });
    expect(saved.ok()).toBe(true);
    const dashboard = (await saved.json()).owned[id].content;
    expect(
      dashboard.data.widgets.map(
        (widget: { widgetId: string }) => widget.widgetId,
      ),
    ).toContain(
      current.definitions.fred_economy_release_table_custom_obb.widgetId,
    );
    dashboard.data.groups = [
      {
        id: "current-symbols",
        name: "Symbols",
        type: "endpointParam",
        groupById: "symbols",
        value: "FRHC",
        color: "#22c55e",
      },
    ];
    for (const widget of dashboard.data.widgets) {
      if (!widget.widgetId.includes("equity_price")) continue;
      widget.storage.params = {
        ...widget.storage.params,
        symbol: "FRHC",
        provider: "fmp",
      };
      widget.paramGroups = { symbols: "current-symbols" };
      if (widget.widgetId.includes("performance")) {
        const table = widget.data.table;
        table.columnState = {
          ...table.columnState,
          default: {
            ...table.columnState?.default,
            columnPinning: { leftColIds: ["symbol"], rightColIds: [] },
          },
        };
      }
    }
    expect(
      (
        await page.request.post(sync!.url(), {
          headers,
          data: { items: { [id]: dashboard } },
        })
      ).ok(),
    ).toBe(true);
    await page.goto(dashboardUrl);
    await waitForWorkspace(page);
    const showWidget = async (widgetId: string) => {
      const savedWidget = dashboard.data.widgets.find(
        (widget: { widgetId: string }) => widget.widgetId === widgetId,
      );
      const item = page.locator(`[data-widget-id="${savedWidget.id}"]`);
      await expect(item).toBeAttached();
      await item.evaluate((element) =>
        element.scrollIntoView({ block: "start" }),
      );
      const card = page.locator(`.group\\/widget[id="${savedWidget.id}"]`);
      await expect(card).toBeVisible();
      return card;
    };
    const assertPinnedPerformance = async (
      card: ReturnType<typeof page.locator>,
    ) => {
      const symbol = card.getByRole("gridcell", { name: "FRHC", exact: true });
      await expect(symbol).toHaveClass(/native-pinned/);
      await expect(symbol).toHaveCSS("position", "sticky");
      const before = (await symbol.boundingBox())!;
      const scroll = card.locator(".grid-scroll");
      await scroll.evaluate((element) => {
        element.scrollLeft = 200;
      });
      await expect
        .poll(() => scroll.evaluate((element) => element.scrollLeft))
        .toBeGreaterThan(0);
      await expect
        .poll(async () => (await symbol.boundingBox())?.x)
        .toBe(before.x);
      await scroll.evaluate((element) => {
        element.scrollLeft = 0;
      });
    };
    for (const widgetId of [
      current.definitions.equity_price_quote_fmp_obb.widgetId,
      current.definitions.equity_price_performance_fmp_obb.widgetId,
    ]) {
      const card = await showWidget(widgetId);
      if (widgetId.includes("performance")) await assertPinnedPerformance(card);
      await expect(card.locator("._group-dropdown-trigger")).toHaveCount(1);
      const row = card.locator('[data-widget-param-row="0"]');
      await expect(row.locator("._group-dropdown-trigger")).toHaveCount(1);
      await expect(row).toContainText("FRHC");
      for (const visible of [true, false]) {
        await card
          .getByRole("button", { name: "Options", exact: true })
          .click();
        await page
          .getByRole("menuitem", { name: "Parameters", exact: true })
          .click();
        const parameters = page.getByRole("dialog");
        const toggle = parameters.locator('#provider [role="switch"]');
        await expect(toggle).toHaveAttribute("aria-checked", String(!visible));
        await toggle.click();
        await parameters
          .getByRole("button", { name: "Save", exact: true })
          .click();
        await expect(card.locator("._group-dropdown-trigger")).toHaveCount(
          visible ? 2 : 1,
        );
        if (visible) {
          const provider = row.getByPlaceholder("provider", { exact: true });
          await expect(provider).toBeVisible();
          await expect(provider).toHaveValue("fmp");
          expect(
            await provider.evaluate(
              (element) =>
                element
                  .closest(".obb-parameter")
                  ?.querySelectorAll("._group-dropdown-trigger").length,
            ),
          ).toBe(1);
        } else
          await expect(
            row.getByPlaceholder("provider", { exact: true }),
          ).toHaveCount(0);
      }
    }
    const release = await showWidget(
      current.definitions.fred_economy_release_table_custom_obb.widgetId,
    );
    const lines = release.locator(".native-sparkline svg.sparkline");
    await expect(lines.first()).toBeVisible();
    const geometry = () =>
      lines.evaluateAll((nodes) =>
        nodes.map((node) => {
          const line = node.getBoundingClientRect(),
            cell = node.closest(".grid-cell")!.getBoundingClientRect();
          return {
            width: line.width,
            height: line.height,
            left: line.left - cell.left,
            right: cell.right - line.right,
            top: line.top - cell.top,
            bottom: cell.bottom - line.bottom,
          };
        }),
      );
    for (const bounds of await geometry()) {
      expect(bounds.width).toBeGreaterThan(50);
      expect(bounds.height).toBeLessThanOrEqual(32);
      expect(bounds.height).toBeGreaterThan(0);
      expect(
        Math.min(bounds.left, bounds.right, bounds.top, bounds.bottom),
      ).toBeGreaterThanOrEqual(0);
    }
    await saveDashboard(page);
    await page.reload();
    await waitForWorkspace(page);
    for (const widgetId of [
      current.definitions.equity_price_quote_fmp_obb.widgetId,
      current.definitions.equity_price_performance_fmp_obb.widgetId,
    ]) {
      const card = await showWidget(widgetId);
      if (widgetId.includes("performance")) await assertPinnedPerformance(card);
      await expect(card.locator("._group-dropdown-trigger")).toHaveCount(1);
      await expect(
        card.locator('[data-widget-param-row="0"]'),
      ).toContainText("FRHC");
      await expect(
        card.getByPlaceholder("provider", { exact: true }),
      ).toHaveCount(0);
    }
    await showWidget(
      current.definitions.fred_economy_release_table_custom_obb.widgetId,
    );
    await expect(lines.first()).toBeVisible();
    for (const bounds of await geometry())
      expect(bounds.height).toBeLessThanOrEqual(32);
    expect(errors).toEqual([]);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
