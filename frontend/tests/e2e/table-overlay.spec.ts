import { expect, test } from "@playwright/test";
import { createRequire } from "node:module";
import { connectPluginBackend } from "./fixtures/pluginBackend";
const { PNG } = createRequire(import.meta.url)(
  new URL(
    "../../node_modules/playwright-core/lib/utilsBundle.js",
    import.meta.url,
  ).pathname,
);

function pinnedPaint(before: Buffer, after: Buffer) {
  const a = PNG.sync.read(before),
    b = PNG.sync.read(after),
    background = a.data.subarray(0, 4);
  expect([b.width, b.height]).toEqual([a.width, a.height]);
  let left = a.width,
    right = 0,
    top = a.height,
    bottom = 0,
    minimumAlpha = 255;
  for (const y of Array.from({ length: a.height }, (_, i) => i))
    for (const x of Array.from({ length: a.width }, (_, i) => i)) {
      const index = (y * a.width + x) * 4;
      minimumAlpha = Math.min(minimumAlpha, b.data[index + 3]);
      if (a.data.subarray(index, index + 4).equals(background)) continue;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
  let backgroundDifference = 0;
  for (const y of Array.from({ length: a.height }, (_, i) => i))
    for (const x of Array.from({ length: a.width }, (_, i) => i)) {
      if (x >= left - 1 && x <= right + 1 && y >= top - 1 && y <= bottom + 1)
        continue;
      for (const channel of [0, 1, 2, 3])
        backgroundDifference = Math.max(
          backgroundDifference,
          Math.abs(
            b.data[(y * b.width + x) * 4 + channel] - background[channel],
          ),
        );
    }
  const ink = (
    image: { width: number; height: number; data: Buffer },
    x: number,
    y: number,
  ) => {
    if (x < 0 || x >= image.width || y < 0 || y >= image.height) return 0;
    return Math.max(
      ...[0, 1, 2].map((channel) =>
        Math.abs(
          image.data[(y * image.width + x) * 4 + channel] - background[channel],
        ),
      ),
    );
  };
  let best = { error: Infinity, shift: 0 };
  for (const shift of Array.from({ length: 33 }, (_, i) => (i - 16) / 8)) {
    let error = 0;
    for (const y of Array.from(
      { length: bottom - top + 3 },
      (_, i) => top - 1 + i,
    ))
      for (const x of Array.from(
        { length: right - left + 7 },
        (_, i) => left - 3 + i,
      )) {
        const source = x - shift,
          start = Math.floor(source),
          fraction = source - start;
        const difference =
          ink(b, x, y) -
          (ink(a, start, y) * (1 - fraction) + ink(a, start + 1, y) * fraction);
        error += difference * difference;
      }
    if (error < best.error) best = { error, shift };
  }
  return {
    minimumAlpha,
    backgroundDifference,
    glyphShift: Math.abs(best.shift),
  };
}

for (const scale of [1, 1.25])
  test(`table menus, header tooltips and pinned text remain legible at ${scale * 100}% display scale`, async ({
    browser,
  }, info) => {
    const context = await browser.newContext({
      storageState: "playwright/.auth/user.json",
      viewport: {
        width: Math.round(1440 / scale),
        height: Math.round(1000 / scale),
      },
      deviceScaleFactor: scale,
    });
    const page = await context.newPage();
    const { plugin } = await connectPluginBackend(page, {
      plugin: false,
      tableOverlay: true,
    });
    const symbol = plugin.locator('.grid-header-cell[data-column="symbol"]');
    const price = plugin.getByRole("columnheader", {
      name: "Price",
      exact: true,
    });
    await symbol.hover();
    await expect(page.getByRole("tooltip")).toContainText(
      "Instrument description",
    );
    await expect(page.locator(".openbb-grid-tooltip-layer")).toHaveCSS(
      "background-color",
      "rgba(0, 0, 0, 0)",
    );
    await expect(page.locator(".openbb-grid-tooltip-layer")).toHaveCSS(
      "pointer-events",
      "none",
    );
    await price.hover();
    await price.locator(".column-menu").click();
    const menu = page.getByRole("dialog", { name: "Column Menu" });
    await expect(menu).toBeVisible();
    expect(
      await menu.evaluate((element) => {
        const context = document.createElement("canvas").getContext("2d")!;
        context.fillStyle = getComputedStyle(element).backgroundColor;
        context.fillRect(0, 0, 1, 1);
        return context.getImageData(0, 0, 1, 1).data[3];
      }),
    ).toBe(255);
    await menu.screenshot({ path: info.outputPath("opaque-column-menu.png") });
    await page.keyboard.press("Escape");
    await symbol.hover();
    await symbol.locator(".column-menu").click();
    await menu
      .getByRole("menuitem", { name: "Pin Column", exact: true })
      .hover();
    await menu
      .getByRole("menuitemcheckbox", { name: "Pin Left", exact: true })
      .click();
    const cell = plugin.locator('.grid-cell.native-pinned[data-row="0"]');
    await expect(cell).toHaveText("AAPL");
    await page.mouse.move(5, 5);
    const scroll = plugin.locator(".grid-scroll");
    await scroll.evaluate(async (element) => {
      element.scrollLeft = 1;
      await new Promise(requestAnimationFrame);
      element.scrollLeft = 0;
      await new Promise(requestAnimationFrame);
    });
    const pinnedBounds = (await cell.boundingBox())!,
      ratio = await page.evaluate(() => devicePixelRatio),
      left = Math.ceil(pinnedBounds.x * ratio) / ratio,
      top = Math.ceil(pinnedBounds.y * ratio) / ratio,
      clip = {
        x: left,
        y: top,
        width:
          Math.floor((pinnedBounds.x + pinnedBounds.width) * ratio) / ratio -
          left,
        height:
          Math.floor((pinnedBounds.y + pinnedBounds.height) * ratio) / ratio -
          top,
      };
    // Exclude fractional edge pixels outside the pinned cell's painted area.
    const before = await page.screenshot({
      clip,
      path: info.outputPath("pinned-before-scroll.png"),
    });
    await scroll.evaluate((element) => {
      element.scrollLeft = 250;
    });
    await expect
      .poll(() => scroll.evaluate((element) => element.scrollLeft))
      .toBeGreaterThan(0);
    await expect(cell).toHaveText("AAPL");
    expect(await cell.boundingBox()).toEqual(pinnedBounds);
    const after = await page.screenshot({
      clip,
      path: info.outputPath("pinned-after-scroll.png"),
    });
    // Fractional physical scroll can shift Chromium sticky text's raster phase;
    // the opaque pinned background must not reveal any neighboring text.
    const paint = pinnedPaint(before, after);
    expect(paint.minimumAlpha).toBe(255);
    expect(paint.backgroundDifference).toBe(0);
    expect(paint.glyphShift).toBeLessThanOrEqual(0.5);
    await context.close();
  });
