import { expect, test } from "@playwright/test";
import { connectFred } from "./fixtures/fredSearch";
import { connectPluginBackend } from "./fixtures/pluginBackend";

test("Columns sidebar retains data column widths with long manifest labels", async ({
  page,
}) => {
  const { plugin } = await connectPluginBackend(page, {
    plugin: false,
    tableLayout: true,
  });
  const grid = plugin.getByRole("grid");
  const widths = () =>
    grid
      .locator(".grid-header-cell")
      .evaluateAll((cells) =>
        cells.map((cell) => cell.getBoundingClientRect().width),
      );
  const firstHeader = grid.locator(".grid-header-cell").first();
  await firstHeader.hover();
  const resize = (await firstHeader.locator(".column-resize").boundingBox())!;
  const originalWidth = (await firstHeader.boundingBox())!.width;
  await page.mouse.move(
    resize.x + resize.width / 2,
    resize.y + resize.height / 2,
  );
  await page.mouse.down();
  await page.mouse.move(
    resize.x + resize.width / 2 + 90,
    resize.y + resize.height / 2,
    { steps: 4 },
  );
  await page.mouse.up();
  await expect
    .poll(async () => (await firstHeader.boundingBox())!.width)
    .toBeGreaterThan(originalWidth + 80);
  const before = await widths();
  const widgetId = await plugin.getAttribute("id");
  const viewportBefore = await grid
    .locator(".grid-scroll")
    .evaluate((element) => element.clientWidth);
  await plugin.getByRole("button", { name: "Columns", exact: true }).click();
  const panel = plugin.locator(".table-columns-panel");
  await expect(panel).toBeVisible();
  await expect
    .poll(() =>
      panel.evaluate((element) => element.getBoundingClientRect().width),
    )
    .toBe(250);
  await expect
    .poll(async () =>
      page.evaluate(async (id) => {
        const path = "/src/lib/state/app.ts";
        const { useAppStore } = await import(/* @vite-ignore */ path);
        const dashboard = location.pathname.split("/").at(-1)!;
        return useAppStore
          .getState()
          .items[dashboard]?.data?.widgets?.find((widget) => widget.id === id)
          ?.data?.table?.columnState?.default?.sideBar?.openToolPanel;
      }, widgetId),
    )
    .toBe("columns");
  expect(await widths()).toEqual(before);
  const viewportOpen = await grid
    .locator(".grid-scroll")
    .evaluate((element) => element.clientWidth);
  expect(viewportOpen).toBeGreaterThan(100);
  expect(viewportBefore - viewportOpen).toBeGreaterThanOrEqual(250);
  expect(viewportBefore - viewportOpen).toBeLessThan(255);
  const handle = panel.locator(".native-panel-resize");
  const box = (await handle.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 - 40, box.y + box.height / 2);
  await page.mouse.up();
  await expect
    .poll(() =>
      panel.evaluate((element) => element.getBoundingClientRect().width),
    )
    .toBe(290);
  expect(await widths()).toEqual(before);
  await plugin.getByRole("button", { name: "Columns", exact: true }).click();
  await expect(panel).toBeHidden();
  await expect
    .poll(() =>
      grid.locator(".grid-scroll").evaluate((element) => element.clientWidth),
    )
    .toBe(viewportBefore);
  expect(await widths()).toEqual(before);
});

test("header hover reveals inactive controls while sorted and filtered controls remain visible", async ({
  page,
}) => {
  const { plugin } = await connectPluginBackend(page, {
    plugin: false,
    tableLayout: true,
  });
  const price = plugin.getByRole("columnheader", {
    name: "Price",
    exact: true,
  });
  const symbol = plugin.locator('.grid-header-cell[data-column="symbol"]');
  await plugin.getByRole("gridcell", { name: "AAPL", exact: true }).hover();
  for (const header of [price, symbol]) {
    await expect(header.locator(".column-menu")).toHaveCSS("opacity", "0");
    await expect(header.locator(".sort-indicators")).toHaveCSS("opacity", "0");
  }
  expect(
    await price
      .locator(".column-resize")
      .evaluate((element) => getComputedStyle(element, "::after").opacity),
  ).toBe("0");
  await price.hover();
  await expect(price.locator(".column-menu")).toHaveCSS("opacity", "1");
  await expect(price.locator(".sort-indicators")).toHaveCSS("opacity", "1");
  await expect(symbol.locator(".column-menu")).toHaveCSS("opacity", "0");
  expect(
    await price
      .locator(".column-resize")
      .evaluate((element) => getComputedStyle(element, "::after").opacity),
  ).toBe("1");
  await price.locator(".column-label").click();
  await expect(price).toHaveAttribute("aria-sort", "ascending");
  await plugin.getByRole("gridcell", { name: "AAPL", exact: true }).hover();
  await expect(price.locator(".sort-indicators")).toHaveCSS("opacity", "1");
  await expect(price.locator(".column-menu")).toHaveCSS("opacity", "0");
  await price.hover();
  await price.locator(".column-menu").click();
  await page.getByRole("tab", { name: "filter", exact: true }).click();
  await page
    .getByRole("spinbutton", { name: "Filter Value", exact: true })
    .fill("123");
  await page.getByRole("button", { name: "Apply", exact: true }).click();
  await plugin.getByRole("gridcell", { name: "AAPL", exact: true }).hover();
  await expect(price.locator(".column-menu.filtered")).toHaveCSS(
    "opacity",
    "1",
  );
  await expect(symbol.locator(".sort-indicators")).toHaveCSS("opacity", "0");
});

for (const sourceCells of [false, true])
  test(`dragging rendered cell text selects a range after row and column selections (${sourceCells ? "React renderer" : "plain text"})`, async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    const widget = await connectFred(page, sourceCells);
    const cell = (row: number, col: number) =>
      widget.locator(`.grid-cell[data-row="${row}"][data-col="${col}"]`);
    await expect(
      cell(0, 0).locator(sourceCells ? "p" : ".cell-value"),
    ).toBeVisible();
    const textPoint = (row: number, col: number) =>
      cell(row, col).evaluate((element) => {
        const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
        let text = walker.nextNode();
        while (text && !text.textContent?.trim()) text = walker.nextNode();
        if (!text) throw new Error("Cell has no rendered text");
        const range = document.createRange();
        range.selectNodeContents(text);
        const bounds = range.getBoundingClientRect();
        return {
          x: bounds.x + Math.min(bounds.width / 2, 20),
          y: bounds.y + bounds.height / 2,
        };
      });
    const drag = async (reverse = false) => {
      const start = await textPoint(reverse ? 1 : 0, reverse ? 1 : 0);
      const end = await textPoint(reverse ? 0 : 1, reverse ? 0 : 1);
      await page.mouse.move(start.x, start.y);
      await page.mouse.down();
      await page.mouse.move(end.x, end.y, { steps: 12 });
      await page.mouse.up();
      await expect(widget.locator(".grid-cell.range-selected")).toHaveCount(4);
      expect(await page.evaluate(() => getSelection()?.toString())).toBe("");
    };
    await drag();
    const point = await textPoint(0, 0);
    await page.mouse.dblclick(point.x, point.y);
    await expect(widget.locator(".grid-cell.range-selected")).toHaveCount(
      await widget.locator(".grid-header-cell").count(),
    );
    await drag(true);
    await page.keyboard.press("Escape");
    await widget.locator(".grid-header-cell .column-label").first().dblclick();
    await expect(widget.locator(".grid-cell.range-selected")).toHaveCount(
      await widget.locator('.grid-cell[data-col="0"]').count(),
    );
    await drag();
    expect(errors).toEqual([]);
  });
