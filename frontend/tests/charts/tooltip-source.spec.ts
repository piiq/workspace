import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
const reference = JSON.parse(
  readFileSync(
    new URL("./fixtures/source-tooltips.json", import.meta.url),
    "utf8",
  ),
);

test("all chart families preserve original Workspace tooltip headings, titles, data and colors", async ({
  page,
}) => {
  await page.goto("/tests/charts/renderer.html");
  const actual = await page.evaluate(async (reference) => {
    const modelPath = "/src/lib/charts/model.ts",
      scenePath = "/src/lib/charts/specialized.ts",
      tooltipPath = "/src/lib/charts/tooltip.ts",
      figurePath = "/src/lib/charts/figure.ts";
    const { normalizeModel } = await import(modelPath),
      { createSpecializedScene } = await import(scenePath),
      { renderChartTooltip } = await import(tooltipPath),
      { createChartFigure } = await import(figurePath);
    const columns = [
        { field: "sector", headerName: "Sector", chartDataType: "category" },
        ...["price", "volume", "change"].map((field) => ({
          field,
          headerName: field[0].toUpperCase() + field.slice(1),
          chartDataType: "series",
          cellDataType: "number",
        })),
      ],
      output = {};
    for (const dataset of ["base", "repeated"]) {
      const rows =
        dataset === "base"
          ? [
              { sector: "Alpha", price: 10, volume: 100, change: 3 },
              { sector: "Beta", price: -5, volume: 200, change: -2 },
              { sector: "Gamma", price: 20, volume: 300, change: 4 },
            ]
          : [10, 20, -5, 15, 30].map((price, i) => ({
              sector: i < 3 ? "Alpha" : "Beta",
              price,
              volume: (i + 1) * 100,
              change: i + 1,
            }));
      output[dataset] = {};
      for (const [type, records] of Object.entries(reference[dataset]) as [
        string,
        any[],
      ][]) {
        const model = normalizeModel(
            {
              chartType: type,
              category: "sector",
              series: ["price", "volume", "change"],
            },
            columns,
            rows,
            "dark",
          ),
          scene = createSpecializedScene(rows, model, columns, {
            width: 600,
            height: 400,
          });
        output[dataset][type] = records.map((record, i) => {
          const field =
              (model.series.includes(record.yKey) ? record.yKey : undefined) ??
              (model.series.includes(record.angleKey)
                ? record.angleKey
                : undefined) ??
              (type === "scatter" || type === "bubble"
                ? "volume"
                : (model.series[i] ?? model.series[0])),
            mark = scene?.marks.find((mark) => mark.field === field),
            row = mark?.row ?? rows[0],
            detail = mark?.detail;
          if (type === "histogram") {
            const bin = createChartFigure(
              rows,
              model,
              columns,
            ).data[0].customdata.find(
              (item) => rows[0][field] >= item.min && rows[0][field] < item.max,
            );
            return renderChartTooltip(model, columns, bin.row, field, 0, bin);
          }
          return renderChartTooltip(model, columns, row, field, 0, detail);
        });
      }
    }
    const color = document.createElement("canvas").getContext("2d")!;
    for (const cases of Object.values(output))
      for (const values of Object.values(cases))
        for (const value of values) {
          color.fillStyle = value.color;
          value.color = color.fillStyle;
        }
    return output;
  }, reference);
  for (const dataset of ["base", "repeated"])
    for (const [type, records] of Object.entries(reference[dataset])) {
      for (const [index, record] of (records as any[]).entries()) {
        const source = record.tooltip,
          output = actual[dataset][type][index];
        expect
          .soft(output.heading, `${dataset} ${type} heading${index}`)
          .toBe(source?.heading);
        expect
          .soft(output.title, `${dataset} ${type} title${index}`)
          .toBe(source?.title);
        expect.soft(output.data, `${dataset} ${type} data${index}`).toEqual(
          source?.data.map(({ label, value }) => ({
            label,
            value: String(value),
          })),
        );
        const sourceColor = await page.evaluate((value) => {
          const context = document.createElement("canvas").getContext("2d")!;
          context.fillStyle = value;
          return context.fillStyle;
        }, source?.symbol?.marker?.fill ?? source?.symbol?.line?.stroke);
        expect
          .soft(output.color, `${dataset} ${type} color${index}`)
          .toBe(sourceColor);
      }
    }
});

