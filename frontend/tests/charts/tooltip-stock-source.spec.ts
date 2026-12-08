import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
const reference = JSON.parse(
  readFileSync(
    new URL("./fixtures/source-stock-tooltips.json", import.meta.url),
    "utf8",
  ),
);

test("all chart families preserve native stock tooltip headings, titles, data and colors", async ({
  page,
}) => {
  await page.goto("/tests/charts/renderer.html");
  const actual = await page.evaluate(async (reference) => {
    const modelPath = "/src/lib/charts/model.ts",
      scenePath = "/src/lib/charts/specialized.ts",
      tooltipPath = "/src/lib/charts/tooltip.ts",
      figurePath = "/src/lib/charts/figure.ts",
      themePath = "/src/lib/charts/stock-themes.ts";
    const { normalizeModel } = await import(modelPath),
      { createSpecializedScene } = await import(scenePath),
      { renderChartTooltip } = await import(tooltipPath),
      { createChartFigure } = await import(figurePath),
      { stockThemes } = await import(themePath);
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
              profile: "stock",
              chartType: type,
              category: "sector",
              series: ["price", "volume", "change"],
            },
            columns,
            rows,
            stockThemes.default,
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
for (const type of ["pie", "heatmap"])
  test(`stock ${type} actual popup preserves the native empty title row, CSS and pixels`, async ({
    page,
    context,
  }, info) => {
    test.skip(
      !process.env.WORKSPACE_REFERENCE_URL,
      "Set WORKSPACE_REFERENCE_URL for original native popup comparisons.",
    );
    const native = await context.newPage();
    await native.goto(
      `${process.env.WORKSPACE_REFERENCE_URL}/tests/chart-integrated-reference.html?stock&plot&type=${type}&series=price,volume,change`,
    );
    await native.waitForFunction(() => document.body.dataset.ready === "true");
    await native.addStyleTag({
      content:
        ":root { font-synthesis: none; text-rendering: optimizeLegibility; -webkit-text-size-adjust: 100%; }",
    });
    const at = await native.evaluate(async (type) => {
      const { ref } = window["integratedChartReference"],
        host = document.createElement("div");
      host.innerHTML = await ref.chart.__toSVG({ width: 600, height: 400 });
      const svg = host.querySelector("svg")!;
      svg.style.cssText =
        "position:fixed;left:0;top:0;width:600px;height:400px;visibility:hidden";
      document.body.append(svg);
      const path = [
          ...svg.querySelectorAll<SVGGraphicsElement>("path,rect"),
        ].find((e) => {
          const b = e.getBBox(),
            fill = e.getAttribute("fill");
          return (
            b.width > 20 &&
            b.height > 20 &&
            (type === "pie" ? fill === "#5090dc" : fill?.startsWith("rgb("))
          );
        })!,
        box = path.getBBox(),
        point = new DOMPoint(
          box.x + box.width / 2,
          box.y + box.height / 2,
        ).matrixTransform(path.getCTM()!);
      svg.remove();
      return { x: point.x, y: point.y };
    }, type);
    await native.mouse.move(at.x, at.y);
    await page.goto("/tests/charts/renderer.html");
    await page.waitForFunction(() => window["chart"]);
    await page.evaluate(async (type) => {
      const path = "/src/lib/charts/createChart.tsx",
        { createChart } = await import(path),
        themePath = "/src/lib/charts/stock-themes.ts",
        { stockThemes } = await import(themePath);
      window["chart"].destroyChart();
      const root = document.getElementById("root")!;
      root.style.cssText = "width:600px;height:400px";
      window["chart"] = createChart(root, {
        data: [
          { sector: "Alpha", price: 10, volume: 100, change: 3 },
          { sector: "Beta", price: -5, volume: 200, change: -2 },
          { sector: "Gamma", price: 20, volume: 300, change: 4 },
        ],
        columns: window["chartColumns"].map((c) => ({
          ...c,
          headerName: c.field[0].toUpperCase() + c.field.slice(1),
        })),
        model: {
          profile: "stock",
          chartType: type,
          category: "sector",
          series: ["price", "volume", "change"],
        },
        theme: stockThemes.default,
      });
      await window["chart"].ready;
    }, type);
    await page.locator('[data-scene-mark="0"]').first().hover();
    const own = page.getByRole("tooltip"),
      source = native.locator(".ag-charts-tooltip");
    await expect(own).toBeVisible();
    await expect(source).toBeVisible();
    expect(await own.locator(".workspace-chart-tooltip-title").count()).toBe(1);
    expect(
      await own.locator(".workspace-chart-tooltip-title").textContent(),
    ).toBe("");
    const metrics = (e) => {
      const s = getComputedStyle(e),
        b = e.getBoundingClientRect();
      return {
        width: b.width,
        height: b.height,
        fontFamily: s.fontFamily,
        fontSize: s.fontSize,
        fontWeight: s.fontWeight,
        background: s.backgroundColor,
        color: s.color,
        border: s.border,
        borderRadius: s.borderRadius,
        boxShadow: s.boxShadow,
      };
    };
    expect(await own.evaluate(metrics)).toEqual(await source.evaluate(metrics));
    for (const target of [page, native])
      await target.evaluate(() => {
        const backdrop = document.createElement("div");
        backdrop.style.cssText =
          "position:fixed;inset:0;pointer-events:none;background:#fff;z-index:999";
        document.body.append(backdrop);
      });
    for (const tooltip of [own, source])
      await tooltip.evaluate((element) => {
        const e = element as HTMLElement;
        e.style.setProperty("translate", "none", "important");
        e.style.setProperty("position-anchor", "none", "important");
        e.style.left = "100px";
        e.style.top = "100px";
      });
    const spans = (root) =>
      [...root.querySelectorAll("span")].map((e) => {
        const r = e.getBoundingClientRect(),
          s = getComputedStyle(e);
        return {
          text: e.textContent,
          x: r.x,
          y: r.y,
          width: r.width,
          height: r.height,
          styles: Object.fromEntries(
            [
              "fontFamily",
              "fontSize",
              "fontWeight",
              "fontKerning",
              "fontFeatureSettings",
              "textRendering",
              "letterSpacing",
              "lineHeight",
              "opacity",
              "overflow",
              "textOverflow",
              "color",
              "textWrap",
              "whiteSpace",
              "colorScheme",
              "-webkit-font-smoothing",
            ].map((key) => [key, s[key]]),
          ),
        };
      });
    expect(await own.evaluate(spans)).toEqual(await source.evaluate(spans));
    const ownImage = await own.screenshot({
        path: info.outputPath("own-popup.png"),
      }),
      nativeImage = await source.screenshot({
        path: info.outputPath("source-popup.png"),
      });
    expect(ownImage).toEqual(nativeImage);
    await native.close();
  });
for (const profile of ["workspace", "stock"])
  for (const custom of [false, true])
    test(`${profile} negative Waterfall tooltip uses the native negative item colors${custom ? " with custom styling" : ""}`, async ({
      page,
    }) => {
      const expected = JSON.parse(
        readFileSync(
          new URL(
            custom
              ? "./fixtures/source-waterfall-custom-tooltips.json"
              : "./fixtures/source-waterfall-tooltips.json",
            import.meta.url,
          ),
          "utf8",
        ),
      )[profile][1].tooltip;
      await page.goto("/tests/charts/renderer.html");
      await page.waitForFunction(() => window["chart"]);
      await page.evaluate(
        async ({ profile, custom }) => {
          const path = "/src/lib/charts/createChart.tsx",
            { createChart } = await import(path),
            themePath = "/src/lib/charts/stock-themes.ts",
            { stockThemes } = await import(themePath);
          window["chart"].destroyChart();
          window["chart"] = createChart(document.getElementById("root")!, {
            data: [
              { sector: "Alpha", price: 10 },
              { sector: "Beta", price: -5 },
              { sector: "Gamma", price: 20 },
            ],
            columns: window["chartColumns"].map((c) => ({
              ...c,
              headerName: c.field[0].toUpperCase() + c.field.slice(1),
            })),
            model: {
              profile,
              chartType: "waterfall",
              category: "sector",
              series: ["price"],
            },
            theme: profile === "stock" ? stockThemes.default : "dark",
          });
          await window["chart"].ready;
          if (custom) {
            const model = window["chart"].getModel();
            model.options.series.price.items = {
              negative: { fill: "#cc2244", stroke: "#44aa66", strokeWidth: 3 },
            };
            window["chart"].update(model);
            await window["chart"].ready;
          }
        },
        { profile, custom },
      );
      await page.locator('[data-scene-mark="1"]').first().hover();
      const popup = page.getByRole("tooltip");
      await expect(popup).toBeVisible();
      await expect(popup).toContainText("Beta");
      await expect(popup).toContainText("-5");
      const symbol = popup
        .locator(".workspace-chart-tooltip-symbol path")
        .last();
      await expect(symbol).toHaveAttribute("fill", expected.symbol.marker.fill);
      await expect(symbol).toHaveAttribute(
        "stroke",
        expected.symbol.marker.stroke,
      );
      await expect(symbol).toHaveAttribute(
        "stroke-width",
        String(expected.symbol.marker.strokeWidth),
      );
    });
test("stock numeric tooltip precision matches native axis, size, percent and raw-value formatting", async ({
  page,
}) => {
  const expected = JSON.parse(
    readFileSync(
      new URL("./fixtures/source-stock-number-tooltips.json", import.meta.url),
      "utf8",
    ),
  );
  await page.goto("/tests/charts/renderer.html");
  await page.waitForFunction(() => window["chart"]);
  const actual = await page.evaluate(async (types) => {
    const modelPath = "/src/lib/charts/model.ts",
      { normalizeModel } = await import(modelPath),
      tooltipPath = "/src/lib/charts/tooltip.ts",
      { renderChartTooltip } = await import(tooltipPath),
      themePath = "/src/lib/charts/stock-themes.ts",
      { stockThemes } = await import(themePath),
      scenePath = "/src/lib/charts/specialized.ts",
      { createSpecializedScene } = await import(scenePath);
    const rows = [
        {
          sector: "Alpha",
          price: 12345.6789,
          volume: 7890.1234,
          change: 7.89123,
        },
        {
          sector: "Beta",
          price: 20000.2255,
          volume: 6000.8844,
          change: 15.23456,
        },
      ],
      columns = window["chartColumns"].map((c) => ({
        ...c,
        headerName: c.field[0].toUpperCase() + c.field.slice(1),
      })),
      out = {};
    for (const type of types) {
      const model = normalizeModel(
          {
            profile: "stock",
            chartType: type,
            category: "sector",
            series: ["price", "volume", "change"],
          },
          columns,
          rows,
          stockThemes.default,
        ),
        field = ["scatter", "bubble"].includes(type) ? "volume" : "price",
        scene = createSpecializedScene(rows, model, columns, {
          width: 600,
          height: 400,
        }),
        mark = scene?.marks.find(
          (mark) => mark.field === field && mark.row.sector === "Alpha",
        );
      out[type] = renderChartTooltip(
        model,
        columns,
        rows[0],
        field,
        0,
        mark?.detail,
      ).data;
    }
    return out;
  }, Object.keys(expected));
  for (const [type, reference] of Object.entries(expected))
    expect(actual[type], type).toEqual(
      (reference as any).data.map(({ label, value }) => ({
        label,
        value: String(value),
      })),
    );
});
