import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";

test("Workspace chart settings expose actions without a plot menu", async ({
  page,
}, info) => {
  await page.goto("/tests/charts/renderer.html?presentation=integrated");
  await page.waitForFunction(() => window["chart"]);
  await page.evaluate(async () => {
    await window["chart"].ready;
    window["chart"].openSettings(true);
  });
  await expect(
    page.getByRole("button", { name: "Chart menu", exact: true }),
  ).toHaveCount(0);
  await expect(page.getByRole("tab")).toHaveCount(4);
  const tabs = await page.getByRole("tab").evaluateAll((buttons) =>
    buttons.map((button) => ({
      box: button.getBoundingClientRect().toJSON(),
      scroll: button.scrollWidth,
      width: button.clientWidth,
    })),
  );
  expect(new Set(tabs.map((tab) => tab.box.y)).size).toBe(2);
  expect(tabs.every((tab) => tab.scroll <= tab.width)).toBe(true);
  await page.getByRole("tab", { name: "Actions", exact: true }).click();
  await page.getByRole("button", { name: "Advanced Settings", exact: true }).click();
  await expect(
    page.getByRole("dialog", { name: "Advanced Settings", exact: true }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(
    page.getByRole("dialog", { name: "Advanced Settings", exact: true }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Unlink from Grid", exact: true }).click();
  expect(await page.evaluate(() => window["chart"].getModel().unlinkChart)).toBe(true);
  const values = await page.evaluate(async () => {
    const chart = window["chart"],
      before = chart.getData()[0].price;
    chart.setData(
      window["chartRows"].map((row) => ({ ...row, price: 500 })),
      window["chartColumns"],
    );
    await chart.ready;
    return { before, frozen: chart.getData()[0].price };
  });
  expect(values.frozen).toBe(values.before);
  await page.getByRole("button", { name: "Link to Grid", exact: true }).click();
  await expect
    .poll(() => page.evaluate(() => window["chart"].getData()[0].price))
    .toBe(500);
  const downloading = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download Chart", exact: true }).click();
  const download = await downloading;
  expect(download.suggestedFilename()).toBe("chart.png");
  const file = info.outputPath("chart.png");
  await download.saveAs(file);
  expect([...readFileSync(file).subarray(0, 8)]).toEqual([
    137, 80, 78, 71, 13, 10, 26, 10,
  ]);
});

test("SVG downloads retain Canvas fill shadows without shadowing strokes", async ({
  page,
}, info) => {
  await page.goto("/tests/charts/renderer.html");
  await page.waitForFunction(() => window["chart"]);
  await page.evaluate(async () => {
    const chart = window["chart"];
    chart.update({ chartType: "radialColumn", series: ["price"] });
    await chart.ready;
    const model = chart.getModel();
    chart.update({
      options: {
        ...model.options,
        series: {
          ...model.options.series,
          price: {
            ...model.options.series.price,
            stroke: "#112233",
            strokeWidth: 3,
            shadow: true,
            shadowColor: "#22446680",
            shadowBlur: 8,
            shadowX: -3,
            shadowY: 5,
          },
        },
      },
    });
    await chart.ready;
  });
  const downloading = page.waitForEvent("download");
  await page.evaluate(() => window["chart"].export("svg", "shadows"));
  const file = info.outputPath("shadows.svg");
  await (await downloading).saveAs(file);
  const actual = await page.evaluate(
    (source) => {
      const svg = new DOMParser().parseFromString(source, "image/svg+xml"),
        shadow = svg.querySelector('feDropShadow[flood-color="#22446680"]')!,
        filter = shadow.parentElement!,
        fill = svg.querySelector(`path[filter="url(#${filter.id})"]`)!,
        stroke = fill.nextElementSibling!;
      return {
        dx: shadow.getAttribute("dx"),
        dy: shadow.getAttribute("dy"),
        blur: shadow.getAttribute("stdDeviation"),
        fillStroke: fill.getAttribute("stroke"),
        stroke: stroke.getAttribute("stroke"),
        strokeFilter: stroke.getAttribute("filter"),
      };
    },
    readFileSync(file, "utf8"),
  );
  expect(actual).toEqual({
    dx: "-3",
    dy: "5",
    blur: "4",
    fillStroke: "none",
    stroke: "#112233",
    strokeFilter: null,
  });
});
