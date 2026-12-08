import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
test("Switch Category / Series legend uses row labels and toggles projected series", async ({
  page,
  context,
}) => {
  test.skip(
    !process.env.WORKSPACE_REFERENCE_URL,
    "Set WORKSPACE_REFERENCE_URL to compare transposed legends.",
  );
  const native = await context.newPage();
  await native.goto(
    `${process.env.WORKSPACE_REFERENCE_URL}/tests/chart-integrated-reference.html?workspace&plot&type=groupedColumn&series=price,volume,change`,
  );
  await native.waitForFunction(() => document.body.dataset.ready === "true");
  await native.evaluate(() => {
    const { api, ref } = window["integratedChartReference"];
    api.openChartToolPanel({ chartId: ref.chartId, panel: "data" });
  });
  await native
    .getByRole("checkbox", { name: "Switch Category / Series", exact: true })
    .check();
  await native.evaluate(async () => {
    const { api, ref } = window["integratedChartReference"];
    api.closeChartToolPanel({ chartId: ref.chartId });
    await ref.chart.waitForUpdate();
  });
  await page.goto("/tests/charts/renderer.html");
  await page.waitForFunction(() => window["chart"]);
  await page.evaluate(async () => {
    document.getElementById("root")!.style.cssText = "width:600px;height:400px";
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
      chartType: "groupedColumn",
      category: "sector",
      series: ["price", "volume", "change"],
      switchCategorySeries: true,
    });
    await window["chart"].ready;
  });
  const expected = [
    "Alpha, Legend item 1 of 3",
    "Beta, Legend item 2 of 3",
    "Gamma, Legend item 3 of 3",
  ];
  expect(
    await native.evaluate(() =>
      window["integratedChartReference"].ref.chart.chart.legend.itemSelection
        .nodes()
        .map((node) => node.label.text),
    ),
  ).toEqual(["Alpha", "Beta", "Gamma"]);
  for (const name of expected)
    await expect(native.getByRole("switch", { name, exact: true })).toHaveCount(
      1,
    );
  await expect(page.getByRole("switch")).toHaveCount(3);
  expect(
    await page
      .getByRole("switch")
      .evaluateAll((elements) =>
        elements.map((element) => element.getAttribute("aria-label")),
      ),
  ).toEqual(expected);
  await native
    .getByRole("switch", { name: "Alpha, Legend item 1 of 3", exact: true })
    .click();
  await page
    .getByRole("switch", { name: "Alpha, Legend item 1 of 3", exact: true })
    .click();
  await expect(
    page.getByRole("switch", {
      name: "Alpha, Legend item 1 of 3",
      exact: true,
    }),
  ).toHaveAttribute("aria-checked", "false");
  await expect
    .poll(() =>
      native.evaluate(
        () =>
          window["integratedChartReference"].ref.chart.chart.series[0].visible,
      ),
    )
    .toBe(false);
  await expect
    .poll(() =>
      page
        .locator(".js-plotly-plot")
        .evaluate((element: any) => element.data[0].visible),
    )
    .toBe("legendonly");
  expect(
    await page.evaluate(
      () => window["chart"].getModel().options.series.__series_0.visible,
    ),
  ).toBe(false);
  await native.close();
});
const source = JSON.parse(
  readFileSync(
    process.env.WORKSPACE_CHART_LEGEND_SOURCE_LAYOUTS ??
      new URL("./fixtures/source-legend-layouts.json", import.meta.url),
    "utf8",
  ),
);
for (const type of Object.keys(source).filter(
  (type) => source[type].data.length > 0,
))
  test(`${type} legend positions, labels and symbols match original Workspace`, async ({
    page,
  }) => {
    await page.goto("/tests/charts/legend.html");
    await page.waitForFunction(() => window["legendFixture"]);
    await page.evaluate(
      (type) =>
        window["legendFixture"].render({
          chartType: type,
          category: "sector",
          series: ["price", "volume", "change"],
        }),
      type,
    );
    await expect(page.getByRole("switch").first()).toHaveAttribute(
      "aria-label",
      `${source[type].data[0].label.text}, Legend item 1 of ${source[type].data.length}`,
    );
    const actual = await page.evaluate(
      () =>
        (document.querySelector(".workspace-chart-native-legend") as any)
          .__scene,
    );
    const native = source[type],
      visibleItems = native.items.flatMap((item, index) =>
        item.visible ? [{ ...item, data: native.data[index] }] : [],
      ),
      texts = actual.nodes.filter((node) => node.kind === "text");
    const labelTexts = texts.filter((node) => !/^\d+ \/ \d+$/.test(node.text));
    expect(labelTexts).toHaveLength(visibleItems.length);
    for (const [index, text] of labelTexts.entries()) {
      const item = visibleItems[index];
      expect(text.text).toBe(item.label.text);
      expect(text.x).toBe(native.group.x + item.x + item.label.x);
      expect(text.y).toBe(native.group.y + item.y + item.label.y);
      expect(text.font.fontFamily.split(",")[0]).toBe("Verdana");
      expect(text.font.fontSize).toBe(11);
      expect(["#fff", "#ffffff"]).toContain(text.font.color);
    }
    const markers = actual.nodes.filter(
        (node) => node.kind === "path" && node.paint.fill,
      ),
      lines = actual.nodes.filter(
        (node) =>
          node.kind === "path" &&
          !node.paint.fill &&
          node.paint.stroke &&
          node.paint.strokeWidth > 0,
      );
    const symbols = markers.filter((node) => node.d.includes("h"));
    expect(symbols).toHaveLength(
      visibleItems.filter((item) => item.markerVisible).length,
    );
    const nativeLines = visibleItems.filter(
      (item) =>
        item.lineVisible &&
        item.data.symbol.line?.stroke &&
        item.data.symbol.line?.strokeWidth > 0,
    );
    expect(lines).toHaveLength(nativeLines.length);
    for (const [index, line] of lines.entries()) {
      expect(line.paint.stroke).toBe(
        nativeLines[index].data.symbol.line.stroke,
      );
      expect(line.paint.strokeWidth).toBe(
        Math.min(2, nativeLines[index].data.symbol.line.strokeWidth),
      );
    }
    for (const [index, marker] of symbols.entries()) {
      const datum = visibleItems.filter((item) => item.markerVisible)[index]
        .data;
      expect(marker.paint.fill).toBe(datum.symbol.marker.fill);
      expect(marker.paint.stroke).toBe(datum.symbol.marker.stroke);
      expect(marker.paint.fillOpacity).toBe(
        datum.symbol.marker.fillOpacity ?? 1,
      );
      expect(marker.paint.strokeWidth).toBe(
        Math.min(2, datum.symbol.marker.strokeWidth ?? 1),
      );
    }
  });
