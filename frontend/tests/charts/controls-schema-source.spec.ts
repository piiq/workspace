import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { chartTypes } from "../../src/lib/charts/types";
import { loadSourceApplicationFonts } from "./source-fonts";
const { PNG } = createRequire(import.meta.url)(
  new URL(
    "../../node_modules/playwright-core/lib/utilsBundle.js",
    import.meta.url,
  ).pathname,
);
const source = JSON.parse(
  readFileSync(
    new URL("./fixtures/source-specialized-layouts.json", import.meta.url),
    "utf8",
  ),
).datasets.base;
async function setup(page: Page, type: string) {
  await page.goto("/tests/charts/renderer.html");
  await page.waitForFunction(() => window["chart"]);
  await page.evaluate(async (type) => {
    document.getElementById("root")!.style.cssText = "width:860px;height:400px";
    const data = [
      { sector: "Alpha", price: 10, volume: 100, change: 3 },
      { sector: "Beta", price: -5, volume: 200, change: -2 },
      { sector: "Gamma", price: 20, volume: 300, change: 4 },
    ];
    window["chart"].setData(data, [
      { field: "sector", headerName: "Sector", chartDataType: "category" },
      ...["price", "volume", "change"].map((field) => ({
        field,
        headerName: field[0].toUpperCase() + field.slice(1),
        chartDataType: "series",
      })),
    ]);
    window["chart"].update({
      chartType: type,
      category: "sector",
      series: ["price", "volume", "change"],
    });
    await window["chart"].ready;
    window["chart"].openSettings(true);
  }, type);
  await page.getByRole("tab", { name: "Customize", exact: true }).click();
}
for (const [type] of chartTypes)
  test(`${type} Customize exposes original source group hierarchy and collapsed geometry`, async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await setup(page, type);
    const actual = await page
      .locator(".workspace-chart-customize")
      .evaluate((root) => {
        const panel = root
          .closest(".workspace-chart-controls")!
          .getBoundingClientRect();
        return [
          ...root.querySelectorAll<HTMLElement>("[data-control-group]"),
        ].map((element) => {
          const header = element.querySelector<HTMLElement>(
              ":scope >summary,:scope >.chart-control-group-heading",
            )!,
            r = header.getBoundingClientRect();
          return {
            path: element.dataset.controlGroup,
            visible:
              !!r.width &&
              (!element.closest("details:not([open])") ||
                element.closest("details:not([open])") === element),
            bounds: r.width
              ? {
                  x: r.x - panel.x,
                  y: r.y - panel.y,
                  width: r.width,
                  height: r.height,
                }
              : undefined,
          };
        });
      });
    const expected = source[type].controls.groupDetails.filter(
      (group) => group.title,
    );
    expect(actual.map((group) => group.path)).toEqual(
      expected.map((group) => group.path.join("/")),
    );
    const top = actual.filter((group) => group.visible),
      native = expected.filter((group) => group.bounds);
    expect(top).toHaveLength(native.length);
    for (const [index, group] of top.entries())
      expect(group.bounds).toEqual(native[index].bounds);
    expect(errors).toEqual([]);
  });