test("the actual Cartesian hover shows the shared Workspace tooltip", async ({
  page,
}) => {
  await page.goto("/tests/charts/renderer.html");
  await page.waitForFunction(() => window["chart"]);
  await page.evaluate(async () => {
    const chart = window["chart"];
    chart.setData(
      [
        { sector: "Alpha", price: 10, volume: 100, change: 3 },
        { sector: "Beta", price: -5, volume: 200, change: -2 },
      ],
      window["chartColumns"].map((column) => ({
        ...column,
        headerName:
          column.headerName[0].toUpperCase() + column.headerName.slice(1),
      })),
    );
    await chart.ready;
  });
  const bar = await page.locator(".barlayer .point path").first().boundingBox();
  expect(bar).not.toBeNull();
  await page.mouse.move(bar!.x + bar!.width / 2, bar!.y + bar!.height / 2);
  const tooltip = page.getByRole("tooltip");
  await expect(tooltip).toBeVisible();
  await expect(tooltip).toContainText("Alpha");
  for (const label of ["Price", "Volume", "Change"])
    await expect(tooltip).toContainText(label);
  await expect(tooltip.locator("svg")).toHaveCount(3);
  expect(
    await tooltip.evaluate((element) => getComputedStyle(element).padding),
  ).toBe("0px");
  expect(
    await tooltip
      .locator(".workspace-chart-tooltip-content")
      .evaluate((element) => getComputedStyle(element).padding),
  ).toBe("8px 12px");
});

test("shared tooltip pixels and spacing match the original Workspace", async ({
  page,
  context,
}, info) => {
  test.skip(
    !process.env.WORKSPACE_REFERENCE_URL,
    "An original Workspace reference server is required.",
  );
  const source = await context.newPage();
  await source.goto(
    `${process.env.WORKSPACE_REFERENCE_URL}/tests/chart-integrated-reference.html?workspace&plot&type=groupedColumn&series=price,volume,change`,
  );
  await source.waitForFunction(() => document.body.dataset.ready === "true");
  const at = await source.evaluate(async () => {
    const proxy = window["integratedChartReference"].ref.chart;
    await proxy.waitForUpdate();
    const chart = proxy.chart,
      node = chart.series[0].contextNodeData.nodeData[0],
      box = document
        .querySelector(".ag-charts-wrapper")!
        .getBoundingClientRect();
    return {
      x: box.x + chart.seriesRect.x + node.midPoint.x,
      y: box.y + chart.seriesRect.y + node.midPoint.y,
    };
  });
  await source.mouse.move(at.x, at.y);
  const native = source.locator(".ag-charts-tooltip");
  await expect(native).toBeVisible();
  await page.goto("/tests/charts/renderer.html");
  await page.waitForFunction(() => window["chart"]);
  await page.evaluate(async () => {
    const chart = window["chart"];
    document.getElementById("root")!.style.cssText = "width:600px;height:400px";
    chart.setData(
      [
        { sector: "Alpha", price: 10, volume: 100, change: 3 },
        { sector: "Beta", price: -5, volume: 200, change: -2 },
        { sector: "Gamma", price: 20, volume: 300, change: 4 },
      ],
      window["chartColumns"].map((column) => ({
        ...column,
        headerName:
          column.headerName[0].toUpperCase() + column.headerName.slice(1),
      })),
    );
    await chart.ready;
  });
  const box = await page.locator(".barlayer .point path").first().boundingBox();
  await page.mouse.move(box!.x + box!.width / 2, box!.y + box!.height / 2);
  const own = page.getByRole("tooltip");
  await expect(own).toBeVisible();
  const metrics = (element) => {
    const s = getComputedStyle(element),
      b = element.getBoundingClientRect();
    return {
      width: b.width,
      height: b.height,
      font: s.font,
      lineHeight: s.lineHeight,
      smoothing: s.getPropertyValue("-webkit-font-smoothing"),
      background: s.backgroundColor,
      color: s.color,
      padding: s.padding,
      border: s.border,
      borderRadius: s.borderRadius,
    };
  };
  expect(await own.evaluate(metrics)).toEqual(await native.evaluate(metrics));
  await page.addStyleTag({
    content:
      ".workspace-chart-plot .svg-container,.workspace-chart-crosshair{opacity:0!important}",
  });
  await source.addStyleTag({ content: "canvas{opacity:0!important}" });
  for (const tooltip of [own, native])
    await tooltip.evaluate((element) => {
      const node = element as HTMLElement;
      node.style.setProperty("translate", "none", "important");
      node.style.setProperty("position-anchor", "none", "important");
      node.style.left = "100px";
      node.style.top = "100px";
    });
  expect(
    await own.screenshot({ path: info.outputPath("own-tooltip.png") }),
  ).toEqual(
    await native.screenshot({ path: info.outputPath("source-tooltip.png") }),
  );
  await source.close();
});