function sourcePageEntries(type: string, page: number) {
  const legend = source[type],
    range = legend.pagination.pages[page];
  return legend.data.slice(range.start, range.end + 1).map((item, index) => ({
    label: item.label.text,
    accessible: `${item.label.text}, Legend item ${range.start + index + 1} of ${legend.data.length}`,
  }));
}
test("integrated legend paginates, retains keyboard focus and appears in SVG export", async ({
  page,
}) => {
  await page.goto("/tests/charts/renderer.html");
  await page.waitForFunction(() => window["chart"]);
  await page.evaluate(async () => {
    document.getElementById("root")!.style.cssText = "width:600px;height:400px";
    const rows = [
      { sector: "Alpha", price: 10, volume: 100, change: 3 },
      { sector: "Beta", price: -5, volume: 200, change: -2 },
      { sector: "Gamma", price: 20, volume: 300, change: 4 },
    ];
    window["chart"].setData(rows, [
      { field: "sector", headerName: "Sector", chartDataType: "category" },
      ...["price", "volume", "change"].map((field) => ({
        field,
        headerName: field[0].toUpperCase() + field.slice(1),
        chartDataType: "series",
      })),
    ]);
    window["chart"].update({
      chartType: "donut",
      category: "sector",
      series: ["price", "volume", "change"],
    });
    await window["chart"].ready;
  });
  await expect(
    page.getByRole("switch", {
      name: "Price - Alpha, Legend item 1 of 9",
      exact: true,
    }),
  ).toBeVisible();
  await expect(page.getByRole("switch")).toHaveCount(
    sourcePageEntries("donut", 0).length,
  );
  const next = page.getByRole("button", {
    name: "Next legend page",
    exact: true,
  });
  await next.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("switch")).toHaveCount(
    sourcePageEntries("donut", 1).length,
  );
  await expect(
    page.getByRole("switch", {
      name: sourcePageEntries("donut", 1)[0].accessible,
      exact: true,
    }),
  ).toBeVisible();
  await expect(next).toBeFocused();
  await expect(next).toBeDisabled();
  const previous = page.getByRole("button", {
    name: "Previous legend page",
    exact: true,
  });
  await previous.focus();
  await page.keyboard.press("Space");
  await expect(page.getByRole("switch")).toHaveCount(
    sourcePageEntries("donut", 0).length,
  );
  const pending = page.waitForEvent("download");
  await page.evaluate(() => window["chart"].export("svg", "legend-source"));
  const download = await pending,
    stream = await download.createReadStream(),
    chunks = [];
  for await (const chunk of stream!) chunks.push(chunk);
  const exported = Buffer.concat(chunks).toString();
  expect(exported).toContain("Price - Alpha");
  for (const entry of sourcePageEntries("donut", 0))
    expect(exported).toContain(entry.label);
  expect(exported).toContain(`1 / ${source.donut.pagination.pages.length}`);
  expect(download.suggestedFilename()).toBe("legend-source.svg");
});
test("actual next-page pixels match the original Workspace paginator", async ({
  page,
  context,
}, info) => {
  test.skip(
    !process.env.WORKSPACE_REFERENCE_URL,
    "Set WORKSPACE_REFERENCE_URL for original Workspace pagination pixels.",
  );
  const original = await context.newPage();
  await original.goto(
    `${process.env.WORKSPACE_REFERENCE_URL}/tests/chart-integrated-reference.html?workspace&plot&type=donut&series=price,volume,change`,
  );
  await original.waitForFunction(() => document.body.dataset.ready === "true");
  await original.evaluate(async () => {
    const chart = window["integratedChartReference"].ref.chart,
      legend = chart.chart.modulesManager.getModule("legend");
    legend.pagination.currentPage = 1;
    legend.updatePageNumber(1);
    await chart.waitForUpdate();
  });
  await original
    .locator(".ag-chart-menu")
    .evaluateAll((elements) =>
      elements.forEach(
        (element) => ((element as HTMLElement).style.visibility = "hidden"),
      ),
    );
  await page.goto("/tests/charts/legend.html");
  await page.waitForFunction(() => window["legendFixture"]);
  await page.evaluate(() =>
    window["legendFixture"].render({
      chartType: "donut",
      category: "sector",
      series: ["price", "volume", "change"],
    }),
  );
  await page
    .getByRole("button", { name: "Next legend page", exact: true })
    .click();
  const expectedLabels = await original.evaluate(() =>
    window["integratedChartReference"].ref.chart.chart.modulesManager
      .getModule("legend")
      .itemSelection.nodes()
      .filter((item) => item.visible)
      .map((item) => item.label.text),
  );
  await expect(page.getByRole("switch")).toHaveCount(expectedLabels.length);
  const actualLabels = await page
    .locator(".workspace-chart-native-legend")
    .evaluate((element: any) =>
      element.__scene.nodes
        .filter(
          (node) => node.kind === "text" && !/^\d+ \/ \d+$/.test(node.text),
        )
        .map((node) => node.text),
    );
  expect(actualLabels).toEqual(expectedLabels);
  const clip = {
      x: 0,
      y: 0,
      width: 600,
      height: Math.ceil(source.donut.bbox.height + 20),
    },
    own = await page.screenshot({
      clip,
      path: info.outputPath("integrated-page-two.png"),
    }),
    native = await original.screenshot({
      clip,
      path: info.outputPath("original-page-two.png"),
    });
  expect(own.equals(native)).toBe(true);
  await original.close();
});
test("legend uses source switches and fixed Waterfall actions", async ({
  page,
}) => {
  await page.goto("/tests/charts/legend.html");
  await page
    .getByRole("switch", { name: "Price, Legend item 1 of 3", exact: true })
    .click();
  await expect(
    page.getByRole("switch", {
      name: "Price, Legend item 1 of 3",
      exact: true,
    }),
  ).toHaveAttribute("aria-checked", "false");
  await page
    .getByRole("switch", { name: "Volume, Legend item 2 of 3", exact: true })
    .dblclick();
  await expect(
    page.getByRole("switch", {
      name: "Volume, Legend item 2 of 3",
      exact: true,
    }),
  ).toHaveAttribute("aria-checked", "true");
  await expect(
    page.getByRole("switch", {
      name: "Change, Legend item 3 of 3",
      exact: true,
    }),
  ).toHaveAttribute("aria-checked", "false");
  await page.evaluate(() =>
    window["legendFixture"].render({
      chartType: "waterfall",
      category: "sector",
      series: ["price"],
    }),
  );
  await expect(
    page.getByRole("switch", {
      name: "Positive, Legend item 1 of 2",
      exact: true,
    }),
  ).toHaveAttribute("aria-disabled", "true");
  await expect(
    page.getByRole("switch", {
      name: "Negative, Legend item 2 of 2",
      exact: true,
    }),
  ).toHaveAttribute("aria-disabled", "true");
});
for (const type of [
  "groupedColumn",
  "line",
  "area",
  "boxPlot",
  "waterfall",
  "donut",
])
  test(`${type} visible Canvas legend pixels match original source`, async ({
    page,
    context,
  }, info) => {
    test.skip(
      !process.env.WORKSPACE_REFERENCE_URL,
      "Set WORKSPACE_REFERENCE_URL to compare actual original Workspace Canvas pixels.",
    );
    const original = await context.newPage();
    await original.goto(
      `${process.env.WORKSPACE_REFERENCE_URL}/tests/chart-integrated-reference.html?workspace&plot&type=${type}&series=price,volume,change`,
    );
    await original.waitForFunction(
      () => document.body.dataset.ready === "true",
    );
    await page.goto("/tests/charts/legend.html");
    await page.waitForFunction(() => window["legendFixture"]);
    await page.evaluate(
      (type) =>
        window["legendFixture"].render({
          chartType: type,
          category: "sector",
          series: ["price", "volume", "change"],
        }),
      type,
    );
    await expect(page.getByRole("switch").first()).toHaveAttribute(
      "aria-label",
      `${source[type].data[0].label.text}, Legend item 1 of ${source[type].data.length}`,
    );
    const height = Math.ceil(source[type].bbox.height + 20),
      clip = { x: 0, y: 0, width: 600, height };
    await original
      .locator(".ag-chart-menu")
      .evaluateAll((elements) =>
        elements.forEach(
          (element) => ((element as HTMLElement).style.visibility = "hidden"),
        ),
      );
    const actual = await page.screenshot({
        clip,
        path: info.outputPath("integrated-legend.png"),
      }),
      expected = await original.screenshot({
        clip,
        path: info.outputPath("original-legend.png"),
      });
    expect(actual.equals(expected)).toBe(true);
    await original.close();
  });
