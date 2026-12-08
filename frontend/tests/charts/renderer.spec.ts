import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { chartTypes } from "../../src/lib/charts/types";
for (const [type] of chartTypes)
  test(`${type} renders real data through Perspective`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto("/tests/charts/renderer.html");
    await page.waitForFunction(() => window["chart"]);
    await page.evaluate(async (type) => {
      const chart = window["chart"];
      chart.update({ chartType: type });
      await chart.ready;
    }, type);
    await expect(page.locator(".workspace-chart")).toHaveAttribute(
      "data-ready",
      "true",
    );
    await expect(page.locator(".workspace-chart-error")).toHaveCount(0);
    if (await page.locator(".workspace-chart-scene").count()) {
      const scene = await page
        .locator(".workspace-chart-scene")
        .evaluate((element: any) => ({
          marks: element.__scene.marks.length,
          paths: element.__scene.nodes.filter(
            (node) => node.kind === "path" && node.mark !== undefined,
          ).length,
          pixels: [
            ...(element.querySelector("canvas") as HTMLCanvasElement)
              .getContext("2d")!
              .getImageData(0, 0, 600, 400).data,
          ].filter((value, index) => index % 4 === 0 && value !== 21).length,
        }));
      expect(scene.marks).toBeGreaterThan(0);
      expect(scene.paths).toBeGreaterThan(0);
      expect(scene.pixels).toBeGreaterThan(100);
    } else {
      const figure = await page
        .locator(".workspace-chart-plot")
        .evaluate((element: any) => ({
          traces: element._fullData.map((trace: any) => ({
            type: trace.type,
            length: (trace.x ?? trace.r ?? trace.values ?? trace.z ?? [])
              .length,
          })),
          paths: element.querySelectorAll(
            ".trace path,.slice path,.heatmaplayer image",
          ).length,
        }));
      expect(figure.traces.length).toBeGreaterThan(0);
      expect(figure.paths).toBeGreaterThan(0);
      expect(figure.traces.some((trace) => trace.length > 0)).toBe(true);
    }
    expect(errors).toEqual([]);
  });
test("aggregation, statistical quartiles, linking and transpose use actual data", async ({
  page,
}) => {
  await page.goto("/tests/charts/renderer.html");
  await page.waitForFunction(() => window["chart"]);
  const result = await page.evaluate(async () => {
    const chart = window["chart"];
    await chart.ready;
    chart.update({ aggFunc: "sum" });
    await chart.ready;
    const aggregated = chart.getData();
    chart.update({ aggFunc: "none", chartType: "boxPlot" });
    await chart.ready;
    const scene = (document.querySelector(".workspace-chart-scene") as any)
        .__scene,
      box = chart.getModel().series.map((field) => {
        const marks = scene.marks.filter((mark) => mark.field === field);
        return {
          q1: marks.map((mark) => mark.detail.q1),
          median: marks.map((mark) => mark.detail.median),
          q3: marks.map((mark) => mark.detail.q3),
          lo: marks.map((mark) => mark.detail.min),
          hi: marks.map((mark) => mark.detail.max),
        };
      });
    chart.update({ unlinkChart: true });
    await chart.ready;
    const frozen = chart.getData();
    chart.setData(
      [{ sector: "Changed", price: 999, volume: 888, change: 777 }],
      window["chartColumns"],
    );
    await chart.ready;
    const after = chart.getData();
    chart.update({
      unlinkChart: false,
      switchCategorySeries: true,
      chartType: "groupedColumn",
    });
    await chart.ready;
    return {
      aggregated,
      box,
      frozen,
      after,
      transposed: (document.querySelector(".js-plotly-plot") as any).data.map(
        (trace) => trace.name,
      ),
    };
  });
  expect(result.aggregated).toHaveLength(4);
  expect(result.aggregated[0].price).toBe(240);
  expect(result.box[0]).toEqual({
    q1: [25, 28, 31, 34],
    median: [40, 43, 46, 49],
    q3: [55, 58, 61, 64],
    lo: [10, 13, 16, 19],
    hi: [70, 73, 76, 79],
  });
  expect(result.after).toEqual(result.frozen);
  expect(result.transposed).toEqual(["Changed"]);
});
test("visible chart controls edit real plots and export PNG", async ({
  page,
}) => {
  await page.goto("/tests/charts/renderer.html");
  await page.waitForFunction(() => window["chart"]);
  await page.evaluate(async () => {
    await window["chart"].ready;
    window["chart"].openSettings(true);
  });
  await expect(
    page.getByRole("complementary", { name: "Chart settings" }),
  ).toBeVisible();
  await page.getByRole("tab", { name: "Customize" }).click();
  await page.locator('[data-control-group="Titles"]>summary').click();
  const title = page.locator('[data-control-group="Titles/Chart Title"]');
  await title.getByRole('checkbox',{name:'Chart Title',exact:true}).check();
  await title.getByRole('textbox',{name:'Title',exact:true}).fill('Portfolio');
  await expect
    .poll(() => page.locator(".gtitle").textContent())
    .toBe("Portfolio");
  const download = page.waitForEvent("download");
  await page.evaluate(async () => window["chart"].export("png", "portfolio"));
  const file = await download;
  expect(file.suggestedFilename()).toBe("portfolio.png");
});