test("prepared pie rows retain category colors in actual hover tooltips", async ({
  page,
}) => {
  await page.goto("/tests/charts/renderer.html");
  await page.waitForFunction(() => window["chart"]);
  const target = await page.evaluate(async () => {
    const chart = window["chart"];
    chart.setData(
      [
        { sector: "Alpha", price: 10 },
        { sector: "Beta", price: -5 },
        { sector: "Gamma", price: 20 },
      ],
      window["chartColumns"],
    );
    chart.update({ chartType: "pie", category: "sector", series: ["price"] });
    await chart.ready;
    const host = document.querySelector(".workspace-chart-scene") as any,
      scene = host.__scene,
      ring = scene.domains.rings[0],
      slice = ring.slices[2],
      angle = (slice.start + slice.end) / 2,
      bounds = host.getBoundingClientRect(),
      ctx = document.createElement("canvas").getContext("2d")!;
    ctx.fillStyle = chart.getModel().options.palette[2];
    return {
      x:
        bounds.x +
        scene.plot.x +
        scene.plot.width / 2 +
        Math.cos(angle) * ring.outer * 0.6,
      y:
        bounds.y +
        scene.plot.y +
        scene.plot.height / 2 +
        Math.sin(angle) * ring.outer * 0.6,
      color: ctx.fillStyle,
    };
  });
  await page.mouse.move(target.x, target.y);
  await expect(page.getByRole("tooltip")).toContainText("Gamma");
  expect(
    await page
      .locator(".workspace-chart-tooltip-symbol path")
      .last()
      .getAttribute("fill"),
  ).toBe(target.color);
});

test("hover tooltip positions and viewport constraints match the original renderer", async ({
  page,
  context,
}) => {
  test.skip(
    !process.env.WORKSPACE_REFERENCE_URL,
    "Original Workspace reference server required.",
  );
  const source = await context.newPage();
  await source.goto(
    `${process.env.WORKSPACE_REFERENCE_URL}/tests/chart-integrated-reference.html?workspace&plot&type=groupedColumn&series=price,volume,change`,
  );
  await source.waitForFunction(() => document.body.dataset.ready === "true");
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
      window["chartColumns"].map((c) => ({
        ...c,
        headerName: c.headerName[0].toUpperCase() + c.headerName.slice(1),
      })),
    );
    await window["chart"].ready;
  });
  for (const [x, y, heading] of [
    [133, 221, "Alpha"],
    [493, 60, "Gamma"],
  ] as const) {
    await source.mouse.move(x, y);
    await page.mouse.move(x, y);
    const own = page.getByRole("tooltip"),
      native = source.locator(".ag-charts-tooltip");
    await expect(own).toContainText(heading);
    await expect(native).toContainText(heading);
    await expect(async () => {
      const actual = await own.boundingBox(),
        expected = await native.boundingBox();
      expect(actual).not.toBeNull();
      expect(expected).not.toBeNull();
      // Firefox's composited bounds can differ by one float32 rounding step.
      for (const key of ["x", "y", "width", "height"] as const)
        expect(actual![key], key).toBeCloseTo(expected![key], 4);
    }).toPass({ timeout: 5000 });
    expect(await own.getAttribute("data-arrow")).toBe(
      String(
        await native.evaluate((n) =>
          n.classList.contains("ag-charts-tooltip--arrow-bottom"),
        ),
      ),
    );
  }
  await source.close();
});