test("source Series controls apply to all series in the selected family", async ({
  page,
}) => {
  await setup(page, "groupedColumn");
  await page.locator('[data-control-group="Series"]>summary').click();
  await page
    .locator('[data-chart-control="Series/Stroke Width"]')
    .getByRole("spinbutton")
    .fill("4");
  await expect
    .poll(() =>
      page.evaluate(() =>
        Object.values(window["chart"].getModel().options.series).map(
          (series: any) => series.strokeWidth,
        ),
      ),
    )
    .toEqual([4, 4, 4]);
  await page.evaluate(async () => {
    window["chart"].update({ chartType: "columnLineCombo" });
    await window["chart"].ready;
  });
  const selector = page
    .locator('[data-chart-control="Series/Series Type"]')
    .getByRole("combobox");
  await expect(selector).toContainText("Line");
  await page
    .locator('[data-chart-control="Series/Line Width"]')
    .getByRole("spinbutton")
    .fill("6");
  await expect
    .poll(() =>
      page.evaluate(() => {
        const s = window["chart"].getModel().options.series;
        return [
          s.price.strokeWidth,
          s.volume.strokeWidth,
          s.change.strokeWidth,
        ];
      }),
    )
    .toEqual([0, 0, 6]);
  await selector.click();
  await page.getByRole("option", { name: "Column", exact: true }).click();
  await page
    .locator('[data-chart-control="Series/Stroke Width"]')
    .getByRole("spinbutton")
    .fill("3");
  await expect
    .poll(() =>
      page.evaluate(() => {
        const s = window["chart"].getModel().options.series;
        return [
          s.price.strokeWidth,
          s.volume.strokeWidth,
          s.change.strokeWidth,
        ];
      }),
    )
    .toEqual([3, 3, 6]);
});
test("pie callout and sector font controls update distinct rendered labels", async ({
  page,
}) => {
  await setup(page, "pie");
  await page.locator('[data-control-group="Series"]>summary').click();
  const size = page
    .locator('[data-chart-control="Series/Callout Labels/Size"]')
    .getByRole("combobox");
  await size.click();
  await page.getByRole("option", { name: "20", exact: true }).click();
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          window["chart"].getModel().options.series.price.calloutFont.fontSize,
      ),
    )
    .toBe(20);
  await expect
    .poll(() =>
      page.evaluate(() =>
        (document.querySelector(".workspace-chart-scene") as any).__scene.nodes
          .filter(
            (node) =>
              node.kind === "text" &&
              ["Alpha", "Beta", "Gamma"].includes(node.text),
          )
          .map((node) => node.font.fontSize),
      ),
    )
    .toEqual([20, 20]);
  const sector = page
    .locator('[data-chart-control="Series/Sector Labels/Size"]')
    .getByRole("combobox");
  await sector.click();
  await page.getByRole("option", { name: "18", exact: true }).click();
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          window["chart"].getModel().options.series.price.sectorFont.fontSize,
      ),
    )
    .toBe(18);
  await expect
    .poll(() =>
      page.evaluate(() =>
        (document.querySelector(".workspace-chart-scene") as any).__scene.nodes
          .filter(
            (node) => node.kind === "text" && ["10", "20"].includes(node.text),
          )
          .map((node) => node.font.fontSize),
      ),
    )
    .toEqual([18, 18]);
  await expect(page.getByText("Inner radius", { exact: true })).toHaveCount(0);
});
test("family formatting applies to added series, resets across types, and Tooltip Mode retains Multiple", async ({
  page,
}) => {
  await setup(page, "groupedColumn");
  await page.getByRole("tab", { name: "Set Up", exact: true }).click();
  await page
    .getByRole("button", { name: "Remove Volume", exact: true })
    .click();
  await page.getByRole("tab", { name: "Customize", exact: true }).click();
  await page.locator('[data-control-group="Series"]>summary').click();
  await page
    .locator('[data-chart-control="Series/Fill Opacity"]')
    .getByRole("spinbutton")
    .fill("0.25");
  const tooltips = page
    .locator('[data-chart-control="Series/Tooltips/Tooltip Mode"]')
    .getByRole("combobox");
  await tooltips.click();
  await page.getByRole("option", { name: "Single", exact: true }).click();
  await expect
    .poll(() =>
      page.evaluate(() => window["chart"].getModel().options.tooltipMode),
    )
    .toBe("single");
  await tooltips.click();
  await page.getByRole("option", { name: "Multiple", exact: true }).click();
  await expect
    .poll(() =>
      page.evaluate(() => window["chart"].getModel().options.tooltipMode),
    )
    .toBe("shared");
  await page.getByRole("tab", { name: "Set Up", exact: true }).click();
  await page
    .getByRole("combobox", { name: "Add a series", exact: true })
    .click();
  await page.getByRole("option", { name: "Volume", exact: true }).click();
  await expect
    .poll(() =>
      page.evaluate(() =>
        Object.values(window["chart"].getModel().options.series).map(
          (style: any) => style.fillOpacity,
        ),
      ),
    )
    .toEqual([0.25, 0.25, 0.25]);
  await page.evaluate(async () => {
    window["chart"].update({ chartType: "stackedColumn" });
    await window["chart"].ready;
  });
  await expect
    .poll(() =>
      page.evaluate(() =>
        Object.values(window["chart"].getModel().options.series).map(
          (style: any) => style.fillOpacity,
        ),
      ),
    )
    .toEqual([1, 1, 1]);
});
test("Histogram shows resolved automatic bins without storing an explicit bin count", async ({
  page,
}) => {
  await setup(page, "histogram");
  await page.locator('[data-control-group="Series"]>summary').click();
  await expect(
    page
      .locator('[data-chart-control="Series/Bin count"]')
      .getByRole("spinbutton"),
  ).toHaveValue("14");
  expect(
    await page.evaluate(() => window["chart"].getModel().options.histogramBins),
  ).toBe(0);
});
test("Predefined font weight restores the original numeric theme weight", async ({
  page,
}) => {
  await setup(page, "pie");
  await page.evaluate(async () => {
    window["chart"].update({
      options: { title: { enabled: true, font: { fontWeight: 700 } } },
    });
    await window["chart"].ready;
  });
  await page.locator('[data-control-group="Titles"]>summary').click();
  const weight = page
    .locator('[data-chart-control="Titles/Chart Title/Weight"]')
    .getByRole("combobox");
  await expect(weight).toContainText("Predefined");
  await weight.click();
  await page.getByRole("option", { name: "Bold", exact: true }).click();
  await weight.click();
  await page.getByRole("option", { name: "Predefined", exact: true }).click();
  expect(
    await page.evaluate(
      () => window["chart"].getModel().options.title.font.fontWeight,
    ),
  ).toBe(700);
});
test("numeric slider fields retain invalid text and use Source zero fallback without wheel edits", async ({
  page,
  context,
}) => {
  test.skip(
    !process.env.WORKSPACE_REFERENCE_URL,
    "Set WORKSPACE_REFERENCE_URL for original numeric slider validation.",
  );
  const native = await context.newPage();
  await native.goto(
    `${process.env.WORKSPACE_REFERENCE_URL}/tests/chart-integrated-reference.html?workspace&plot&type=groupedColumn&series=price,volume,change`,
  );
  await native.waitForFunction(() => document.body.dataset.ready === "true");
  await loadSourceApplicationFonts(native);
  await native.evaluate(() => {
    const { api, ref } = window["integratedChartReference"];
    api.openChartToolPanel({ chartId: ref.chartId, panel: "format" });
  });
  await native
    .locator(".ag-group-title-bar")
    .filter({ hasText: "Series" })
    .click();
  await setup(page, "groupedColumn");
  await page.locator('[data-control-group="Series"]>summary').click();
  const own = page
      .locator('[data-chart-control="Series/Stroke Width"]')
      .getByRole("spinbutton"),
    original = native
      .locator(".ag-slider:visible")
      .filter({ hasText: "Stroke Width" })
      .locator("input[type=number]");
  await own.fill("4");
  await original.fill("4");
  await native.waitForFunction(
    () =>
      window["integratedChartReference"].ref.chart.chart.series[0].properties
        .strokeWidth === 4,
  );
  await own.fill("20");
  await original.fill("20");
  await expect(own).toHaveValue(await original.inputValue());
  expect(
    await own.evaluate((input: HTMLInputElement) => input.validity.valid),
  ).toBe(
    await original.evaluate((input: HTMLInputElement) => input.validity.valid),
  );
  await expect
    .poll(() =>
      page.evaluate(
        () => window["chart"].getModel().options.series.price.strokeWidth,
      ),
    )
    .toBe(0);
  await native.waitForFunction(
    () =>
      window["integratedChartReference"].ref.chart.chart.series[0].properties
        .strokeWidth === 0,
  );
  await own.fill("5");
  await own.focus();
  expect(
    await own.evaluate(
      (input) =>
        !input.dispatchEvent(
          new WheelEvent("wheel", {
            deltaY: 100,
            cancelable: true,
            bubbles: true,
          }),
        ),
    ),
  ).toBe(true);
  await expect(own).toHaveValue("5");
  await native.close();
});
test("numeric category Axis Type exposes the exact native Time Format labels and values", async ({
  page,
  context,
}) => {
  test.skip(
    !process.env.WORKSPACE_REFERENCE_URL,
    "Set WORKSPACE_REFERENCE_URL for original Time Format comparisons.",
  );
  const native = await context.newPage();
  await native.goto(
    `${process.env.WORKSPACE_REFERENCE_URL}/tests/chart-integrated-reference.html?workspace&plot&type=line&series=price,volume,change`,
  );
  await native.waitForFunction(() => document.body.dataset.ready === "true");
  await loadSourceApplicationFonts(native);
  const data = [
    { sector: 1735689600000, price: 10, volume: 100, change: 3 },
    { sector: 1735776000000, price: -5, volume: 200, change: -2 },
    { sector: 1735862400000, price: 20, volume: 300, change: 4 },
  ];
  await native.evaluate((data) => {
    const { api, ref } = window["integratedChartReference"];
    api.setGridOption("rowData", data);
    api.openChartToolPanel({ chartId: ref.chartId, panel: "format" });
  }, data);
  await setup(page, "line");
  await page.evaluate(async (data) => {
    window["chart"].setData(data);
    await window["chart"].ready;
  }, data);
  await native
    .locator(".ag-group-title-bar:visible")
    .filter({ hasText: "Horizontal Axis" })
    .click();
  await page.locator('[data-control-group="Horizontal Axis"]>summary').click();
  await native
    .getByRole("combobox", { name: "Axis Type", exact: true })
    .click();
  await native.getByRole("option", { name: "Time", exact: true }).click();
  await page
    .locator('[data-chart-control="Horizontal Axis/Axis Type"]')
    .getByRole("combobox")
    .click();
  await page.getByRole("option", { name: "Time", exact: true }).click();
  await native
    .getByRole("combobox", { name: "Time Format", exact: true })
    .click();
  await page
    .getByRole("combobox", { name: "Time Format", exact: true })
    .click();
  expect(await page.getByRole("option").allTextContents()).toEqual(
    await native.getByRole("option").allTextContents(),
  );
  await page.getByRole("option", { name: "DD/MM/YYYY", exact: true }).click();
  await native.getByRole("option", { name: "DD/MM/YYYY", exact: true }).click();
  expect(
    await page.evaluate(() => window["chart"].getModel().options.axes.x.format),
  ).toBe("%d/%m/%Y");
  await native.close();
});
test("axis rotation dial matches Source geometry, numeric normalization, drag and Auto Rotate restoration", async ({
  page,
  context,
}) => {
  test.skip(
    !process.env.WORKSPACE_REFERENCE_URL,
    "Set WORKSPACE_REFERENCE_URL for original angle control comparisons.",
  );
  const native = await context.newPage();
  await native.goto(
    `${process.env.WORKSPACE_REFERENCE_URL}/tests/chart-integrated-reference.html?workspace&plot&type=groupedColumn&series=price,volume,change`,
  );
  await native.waitForFunction(() => document.body.dataset.ready === "true");
  await loadSourceApplicationFonts(native);
  await native.evaluate(() => {
    const { api, ref } = window["integratedChartReference"];
    api.openChartToolPanel({ chartId: ref.chartId, panel: "format" });
  });
  await native
    .locator(".ag-group-title-bar:visible")
    .filter({ hasText: "Horizontal Axis" })
    .click();
  await native
    .getByRole("checkbox", { name: "Auto Rotate", exact: true })
    .uncheck();
  await setup(page, "groupedColumn");
  await page.locator('[data-control-group="Horizontal Axis"]>summary').click();
  await expect(
    page.getByRole("spinbutton", { name: "Rotation °", exact: true }),
  ).toBeHidden();
  await page
    .getByRole("checkbox", { name: "Auto Rotate", exact: true })
    .uncheck();
  await native.locator(".ag-chart-menu-panel").evaluate((root) => {
    for (const element of [root, ...root.querySelectorAll("*")])
      element.scrollTop = 0;
  });
  await page.locator(".workspace-chart-controls").evaluate((root) => {
    for (const element of [root, ...root.querySelectorAll("*")])
      element.scrollTop = 0;
  });
  const geometry = async (target: Page, original = false) =>
    target.evaluate((original) => {
      const root = document
          .querySelector(
            original ? ".ag-chart-menu-panel" : ".workspace-chart-controls",
          )!
          .getBoundingClientRect(),
        angle = document.querySelector(
          original
            ? ".ag-angle-select:not(.ag-hidden) [data-ref=eParentCircle]"
            : ".chart-control-angle-circle",
        )!,
        input = document.querySelector(
          original
            ? ".ag-angle-select:not(.ag-hidden) input"
            : ".chart-control-angle input",
        )!;
      return [angle, input].map((element) => {
        const r = element.getBoundingClientRect(),
          s = getComputedStyle(element);
        return {
          x: r.x - root.x,
          y: r.y - root.y,
          width: r.width,
          height: r.height,
          border: s.border,
          borderRadius: s.borderRadius,
          background: s.backgroundColor,
        };
      });
    }, original);
  expect(await geometry(page)).toEqual(await geometry(native, true));
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const ownInput = page.getByRole("spinbutton", {
      name: "Rotation °",
      exact: true,
    }),
    nativeInput = native.locator(".ag-angle-select:visible input");
  await ownInput.fill("315");
  await nativeInput.fill("315");
  await expect
    .poll(() =>
      page.evaluate(() => window["chart"].getModel().options.axes.x.rotation),
    )
    .toBe(-45);
  await native.waitForFunction(
    () =>
      window["integratedChartReference"].ref.chart.chart.axes.find(
        (axis) => axis.position === "bottom",
      ).label.rotation === -45,
  );
  for (const [target, selector] of [
    [
      page,
      '[data-control-group="Horizontal Axis"] .chart-control-angle-circle',
    ],
    [native, ".ag-angle-select:visible .ag-angle-select-parent-circle"],
  ] as const) {
    const circle = target.locator(selector);
    await circle.scrollIntoViewIfNeeded();
    const r = (await circle.boundingBox())!;
    await target.mouse.move(r.x + r.width / 2, r.y + r.height / 2);
    await target.mouse.down();
    await target.mouse.move(r.x + r.width / 2, r.y, { steps: 2 });
    await target.mouse.up();
  }
  await expect
    .poll(() =>
      page.evaluate(() => window["chart"].getModel().options.axes.x.rotation),
    )
    .toBe(-90);
  await native.waitForFunction(
    () =>
      window["integratedChartReference"].ref.chart.chart.axes.find(
        (axis) => axis.position === "bottom",
      ).label.rotation === -90,
  );
  await page
    .getByRole("checkbox", { name: "Auto Rotate", exact: true })
    .check();
  await native
    .getByRole("checkbox", { name: "Auto Rotate", exact: true })
    .check();
  await expect(ownInput).toBeHidden();
  await page
    .getByRole("checkbox", { name: "Auto Rotate", exact: true })
    .uncheck();
  await native
    .getByRole("checkbox", { name: "Auto Rotate", exact: true })
    .uncheck();
  await expect(ownInput).toHaveValue(await nativeInput.inputValue());
  expect(
    await page.evaluate(
      () => window["chart"].getModel().options.axes.x.rotation,
    ),
  ).toBe(-90);
  expect(errors).toEqual([]);
  await native.close();
});
test("expanded title controls match native geometry, typography, visibility and font choices", async ({
  page,
  context,
}) => {
  test.skip(
    !process.env.WORKSPACE_REFERENCE_URL,
    "Set WORKSPACE_REFERENCE_URL for original editor comparisons.",
  );
  const native = await context.newPage();
  await native.goto(
    `${process.env.WORKSPACE_REFERENCE_URL}/tests/chart-integrated-reference.html?workspace&plot&type=pie&series=price,volume,change`,
  );
  await native.waitForFunction(() => document.body.dataset.ready === "true");
  await loadSourceApplicationFonts(native);
  await native.evaluate(() => {
    const { api, ref } = window["integratedChartReference"];
    api.openChartToolPanel({ chartId: ref.chartId, panel: "format" });
  });
  await native
    .locator(".ag-group-title-bar")
    .filter({ hasText: "Titles" })
    .click();
  await native
    .getByRole("checkbox", { name: "Chart Title", exact: true })
    .check();
  await setup(page, "pie");
  await page.locator('[data-control-group="Titles"]>summary').click();
  await page
    .getByRole("checkbox", { name: "Chart Title", exact: true })
    .check();
  const expected = await native.evaluate(() => {
    const panel = document.querySelector(".ag-chart-menu-panel")!,
      pr = panel.getBoundingClientRect(),
      group = [...panel.querySelectorAll(".ag-group")].find(
        (group) =>
          group
            .querySelector(":scope>.ag-group-title-bar")
            ?.textContent?.trim() === "Chart Title",
      )!;
    return [...group.querySelectorAll<HTMLElement>(".ag-labeled")]
      .filter(
        (element) =>
          element.getBoundingClientRect().width &&
          !element.closest(".ag-group-toolbar"),
      )
      .flatMap((element) => {
        const label = element.querySelector<HTMLElement>(".ag-label")!;
        if (
          !label.textContent?.trim() ||
          label.textContent.trim() === "Chart Title"
        )
          return [];
        const r = element.getBoundingClientRect(),
          s = getComputedStyle(element);
        return [
          {
            label: label.textContent.trim(),
            bounds: {
              x: r.x - pr.x,
              y: r.y - pr.y,
              width: r.width,
              height: r.height,
            },
            fontFamily: s.fontFamily,
            fontSize: s.fontSize,
            color: getComputedStyle(label).color,
          },
        ];
      });
  });
  const actual = await page
    .locator('[data-control-group="Titles/Chart Title"]')
    .evaluate((group) => {
      const pr = group
        .closest(".workspace-chart-controls")!
        .getBoundingClientRect();
      return [
        ...group.querySelectorAll<HTMLElement>("[data-chart-control]"),
      ].map((element) => {
        const label = element.querySelector<HTMLElement>(
            ".chart-control-field>span",
          )!,
          r = element.getBoundingClientRect(),
          s = getComputedStyle(element);
        return {
          label: label.textContent!.trim(),
          bounds: {
            x: r.x - pr.x,
            y: r.y - pr.y,
            width: r.width,
            height: r.height,
          },
          fontFamily: s.fontFamily,
          fontSize: s.fontSize,
          color: getComputedStyle(label).color,
        };
      });
    });
  expect(actual).toEqual(expected);
  await native.getByRole("combobox", { name: "Font", exact: true }).click();
  await page
    .locator('[data-chart-control="Titles/Chart Title/Font"]')
    .getByRole("combobox")
    .click();
  expect(await page.getByRole("option").allTextContents()).toEqual(
    await native.getByRole("option").allTextContents(),
  );
  await page.keyboard.press("Escape");
  await page
    .getByRole("checkbox", { name: "Chart Title", exact: true })
    .uncheck();
  await expect(
    page
      .locator('[data-chart-control="Titles/Chart Title/Title"]')
      .getByRole("textbox"),
  ).toBeHidden();
  await native.close();
});
test("color picker matches source geometry and changes color through pointers, keyboard, text and recent colors", async ({
  page,
  context,
}, info) => {
  test.skip(
    !process.env.WORKSPACE_REFERENCE_URL,
    "Set WORKSPACE_REFERENCE_URL for original color controls.",
  );
  const native = await context.newPage();
  await native.goto(
    `${process.env.WORKSPACE_REFERENCE_URL}/tests/chart-integrated-reference.html?workspace&plot&type=pie&series=price,volume,change`,
  );
  await native.waitForFunction(() => document.body.dataset.ready === "true");
  await loadSourceApplicationFonts(native);
  await native.evaluate(() => {
    const { api, ref } = window["integratedChartReference"];
    api.openChartToolPanel({ chartId: ref.chartId, panel: "format" });
  });
  await native
    .locator(".ag-group-title-bar")
    .filter({ hasText: "Chart Style" })
    .click();
  await native
    .locator(".ag-color-picker .ag-picker-field-wrapper")
    .first()
    .click();
  await setup(page, "pie");
  await page.evaluate(() => {
    document.getElementById("root")!.style.width = "600px";
  });
  await page.locator('[data-control-group="Chart Style"]>summary').click();
  await page
    .locator('[data-chart-control="Chart Style/Background/Color"]')
    .getByRole("button", { name: "Color", exact: true })
    .click();
  const bounds = async (target: Page, original = false) =>
    target.evaluate((original) => {
      const root = document.querySelector(
          original ? ".ag-color-dialog" : ".chart-control-color-popup",
        )!,
        r = root.getBoundingClientRect();
      const selectors = original
        ? [
            ".ag-spectrum-color",
            ".ag-spectrum-hue",
            ".ag-spectrum-alpha",
            ".ag-color-input",
          ]
        : [
            ".chart-color-spectrum",
            ".chart-color-hue",
            ".chart-color-alpha",
            ".chart-color-input",
          ];
      return {
        width: r.width,
        height: r.height,
        children: selectors.map((selector) => {
          const el = root.querySelector(selector)!,
            b = el.getBoundingClientRect();
          return {
            x: b.x - r.x,
            y: b.y - r.y,
            width: b.width,
            height: b.height,
          };
        }),
      };
    }, original);
  expect(await bounds(page)).toEqual(await bounds(native, true));
  // Align both CSS gradients to the same viewport pixels for browser dithering.
  await page
    .locator(".chart-control-color-popup")
    .evaluate((element: HTMLElement) => {
      element.style.position = "fixed";
      element.style.left = "100px";
      element.style.top = "100px";
    });
  await native.locator(".ag-color-dialog").evaluate((element: HTMLElement) => {
    element.style.position = "fixed";
    element.style.left = "100px";
    element.style.top = "100px";
  });
  const paintStyles = async (target: Page, original = false) =>
    target.evaluate((original) => {
      const root = document.querySelector(
          original ? ".ag-color-dialog" : ".chart-control-color-popup",
        )!,
        selectors = original
          ? [
              ".ag-spectrum-color",
              ".ag-spectrum-sat",
              ".ag-spectrum-val",
              ".ag-spectrum-dragger",
              ".ag-color-input input",
            ]
          : [
              ".chart-color-spectrum",
              ".chart-color-saturation",
              ".chart-color-brightness",
              ".chart-color-spectrum .chart-color-pointer",
              ".chart-color-input input",
            ];
      return [
        root,
        ...selectors.map((selector) => root.querySelector(selector)!),
      ].map((element) => {
        const style = getComputedStyle(element);
        return Object.fromEntries(
          [
            "backgroundColor",
            "backgroundImage",
            "backgroundOrigin",
            "backgroundClip",
            "border",
            "borderRadius",
            "boxShadow",
            "color",
            "colorScheme",
            "fontFamily",
            "fontSize",
            "fontWeight",
            "fontStyle",
            "opacity",
            "filter",
            "transform",
            "isolation",
            "width",
            "height",
          ].map((key) => [
            key,
            (style as unknown as Record<string, string>)[key],
          ]),
        );
      });
    }, original);
  expect(await paintStyles(page)).toEqual(await paintStyles(native, true));
  const actualColor = await page
      .locator(".chart-control-color-popup")
      .screenshot({ path: info.outputPath("integrated-color.png") }),
    sourceColor = await native
      .locator(".ag-color-dialog")
      .screenshot({ path: info.outputPath("original-color.png") });
  const ownPixels = PNG.sync.read(actualColor),
    sourcePixels = PNG.sync.read(sourceColor);
  expect([ownPixels.width, ownPixels.height]).toEqual([
    sourcePixels.width,
    sourcePixels.height,
  ]);
  const maxChannelDifference = ownPixels.data.reduce(
    (max: number, value: number, index: number) =>
      Math.max(max, Math.abs(value - sourcePixels.data[index])),
    0,
  );
  expect(maxChannelDifference).toBeLessThanOrEqual(1);
  await expect(page.getByRole("textbox", { name: "Color value" })).toHaveValue(
    "#151518",
  );
  await page.getByRole("slider", { name: "Hue", exact: true }).focus();
  await page.keyboard.press("ArrowRight");
  await native.locator(".ag-spectrum-hue .ag-spectrum-slider").focus();
  await native.keyboard.press("ArrowRight");
  await expect
    .poll(() => page.getByRole("textbox", { name: "Color value" }).inputValue())
    .toBe(await native.locator(".ag-color-input input").inputValue());
  await page.getByRole("textbox", { name: "Color value" }).fill("#00FF0080");
  await native.locator(".ag-color-input input").fill("#00FF0080");
  expect(await bounds(page)).toEqual(await bounds(native, true));
  await expect
    .poll(() =>
      page.evaluate(() => window["chart"].getModel().options.background),
    )
    .toBe("rgba(0, 255, 0, 0.5019607843137255)");
  await page.getByRole("textbox", { name: "Color value" }).fill("invalid");
  expect(
    await page
      .getByRole("textbox", { name: "Color value" })
      .evaluate((el: HTMLInputElement) => el.validity.valid),
  ).toBe(false);
  expect(
    await page.evaluate(() => window["chart"].getModel().options.background),
  ).toBe("rgba(0, 255, 0, 0.5019607843137255)");
  await page.keyboard.press("Escape");
  await native.keyboard.press("Escape");
  await page
    .locator('[data-chart-control="Chart Style/Background/Color"]')
    .getByRole("button", { name: "Color", exact: true })
    .click();
  await native
    .locator(".ag-color-picker .ag-picker-field-wrapper")
    .first()
    .click();
  expect(await bounds(page)).toEqual(await bounds(native, true));
  await expect(
    page.getByRole("button", { name: "Recent color #00FF0080" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Recent color #00FF0080" }).click();
  await expect(page.getByRole("dialog", { name: "Color Picker" })).toHaveCount(
    0,
  );
  await native.close();
});
for (const scenario of [
  {
    type: "line",
    path: "Series/Markers/Shape",
    groups: ["Series", "Series/Markers"],
    choices: [
      "Square",
      "Circle",
      "Cross",
      "Diamond",
      "Plus",
      "Triangle",
      "Heart",
    ],
  },
  {
    type: "radarLine",
    path: "Polar Axis/Shape",
    groups: ["Polar Axis"],
    choices: ["Circle", "Polygon"],
  },
  {
    type: "waterfall",
    path: "Series/Series Items/Item Type",
    groups: ["Series"],
    choices: ["Positive", "Negative"],
  },
  {
    type: "groupedColumn",
    path: "Horizontal Axis/Position",
    groups: ["Horizontal Axis"],
    choices: ["Top", "Bottom"],
  },
  {
    type: "groupedColumn",
    path: "Series/Tooltips/Tooltip Mode",
    groups: ["Series"],
    choices: ["Single", "Multiple", "Compact"],
  },
  {
    type: "columnLineCombo",
    path: "Series/Series Type",
    groups: ["Series"],
    choices: ["Column", "Line"],
  },
])
  test(`${scenario.type} ${scenario.path} choices preserve original Source order`, async ({
    page,
  }) => {
    await setup(page, scenario.type);
    for (const group of scenario.groups) {
      const heading = page.locator(`[data-control-group="${group}"]>summary`);
      if (await heading.count()) await heading.click();
    }
    if (scenario.path.includes("Markers"))
      await page
        .getByRole("checkbox", { name: "Markers", exact: true })
        .check();
    await page
      .locator(`[data-chart-control="${scenario.path}"]`)
      .getByRole("combobox")
      .click();
    expect(await page.getByRole("option").allTextContents()).toEqual(
      scenario.choices,
    );
  });