test("navigator has source-sized handles and functional drag and keyboard range controls", async ({
  page,
}) => {
  await page.goto("/tests/charts/renderer.html");
  await page.waitForFunction(() => window["chart"]);
  await page.evaluate(async () => {
    const chart = window["chart"];
    await chart.ready;
    const model = chart.getModel();
    chart.update({
      options: {
        ...model.options,
        navigator: {
          enabled: true,
          miniChart: true,
          height: 18,
          min: 0,
          max: 1,
        },
      },
    });
    await chart.ready;
  });
  const navigator = page.getByRole("group", { name: "Navigator", exact: true });
  await expect(navigator).toBeVisible();
  await expect(
    navigator.locator(".workspace-chart-mini .main-svg").first(),
  ).toBeVisible();
  const min = navigator.getByRole("slider", { name: "Minimum", exact: true });
  expect((await min.boundingBox())!.width).toBe(12);
  expect((await min.boundingBox())!.height).toBe(24);
  await min.focus();
  await min.press("ArrowRight");
  await expect
    .poll(() =>
      page.evaluate(() => window["chart"].getModel().options.navigator.min),
    )
    .toBe(0.01);
  await min.press("End");
  await expect
    .poll(() =>
      page.evaluate(() => window["chart"].getModel().options.navigator.min),
    )
    .toBe(0.999);
  await min.press("Home");
  await expect
    .poll(() =>
      page.evaluate(() => window["chart"].getModel().options.navigator.min),
    )
    .toBe(0);
  const bounds = (await min.boundingBox())!;
  await page.mouse.move(bounds.x + 6, bounds.y + 12);
  await page.mouse.down();
  await page.mouse.move(bounds.x + 140, bounds.y + 12, { steps: 10 });
  await page.mouse.up();
  expect(
    await page.evaluate(() => window["chart"].getModel().options.navigator.min),
  ).toBeGreaterThan(0.1);
});
test("live chart refresh retains its visible plot and settings during Perspective recomputation", async ({
  page,
}) => {
  await page.goto("/tests/charts/renderer.html");
  await page.waitForFunction(() => window["chart"]);
  await page.evaluate(async () => {
    await window["chart"].ready;
    window["chart"].openSettings(true);
  });
  const result = await page.evaluate(async () => {
    const chart = window["chart"],
      plot = document.querySelector(".workspace-chart-plot")!,
      panel = document.querySelector(".workspace-chart-controls")!,
      svg = plot.querySelector(".main-svg")!;
    let frames = 0,
      blank = 0,
      loading = 0,
      removed = 0,
      active = true;
    const observer = new MutationObserver((records) => {
      for (const record of records)
        for (const node of record.removedNodes)
          if (node === plot || node === panel || node === svg) removed++;
    });
    observer.observe(document.getElementById("root")!, {
      subtree: true,
      childList: true,
    });
    const sample = () => {
      if (!active) return;
      frames++;
      if (!plot.querySelector(".cartesianlayer path")) blank++;
      if (document.querySelector(".workspace-chart-loading")) loading++;
      requestAnimationFrame(sample);
    };
    requestAnimationFrame(sample);
    for (let update = 0; update < 12; update++) {
      chart.setData(
        window["chartRows"].map((row) => ({
          ...row,
          price: row.price + update,
        })),
        window["chartColumns"],
      );
      await chart.ready;
      await new Promise((resolve) => requestAnimationFrame(resolve));
    }
    active = false;
    observer.disconnect();
    return {
      frames,
      blank,
      loading,
      removed,
      connected: [plot.isConnected, panel.isConnected, svg.isConnected],
      value: chart.getData()[0].price,
    };
  });
  expect(result.frames).toBeGreaterThan(10);
  expect(result.blank).toBe(0);
  expect(result.loading).toBe(0);
  expect(result.removed).toBe(0);
  expect(result.connected).toEqual([true, true, true]);
  expect(result.value).toBe(21);
});

