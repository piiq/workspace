import { expect, test } from "@playwright/test";

test("switching column menu tabs preserves single-step navigation and filter text keys", async ({
  page,
}) => {
  await page.goto("/tests/table/renderer.html");
  await page.waitForFunction(() => window["table"]?.engine?.total === 10000);
  await page
    .locator('.grid-header-cell[data-column="symbol"]')
    .click({ button: "right" });
  const menu = page.getByRole("dialog", { name: "Column Menu" });
  for (const tab of ["filter", "columns", "general", "filter", "general"])
    await menu.getByRole("tab", { name: tab, exact: true }).click();
  await menu.getByRole("menuitem", { name: "Pin Column", exact: true }).focus();
  await page.keyboard.press("ArrowDown");
  await expect(
    menu.getByRole("menuitem", { name: "Autosize This Column", exact: true }),
  ).toBeFocused();
  await menu.getByRole("tab", { name: "filter", exact: true }).click();
  const input = menu.getByRole("searchbox", { name: "Search filter values" });
  await input.fill("Technology");
  await input.press("End");
  await input.press("Home");
  expect(
    await input.evaluate((element: HTMLInputElement) => element.selectionStart),
  ).toBe(0);
  await expect(input).toBeFocused();
});

test("a header clipped by its label wrapper shows the complete name", async ({
  page,
}) => {
  await page.goto("/tests/table/renderer.html");
  await page.waitForFunction(() => window["table"]?.engine?.total === 10000);
  const title = "Instrument description ".repeat(12).trim();
  await page.evaluate((title) => {
    const api = window["table"];
    api.setGridOption(
      "columnDefs",
      api
        .getColumnDefs()
        .map((column) =>
          column.field === "symbol"
            ? { ...column, headerName: title, width: 180 }
            : column,
        ),
    );
  }, title);
  await page.locator('.grid-header-cell[data-column="symbol"]').hover();
  await expect(page.getByRole("tooltip")).toHaveText(title);
});

for (const mode of ["dark", "light"] as const)
  for (const scale of [1, 1.25])
    test(`${mode} table portals and pinned cells retain their backgrounds at ${scale * 100}% scale`, async ({
      browser,
    }, info) => {
      const context = await browser.newContext({
        viewport: {
          width: Math.round(1280 / scale),
          height: Math.round(800 / scale),
        },
        deviceScaleFactor: scale,
      });
      const page = await context.newPage();
      await page.goto("/tests/table/renderer.html");
      await page.waitForFunction(
        () => window["table"]?.engine?.total === 10000,
      );
      await page.evaluate(async (mode) => {
        const path = "/src/lib/table/theme.ts",
          { applyTableTheme, defaultTheme } = await import(path),
          api = window["table"];
        document.documentElement.classList.toggle("dark", mode === "dark");
        applyTableTheme(
          document.querySelector(".perspective-table"),
          defaultTheme(mode),
        );
        document.querySelector<HTMLElement>("#root")!.style.cssText =
          "width:700px;height:500px;transform:translate(24px,24px)";
        api.setGridOption(
          "columnDefs",
          api.getColumnDefs().map((column) => ({
            ...column,
            width: 300,
            headerTooltip: `${column.headerName} column description`,
          })),
        );
        api.applyColumnState({ state: [{ colId: "symbol", pinned: "left" }] });
      }, mode);
      const header = page.locator('.grid-header-cell[data-column="symbol"]');
      await header.hover();
      await expect(page.getByRole("tooltip")).toHaveText(
        "Symbol column description",
      );
      expect(
        await page
          .locator(".openbb-grid-tooltip-layer")
          .evaluate((element) => ({
            background: getComputedStyle(element).backgroundColor,
            pointerEvents: getComputedStyle(element).pointerEvents,
          })),
      ).toEqual({ background: "rgba(0, 0, 0, 0)", pointerEvents: "none" });
      await header.getByRole("button", { name: "Symbol column menu" }).click();
      const menu = page.getByRole("dialog", { name: "Column Menu" });
      await expect(menu).toBeVisible();
      expect(
        await menu.evaluate((element) => {
          const style = getComputedStyle(element),
            canvas = document.createElement("canvas"),
            context = canvas.getContext("2d")!;
          context.fillStyle = style.backgroundColor;
          context.fillRect(0, 0, 1, 1);
          return {
            alpha: context.getImageData(0, 0, 1, 1).data[3],
            position: style.position,
          };
        }),
      ).toEqual({ alpha: 255, position: "fixed" });
      await page.keyboard.press("Escape");
      await page.mouse.move(900, 700);
      const pinned = page.locator('.grid-cell.native-pinned[data-row="0"]');
      await expect(pinned).toBeVisible();
      expect(
        await pinned.evaluate(
          (element) => getComputedStyle(element).backgroundColor,
        ),
      ).not.toBe("rgba(0, 0, 0, 0)");
      const pinnedBounds = await pinned.boundingBox();
      const before = await pinned.screenshot({
        path: info.outputPath("pinned-before-scroll.png"),
      });
      await page.locator(".grid-scroll").evaluate((element) => {
        element.scrollLeft = 420;
      });
      await expect
        .poll(() =>
          page
            .locator(".grid-scroll")
            .evaluate((element) => element.scrollLeft),
        )
        .toBe(420);
      await expect(pinned).toHaveText("SYM0");
      expect(await pinned.boundingBox()).toEqual(pinnedBounds);
      expect(
        (
          await pinned.screenshot({
            path: info.outputPath("pinned-after-scroll.png"),
          })
        ).equals(before),
      ).toBe(true);
      await context.close();
    });
