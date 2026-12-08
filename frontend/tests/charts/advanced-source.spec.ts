import { expect, test, type Locator, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
const reference = JSON.parse(
  readFileSync(
    process.env.WORKSPACE_CHART_ADVANCED_SOURCE_LAYOUTS ??
      new URL("./fixtures/source-advanced-settings.json", import.meta.url),
    "utf8",
  ),
);
async function open(page: Page, type = "groupedColumn") {
  await page.goto("/tests/charts/renderer.html");
  await page.waitForFunction(() => window["chart"]);
  await page.evaluate(async (type) => {
    document.getElementById("root")!.style.cssText = "width:600px;height:400px";
    window["chart"].update({ chartType: type });
    await window["chart"].ready;
  }, type);
  await page.getByRole("button", { name: /^Chart menu$/i }).click();
  await page
    .getByRole("menuitem", { name: "Advanced Settings", exact: true })
    .click();
  const popup = page.getByRole("dialog", {
    name: "Advanced Settings",
    exact: true,
  });
  await expect(popup).toBeVisible();
  return popup;
}
async function snapshot(popup: Locator) {
  return popup.evaluate((root) => {
    const box = root.getBoundingClientRect();
    return {
      groups: [...root.querySelectorAll(".chart-advanced-heading")].map(
        (element) => element.textContent,
      ),
      parts: [
        root,
        root.querySelector("header"),
        ...root.querySelectorAll<HTMLInputElement>("input"),
      ]
        .filter(
          (element): element is HTMLElement =>
            !!element && (element as HTMLElement).checkVisibility(),
        )
        .map((element) => {
          const r = element.getBoundingClientRect(),
            style = getComputedStyle(element),
            input = element as HTMLInputElement;
          return {
            tag: element.tagName === "INPUT" ? "INPUT" : "DIV",
            name:
              element.tagName === "INPUT"
                ? element.getAttribute("aria-label")
                : "",
            type: element.getAttribute("type"),
            checked:
              element.tagName === "INPUT" && input.type === "checkbox"
                ? input.checked
                : undefined,
            value:
              element.tagName === "INPUT" && input.type !== "checkbox"
                ? input.value
                : undefined,
            disabled: element.tagName === "INPUT" ? input.disabled : undefined,
            rect: { x: r.x - box.x, y: r.y - box.y, w: r.width, h: r.height },
            font: style.font,
            color: style.color,
            bg: style.backgroundColor,
            border: style.border,
            borderRadius: style.borderRadius,
          };
        }),
      color: root.querySelector(".chart-control-color > span:nth-child(2)")
        ?.textContent,
    };
  });
}
for (const type of ["groupedColumn", "pie"])
  test(`${type} Advanced Settings matches original dialog and control geometry`, async ({
    page,
  }, info) => {
    const popup = await open(page, type);
    for (const state of ["initial", "enabled"]) {
      if (state === "enabled")
        for (const name of reference.cases[type].initial.groups)
          await popup.getByRole("checkbox", { name, exact: true }).check();
      const actual = await snapshot(popup),
        expected = reference.cases[type][state];
      await info.attach(state, {
        body: JSON.stringify({ actual, expected }, null, 2),
        contentType: "application/json",
      });
      expect(actual).toEqual(expected);
    }
  });
test("All35 chart types expose the original Advanced Settings groups", async ({
  page,
}) => {
  await open(page);
  for (const [type, source] of Object.entries(reference.cases)) {
    await page.evaluate(async (type) => {
      window["chart"].update({ chartType: type });
      await window["chart"].ready;
    }, type);
    await expect
      .poll(() =>
        page
          .getByRole("dialog", { name: "Advanced Settings" })
          .locator(".chart-advanced-heading")
          .allTextContents(),
      )
      .toEqual((source as any).initial.groups);
  }
});
test("Advanced controls bind settings, resize and drag, trap keyboard focus and restore the menu", async ({
  page,
}) => {
  const popup = await open(page);
  await popup.getByRole("checkbox", { name: "Navigator", exact: true }).check();
  await popup
    .getByRole("spinbutton", { name: "Height", exact: true })
    .fill("42");
  await popup
    .getByRole("checkbox", { name: "Mini-Chart", exact: true })
    .check();
  await popup.getByRole("checkbox", { name: "Selecting", exact: true }).check();
  await popup
    .getByRole("checkbox", { name: "Scrolling", exact: true })
    .uncheck();
  await expect(
    popup.getByRole("spinbutton", { name: "Scrolling Step", exact: true }),
  ).toBeDisabled();
  await popup.getByRole("checkbox", { name: "Animation", exact: true }).check();
  const duration = popup.getByRole("spinbutton", {
    name: "Duration (ms)",
    exact: true,
  });
  await duration.fill("300");
  await duration.fill("");
  await expect(duration).toHaveValue("");
  expect(
    await page.evaluate(
      () => window["chart"].getModel().options.animation.duration,
    ),
  ).toBe(0);
  await popup
    .getByRole("spinbutton", { name: "Duration (ms)", exact: true })
    .fill("1500");
  await popup.getByRole("checkbox", { name: "Label", exact: true }).check();
  await popup
    .getByRole("checkbox", { name: "Snap to Node", exact: true })
    .uncheck();
  const options = await page.evaluate(() => window["chart"].getModel().options);
  expect(options.navigator).toMatchObject({
    enabled: true,
    height: 42,
    miniChart: true,
  });
  expect(options.zoom).toMatchObject({ selecting: true, scrolling: false });
  expect(options.animation).toMatchObject({
    enabled: true,
    duration: 1500,
    durationCustom: true,
  });
  expect(options.crosshair).toMatchObject({ label: true, snap: false });
  await popup.getByRole("checkbox", { name: "Navigator", exact: true }).focus();
  await page.keyboard.press("Shift+Tab");
  await expect(
    popup.getByRole("button", { name: "Color", exact: true }),
  ).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(
    popup.getByRole("checkbox", { name: "Navigator", exact: true }),
  ).toBeFocused();
  const before = (await popup.boundingBox())!,
    header = (await popup.locator("header").boundingBox())!;
  await page.mouse.move(header.x + 80, header.y + 20);
  await page.mouse.down();
  await page.mouse.move(header.x + 120, header.y + 50, { steps: 6 });
  await page.mouse.up();
  const moved = (await popup.boundingBox())!;
  expect(moved.x).toBe(before.x + 40);
  const edge = (await popup
    .locator('[data-resizer="bottom-right"]')
    .boundingBox())!;
  await page.mouse.move(edge.x + 2, edge.y + 2);
  await page.mouse.down();
  await page.mouse.move(edge.x + 42, edge.y + 42, { steps: 6 });
  await page.mouse.up();
  expect((await popup.boundingBox())!.width).toBe(before.width + 40);
  await page.keyboard.press("Escape");
  await expect(popup).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: /^Chart menu$/i }),
  ).toBeFocused();
});
