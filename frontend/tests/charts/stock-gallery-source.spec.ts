import { expect, test } from "@playwright/test";
for (const theme of [
  "workspace",
  "default",
  "material",
  "sheets",
  "polychroma",
  "vivid",
])
  for (const type of ["boxPlot", "treemap", "heatmap", "waterfall"])
    test(`${theme} ${type} gallery uses native theme-specific paints`, async ({
      page,
      context,
    }) => {
      test.skip(
        !process.env.WORKSPACE_REFERENCE_URL,
        "Set WORKSPACE_REFERENCE_URL to compare native stock thumbnails.",
      );
      const profile = theme === "workspace" ? "workspace" : "stock";
      const presets = ["default", "material", "sheets", "polychroma", "vivid"];
      const source = await context.newPage();
      await source.goto(
        `${process.env.WORKSPACE_REFERENCE_URL}/tests/chart-integrated-reference.html?${profile}&miniScenes`,
      );
      await source.waitForFunction(
        () => document.body.dataset.ready === "true",
      );
      if (profile === "stock")
        await source.evaluate(
          (presets) =>
            window["integratedChartReference"].api.setGridOption(
              "chartThemes",
              presets.map((name) => `ag-${name}`),
            ),
          presets,
        );
      await page.goto("/tests/charts/renderer.html");
      await page.waitForFunction(() => window["chart"]);
      await page.evaluate(
        async ({ profile, theme }) => {
          const path = "/src/lib/charts/createChart.tsx",
            { createChart } = await import(path),
            themePath = "/src/lib/charts/stock-themes.ts",
            { stockThemes } = await import(themePath);
          window["chart"].destroyChart();
          window["chart"] = createChart(document.getElementById("root")!, {
            data: window["chartRows"],
            columns: window["chartColumns"],
            model: {
              profile,
              chartType: "groupedColumn",
              category: "sector",
              series: ["price", "volume", "change"],
            },
            theme: profile === "stock" ? stockThemes[theme] : "dark",
            settingsOpen: true,
          });
          await window["chart"].ready;
        },
        { profile, theme },
      );
      const labels = {
        boxPlot: "Box Plot",
        treemap: "Treemap",
        heatmap: "Heatmap",
        waterfall: "Waterfall",
      };
      const own = page
          .getByRole("button", { name: labels[type], exact: true })
          .locator("canvas"),
        native = source.locator(
          `.ag-chart-mini-thumbnail[aria-label^="${labels[type]}"] canvas`,
        );
      await expect(own).toHaveAttribute("data-ready", "true");
      const pixels = async (control) =>
        control.evaluate((canvas: HTMLCanvasElement) => [
          ...canvas.getContext("2d")!.getImageData(0, 0, 58, 58).data,
        ]);
      if (profile === "stock") await expect(native).toHaveCount(5);
      const actual = await pixels(own),
        expected = await pixels(
          native.nth(profile === "stock" ? presets.indexOf(theme) : 0),
        );
      const differences = actual.flatMap((value, index) =>
        value === expected[index]
          ? []
          : [
              {
                x: Math.floor(index / 4) % 58,
                y: Math.floor(index / 4 / 58),
                channel: index % 4,
                actual: value,
                expected: expected[index],
              },
            ],
      );
      expect({
        count: differences.length,
        first: differences.slice(0, 20),
      }).toEqual({
        count: 0,
        first: [],
      });
      await source.close();
    });
test("Custom Combination gallery thumbnail matches original Source Canvas", async ({
  page,
  context,
}) => {
  test.skip(
    !process.env.WORKSPACE_REFERENCE_URL,
    "Set WORKSPACE_REFERENCE_URL to compare native custom-combination artwork.",
  );
  const native = await context.newPage();
  await native.goto(
    `${process.env.WORKSPACE_REFERENCE_URL}/tests/chart-integrated-reference.html?workspace&miniScenes&type=customCombo`,
  );
  await native.waitForFunction(() => document.body.dataset.ready === "true");
  await page.goto("/tests/charts/renderer.html");
  await page.waitForFunction(() => window["chart"]);
  await page.evaluate(async () => {
    window["chart"].update({
      chartType: "customCombo",
      seriesChartTypes: [
        { colId: "price", chartType: "line" },
        { colId: "volume", chartType: "line" },
        { colId: "change", chartType: "line" },
      ],
    });
    await window["chart"].ready;
    window["chart"].openSettings(true);
  });
  const own = page
      .getByRole("button", { name: "Custom Combination", exact: true })
      .locator("canvas"),
    source = native
      .locator(
        '.ag-chart-mini-thumbnail[aria-label^="Custom Combination"] canvas',
      )
      .first();
  await expect(own).toHaveAttribute("data-ready", "true");
  const pixels = (control) =>
    control.evaluate((canvas: HTMLCanvasElement) => [
      ...canvas.getContext("2d")!.getImageData(0, 0, 58, 58).data,
    ]);
  expect(await pixels(own)).toEqual(await pixels(source));
  await native.close();
});