for (const type of ["columnLineCombo", "pie"])
  test(`${type} Compact tooltips match native content, geometry and pixels`, async ({
    page,
    context,
  }, info) => {
    test.skip(
      !process.env.WORKSPACE_REFERENCE_URL,
      "Original Workspace reference server required.",
    );
    const source = await context.newPage();
    await source.goto(
      `${process.env.WORKSPACE_REFERENCE_URL}/tests/chart-integrated-reference.html?workspace&plot&type=${type}&series=price,volume,change`,
    );
    await source.waitForFunction(() => document.body.dataset.ready === "true");
    const at = await source.evaluate(async (type) => {
      const p = window["integratedChartReference"].ref.chart;
      await p.updateDelta({
        tooltip: { ...p.getOptions().tooltip, mode: "compact" },
      });
      await p.waitForUpdate();
      if (type !== "pie") return { x: 112, y: 278 };
      const series = p.chart.series[0],
        plot = p.chart.seriesRect,
        radius = series.radius * 0.2,
        angle = -Math.PI / 6;
      return {
        x: plot.x + series.centerX + Math.cos(angle) * radius,
        y: plot.y + series.centerY + Math.sin(angle) * radius,
      };
    }, type);
    await page.goto("/tests/charts/renderer.html");
    await page.waitForFunction(() => window["chart"]);
    await page.evaluate(async (type) => {
      document.getElementById("root")!.style.cssText =
        "width:600px;height:400px";
      const chart = window["chart"];
      chart.setData(
        [
          { sector: "Alpha", price: 10, volume: 100, change: 3 },
          { sector: "Beta", price: -5, volume: 200, change: -2 },
          { sector: "Gamma", price: 20, volume: 300, change: 4 },
        ],
        window["chartColumns"].map((c) => ({
          ...c,
          headerName: c.headerName[0].toUpperCase() + c.headerName.slice(1),
        })),
      );
      chart.update({ chartType: type });
      await chart.ready;
      const m = chart.getModel();
      m.options.tooltipMode = "compact";
      chart.update(m);
      await chart.ready;
    }, type);
    await source.mouse.move(at.x, at.y);
    await page.mouse.move(at.x, at.y);
    const native = source.locator(".ag-charts-tooltip"),
      own = page.getByRole("tooltip");
    await expect(native).toBeVisible();
    await expect(own).toBeVisible();
    expect((await own.innerText()).replace(/\s/g, "")).toBe(
      (await native.innerText()).replace(/\s/g, ""),
    );
    const size = (n) => {
      const b = n.getBoundingClientRect();
      return { width: b.width, height: b.height };
    };
    expect(await own.evaluate(size)).toEqual(await native.evaluate(size));
    await page.addStyleTag({
      content:
        ".workspace-chart-plot .svg-container,.workspace-chart-crosshair,.workspace-chart-scene canvas{opacity:0!important}",
    });
    await source.addStyleTag({ content: "canvas{opacity:0!important}" });
    for (const popup of [own, native])
      await popup.evaluate((e) => {
        e.style.setProperty("translate", "none", "important");
        e.style.left = "100px";
        e.style.top = "100px";
      });
    expect(
      await own.screenshot({ path: info.outputPath("compact-own.png") }),
    ).toEqual(
      await native.screenshot({ path: info.outputPath("compact-native.png") }),
    );
    await source.close();
  });
