import { expect, test, type Page } from "@playwright/test";
import { loadSourceApplicationFonts } from "./source-fonts";

async function open(page: Page, type: string, original = false) {
  await page.goto(
    original
      ? `${process.env.WORKSPACE_REFERENCE_URL}/tests/chart-integrated-reference.html?workspace&plot&type=${type}&series=price,volume,change`
      : "/tests/charts/renderer.html",
  );
  if (original) {
    await page.waitForFunction(() => document.body.dataset.ready === "true");
    await loadSourceApplicationFonts(page);
    await page.evaluate(() => {
      const { api, ref } = window["integratedChartReference"];
      api.openChartToolPanel({ chartId: ref.chartId, panel: "data" });
    });
    await page.locator(".ag-group-title-bar").first().waitFor();
    return;
  }
  await page.waitForFunction(() => window["chart"]);
  await page.evaluate(async (type) => {
    document.getElementById("root")!.style.cssText = "width:860px;height:400px";
    window["chart"].setData(
      [
        { sector: "Alpha", price: 10, volume: 100, change: 3 },
        { sector: "Beta", price: -5, volume: 200, change: -2 },
        { sector: "Gamma", price: 20, volume: 300, change: 4 },
      ],
      [
        { field: "sector", headerName: "Sector", chartDataType: "category" },
        ...["price", "volume", "change"].map((field) => ({
          field,
          headerName: field[0].toUpperCase() + field.slice(1),
          chartDataType: "series",
        })),
      ],
    );
    window["chart"].update({
      chartType: type,
      category: "sector",
      series: ["price", "volume", "change"],
    });
    await window["chart"].ready;
    window["chart"].openSettings(true);
  }, type);
  await page.getByRole("tab", { name: "Set Up", exact: true }).click();
}
async function geometry(page: Page, original = false) {
  return page.evaluate((original) => {
    const root = document.querySelector(
        original ? ".ag-chart-menu-panel" : ".workspace-chart-controls",
      )!,
      r = root.getBoundingClientRect();
    const rows = (selector: string) =>
      [...root.querySelectorAll<HTMLElement>(selector)]
        .filter(
          (element) =>
            element.getBoundingClientRect().width &&
            !element.closest(".ag-group-toolbar"),
        )
        .map((element) => {
          const bounds = element.getBoundingClientRect(),
            style = getComputedStyle(element);
          return {
            label: element.textContent!.replace(/\s+/g, ""),
            x: bounds.x - r.x,
            y: bounds.y - r.y,
            width: bounds.width,
            height: bounds.height,
            fontFamily: style.fontFamily,
            fontSize: style.fontSize,
          };
        });
    return {
      groups: rows(
        original
          ? ".ag-group-title-bar"
          : ".workspace-chart-setup summary,.workspace-chart-setup .chart-control-group-heading",
      ),
      fields: rows(
        original
          ? ".ag-labeled"
          : ".workspace-chart-setup .chart-control-field,.workspace-chart-setup .chart-control-toggle.label-left,.workspace-chart-setup .chart-control-check",
      ),
      pills: rows(
        original
          ? ".ag-column-drop-cell"
          : ".workspace-chart-pills>[role=option]",
      ),
    };
  }, original);
}
for (const type of ["radialColumn", "pie", "columnLineCombo", "pyramid"])
  test(`${type} Set Up matches source expanded geometry and fields`, async ({
    page,
    context,
  }) => {
    test.skip(
      !process.env.WORKSPACE_REFERENCE_URL,
      "Set WORKSPACE_REFERENCE_URL for original editor comparisons.",
    );
    const source = await context.newPage();
    await open(source, type, true);
    await open(page, type);
    expect(await geometry(page)).toEqual(await geometry(source, true));
    await source.close();
  });
test("combo series edits preserve other series and single-series charts use a direct picker", async ({
  page,
}) => {
  await open(page, "columnLineCombo");
  const volume = page.locator('[data-control-group="Volume"]');
  await volume.getByRole("combobox", { name: "Volume chart type" }).click();
  await page.getByRole("option", { name: "Line", exact: true }).click();
  await expect
    .poll(() =>
      page.evaluate(() => window["chart"].getModel().seriesChartTypes),
    )
    .toEqual([
      { colId: "price", chartType: "groupedColumn", secondaryAxis: false },
      { colId: "volume", chartType: "line", secondaryAxis: false },
      { colId: "change", chartType: "line", secondaryAxis: false },
    ]);
  await expect
    .poll(() => page.evaluate(() => window["chart"].getModel().chartType))
    .toBe("customCombo");
  await volume.getByRole("checkbox", { name: "Secondary Axis" }).check();
  await expect
    .poll(() =>
      page.evaluate(
        () => window["chart"].getModel().seriesChartTypes[1].secondaryAxis,
      ),
    )
    .toBe(true);
  await page.evaluate(async () => {
    window["chart"].update({ chartType: "pie" });
    await window["chart"].ready;
  });
  await expect(
    page.getByRole("listbox", { name: "Selected series" }),
  ).toHaveCount(0);
  await page.getByRole("combobox", { name: "Series", exact: true }).click();
  await page.getByRole("option", { name: "Volume", exact: true }).click();
  await expect
    .poll(() => page.evaluate(() => window["chart"].getModel().series))
    .toEqual(["volume"]);
});
test("gallery adds Custom Combination after editing a combo and restores that configuration", async ({
  page,
}) => {
  await page.goto("/tests/charts/renderer.html");
  await page.waitForFunction(() => window["chart"]);
  await page.evaluate(async () => {
    window["chart"].update({ chartType: "columnLineCombo" });
    await window["chart"].ready;
    window["chart"].openSettings(true);
  });
  await expect(page.locator(".workspace-chart-gallery button")).toHaveCount(34);
  await expect(
    page.getByRole("button", { name: "Custom Combination", exact: true }),
  ).toHaveCount(0);
  await page.getByRole("tab", { name: "Set Up", exact: true }).click();
  await page
    .getByRole("combobox", { name: "volume chart type", exact: true })
    .click();
  await page.getByRole("option", { name: "Line", exact: true }).click();
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          window["chart"]
            .getModel()
            .savedCustomSeriesChartTypes?.find(
              (item) => item.colId === "volume",
            )?.chartType,
      ),
    )
    .toBe("line");
  await page.getByRole("tab", { name: "Chart", exact: true }).click();
  await expect(page.locator(".workspace-chart-gallery button")).toHaveCount(35);
  await page
    .getByRole("button", { name: "Grouped Column", exact: true })
    .click();
  await expect
    .poll(() => page.evaluate(() => window["chart"].getModel().chartType))
    .toBe("groupedColumn");
  await page
    .getByRole("button", { name: "Custom Combination", exact: true })
    .click();
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          window["chart"]
            .getModel()
            .seriesChartTypes?.find((item) => item.colId === "volume")
            ?.chartType,
      ),
    )
    .toBe("line");
  await expect(
    page.getByRole("button", { name: "Custom Combination", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
});