test("original Workspace bar, line and area layout defaults use identical data domains and plot bounds", async ({
  page,
}) => {
  const reference = JSON.parse(
    readFileSync(
      new URL("./fixtures/source-default-layouts.json", import.meta.url),
      "utf8",
    ),
  ) as Record<string, any>;
  if (process.env.WORKSPACE_CHART_SOURCE_LAYOUTS) {
    const captured = JSON.parse(
      readFileSync(process.env.WORKSPACE_CHART_SOURCE_LAYOUTS, "utf8"),
    );
    for (const type of Object.keys(reference))
      reference[type] = captured.datasets.base[type];
  }
  await page.goto("/tests/charts/renderer.html");
  await page.waitForFunction(() => window["chart"]);
  const output = await page.evaluate(async (types) => {
    const root = document.getElementById("root")!;
    root.style.cssText = "width:600px;height:400px";
    const chart = window["chart"];
    chart.setData(
      [
        { sector: "Alpha", price: 10, volume: 100, change: 3 },
        { sector: "Beta", price: -5, volume: 200, change: -2 },
        { sector: "Gamma", price: 20, volume: 300, change: 4 },
      ],
      window["chartColumns"],
    );
    await chart.ready;
    const result = {};
    for (const type of types) {
      chart.update({ chartType: type, series: ["price", "volume", "change"] });
      await chart.ready;
      await new Promise((resolve) => requestAnimationFrame(resolve));
      await chart.ready;
      const el = document.querySelector(".workspace-chart-plot") as any,
        outer = root.getBoundingClientRect(),
        box = el.getBoundingClientRect(),
        layout = el._fullLayout,
        plot = layout._size;
      result[type] = {
        plot: {
          x: box.x - outer.x + plot.l,
          y: box.y - outer.y + plot.t,
          width: plot.w,
          height: plot.h,
        },
        axes: [
          {
            type: layout.xaxis.type,
            position: "bottom",
            domain: layout.xaxis.range,
          },
          {
            type: layout.yaxis.type,
            position: "left",
            domain: layout.yaxis.range,
          },
        ],
        barCount: el.querySelectorAll(".barlayer .point path").length,
      };
    }
    return result;
  }, Object.keys(reference));
  for (const [type, expected] of Object.entries(reference)) {
    expect(output[type].plot, `${type} plot`).toEqual(expected.plot);
    const numeric = expected.axes.find((axis) => axis.type === "number")!,
      actual = output[type].axes.find(
        (axis) => axis.position === numeric.position,
      )!;
    expect(actual.domain, `${type} numeric domain`).toEqual(numeric.domain);
    if (
      type.toLowerCase().includes("bar") ||
      type.toLowerCase().includes("column")
    )
      expect(output[type].barCount).toBe(9);
  }
});
test("pairing, series deletion, per-type settings and chart palette work through the actual editor", async ({
  page,
}) => {
  await page.goto("/tests/charts/renderer.html");
  await page.waitForFunction(() => window["chart"]);
  await page.evaluate(async () => {
    await window["chart"].ready;
    window["chart"].update({
      chartType: "scatter",
      series: ["price", "volume", "change", "high", "low"],
    });
    await window["chart"].ready;
    window["chart"].openSettings(true);
  });
  await page.getByRole("tab", { name: "Set Up", exact: true }).click();
  await page.getByLabel("Paired Mode", { exact: true }).uncheck();
  await expect
    .poll(() =>
      page
        .locator(".js-plotly-plot")
        .first()
        .evaluate((el: any) => el.data.length),
    )
    .toBe(4);
  const first = page
    .getByRole("listbox", { name: "Selected series" })
    .getByRole("option")
    .first();
  await first.focus();
  await first.press("Delete");
  await expect(first).toHaveAttribute("aria-label", /volume/);
  await page.getByRole("tab", { name: "Chart", exact: true }).click();
  await page
    .getByRole("button", { name: "Next chart theme", exact: true })
    .click();
  await expect
    .poll(() =>
      page
        .locator(".workspace-chart")
        .evaluate((el) => getComputedStyle(el).backgroundColor),
    )
    .toBe("rgb(255, 255, 255)");
  await page.getByRole("button", { name: "Line", exact: true }).click();
  await expect(page.locator(".workspace-chart")).toHaveAttribute(
    "data-chart-type",
    "line",
  );
  await expect(
    page.locator(".workspace-chart-gallery canvas[data-ready=true]"),
  ).toHaveCount(34);
});
