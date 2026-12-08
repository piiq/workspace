import { expect, test } from "@playwright/test";
for (const chrome of [false, true])
  test(`generic theme fonts ${chrome ? "with explicit chrome fonts " : ""}match native tooltip and crosshair labels`, async ({
    page,
    context,
  }) => {
    test.skip(
      !process.env.WORKSPACE_REFERENCE_URL,
      "Set WORKSPACE_REFERENCE_URL to compare native chart theme font inheritance.",
    );
    const native = await context.newPage();
    await native.goto(
      `${process.env.WORKSPACE_REFERENCE_URL}/tests/chart-integrated-reference.html?workspace&plot&type=groupedColumn&series=price,volume,change`,
    );
    await native.waitForFunction(() => document.body.dataset.ready === "true");
    const params = {
      fontFamily: "Arial",
      fontWeight: 700,
      fontSize: 20,
      backgroundColor: "#151518",
      ...(chrome
        ? {
            chromeFontFamily: "Courier New",
            chromeFontSize: 18,
            chromeFontWeight: 500,
          }
        : {}),
    };
    await native.evaluate(async (params) => {
      const { ref } = window["integratedChartReference"];
      ref.chart.updateDelta({
        theme: {
          params,
          overrides: {
            common: {
              axes: {
                category: {
                  crosshair: { enabled: true, label: { enabled: true } },
                },
                number: {
                  crosshair: { enabled: true, label: { enabled: true } },
                },
              },
            },
          },
        },
      });
      await ref.chart.waitForUpdate();
    }, params);
    await native.mouse.move(150, 250);
    await expect(native.locator(".ag-charts-tooltip")).toBeVisible();
    const font = (e) => {
      const s = getComputedStyle(e);
      return {
        fontFamily: s.fontFamily,
        fontSize: s.fontSize,
        fontWeight: s.fontWeight,
      };
    };
    const expectedPopup = await native
        .locator(".ag-charts-tooltip")
        .evaluate(font),
      expectedCrosshair = await native
        .locator(
          ".ag-charts-crosshair-label:not(.ag-charts-crosshair-label--hidden)",
        )
        .first()
        .evaluate(font);
    await page.goto("/tests/charts/renderer.html");
    await page.waitForFunction(() => window["chart"]);
    await page.evaluate(async (params) => {
      const path = "/src/lib/charts/createChart.tsx",
        { createChart } = await import(path);
      window["chart"].destroyChart();
      window["chart"] = createChart(document.getElementById("root")!, {
        data: [
          { sector: "Alpha", price: 10, volume: 100, change: 3 },
          { sector: "Beta", price: -5, volume: 200, change: -2 },
          { sector: "Gamma", price: 20, volume: 300, change: 4 },
        ],
        columns: window["chartColumns"],
        model: {
          chartType: "groupedColumn",
          category: "sector",
          series: ["price", "volume", "change"],
        },
        theme: { params },
      });
      await window["chart"].ready;
      const m = window["chart"].getModel();
      m.options.crosshair = { ...m.options.crosshair, label: true };
      window["chart"].update(m);
      await window["chart"].ready;
      const canvas = document.querySelector(
          ".workspace-chart-crosshair",
        ) as any,
        ctx = canvas.getContext("2d"),
        fillText = ctx.fillText.bind(ctx);
      canvas.__fonts = [];
      ctx.fillText = (text, ...args) => {
        canvas.__fonts.push({ text, font: ctx.font });
        return fillText(text, ...args);
      };
    }, params);
    const point = await page
      .locator(".barlayer .trace:nth-child(2) .point path")
      .first()
      .boundingBox();
    await page.mouse.move(
      point!.x + point!.width / 2,
      point!.y + point!.height / 2,
    );
    await expect(page.getByRole("tooltip")).toBeVisible();
    expect(await page.getByRole("tooltip").evaluate(font)).toEqual(
      expectedPopup,
    );
    await expect
      .poll(() =>
        page
          .locator(".workspace-chart-crosshair")
          .evaluate((canvas: any) => canvas.__fonts.length),
      )
      .toBeGreaterThan(0);
    const actualCrosshair = await page
      .locator(".workspace-chart-crosshair")
      .evaluate((canvas: any) => {
        const e = document.createElement("span");
        e.style.font = canvas.__fonts[0].font;
        document.body.append(e);
        const s = getComputedStyle(e),
          result = {
            fontFamily: s.fontFamily,
            fontSize: s.fontSize,
            fontWeight: s.fontWeight,
          };
        e.remove();
        return result;
      });
    expect(actualCrosshair).toEqual(expectedCrosshair);
    await native.close();
  });
