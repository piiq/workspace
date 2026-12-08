import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";

test("table preview chart dialog matches original chrome, resizing, maximize and close", async ({
  page,
  context,
}) => {
  test.skip(
    !process.env.WORKSPACE_REFERENCE_URL,
    "Set WORKSPACE_REFERENCE_URL for original dialog comparison.",
  );
  const native = await context.newPage();
  await native.goto(
    `${process.env.WORKSPACE_REFERENCE_URL}/tests/chart-integrated-reference.html?stock&dialog&plot&series=price`,
  );
  await native.waitForFunction(() => document.body.dataset.ready === "true");
  // The standalone native fixture omits Workspace's global font declarations.
  await native.evaluate(
    async (font) => {
      const face = new FontFace("Roboto", `url(data:font/ttf;base64,${font})`, {
        weight: "100 900",
      });
      document.fonts.add(await face.load());
      await document.fonts.ready;
    },
    readFileSync(
      new URL(
        "../../public/assets/fonts/Roboto-VariableFont_wdth,wght.ttf",
        import.meta.url,
      ),
    ).toString("base64"),
  );
  await page.goto("/tests/table/renderer.html");
  await page.waitForFunction(() => window["table"]);
  await page.evaluate(() => {
    document.body.style.minHeight = "100vh";
    window["table"].createRangeChart({
      chartType: "groupedColumn",
      cellRange: { columns: ["name", "price"] },
    });
  });
  const own = page.getByRole("dialog", { name: "Range Chart", exact: true });
  await expect(own).toBeVisible();
  const measure = async (target: typeof page, source: boolean) =>
    target
      .locator(source ? ".ag-dialog" : ".workspace-chart-dialog")
      .evaluate((root, source) => {
        const r = root.getBoundingClientRect(),
          selectors = source
            ? [
                ".ag-panel-title-bar",
                ".ag-panel-title-bar-title",
                ".ag-panel-title-bar-buttons",
                ".ag-dialog-button",
                ".ag-button",
                ".ag-chart",
              ]
            : [
                "header",
                "header>span",
                ".chart-dialog-title-buttons",
                "[data-maximize]",
                "[data-close]",
                ".chart-dialog-content",
              ];
        return {
          bounds: { x: r.x, y: r.y, width: r.width, height: r.height },
          parts: [
            root,
            ...selectors.map((selector) => root.querySelector(selector)!),
          ].map((element) => {
            const b = element.getBoundingClientRect(),
              s = getComputedStyle(element);
            return {
              box: {
                x: b.x - r.x,
                y: b.y - r.y,
                width: b.width,
                height: b.height,
              },
              font: s.font,
              color: s.color,
              background: s.backgroundColor,
              border: s.border,
              borderRadius: s.borderRadius,
              shadow: s.boxShadow,
            };
          }),
        };
      }, source);
  expect(await measure(page, false)).toEqual(await measure(native, true));
  const resize = async (
    target: typeof page,
    selector: string,
    dx: number,
    dy: number,
  ) => {
    const b = await target.locator(selector).boundingBox();
    await target.mouse.move(b!.x + b!.width / 2, b!.y + b!.height / 2);
    await target.mouse.down();
    await target.mouse.move(
      Math.max(0, b!.x + b!.width / 2 + dx),
      Math.max(0, b!.y + b!.height / 2 + dy),
      { steps: 5 },
    );
    await target.mouse.up();
  };
  for (const delta of [
    [80, 40],
    [-1000, -1000],
  ]) {
    await resize(
      native,
      ".ag-resizer-bottomRight",
      ...(delta as [number, number]),
    );
    await resize(
      page,
      ".workspace-chart-dialog [data-edge=se]",
      ...(delta as [number, number]),
    );
    expect(await own.boundingBox()).toEqual(
      await native.locator(".ag-dialog").boundingBox(),
    );
  }
  await native.locator(".ag-dialog-button").click();
  await own.getByRole("button", { name: "Maximize", exact: true }).click();
  expect(await own.boundingBox()).toEqual(
    await native.locator(".ag-dialog").boundingBox(),
  );
  await native.locator(".ag-dialog-button").click();
  await own.getByRole("button", { name: "Restore", exact: true }).click();
  expect(await own.boundingBox()).toEqual(
    await native.locator(".ag-dialog").boundingBox(),
  );
  await own.getByRole("button", { name: "Close", exact: true }).click();
  await expect(own).toHaveCount(0);
});
