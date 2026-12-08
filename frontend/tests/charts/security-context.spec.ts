import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";

for (const mode of ["filtered", "expanded"] as const)
  test(`table chart legends identify the ${mode} security and preserve explicit display choices`, async ({
    page,
  }, info) => {
    await page.goto("/tests/table/renderer.html");
    await page.waitForFunction(() => window["table"]);
    await page.evaluate(async (mode) => {
      const table = window["table"];
      await table.updateGridOptions({
        rowData: [
          { date: "2025-01-01", symbol: "A", name: "Treasury A", value: -1 },
          { date: "2025-02-01", symbol: "A", name: "Treasury A", value: 3 },
          { date: "2025-01-01", symbol: "B", name: "Treasury B", value: 8 },
          { date: "2025-02-01", symbol: "B", name: "Treasury B", value: 7 },
        ],
        columnDefs: [
          { field: "date", chartDataType: "category" },
          { field: "symbol", chartDataType: "category", rowGroup: true },
          { field: "name", chartDataType: "excluded" },
          { field: "value", chartDataType: "series", cellDataType: "number" },
        ],
      });
      table.setRowGroupColumns(["symbol"]);
      if (mode === "filtered")
        table.setFilterModel({
          symbol: { filterType: "text", type: "equals", filter: "A" },
        });
      await table.whenReady();
      table.forEachNodeAfterFilterAndSort((node) => {
        if (node.group && node.key === "A") node.setExpanded(true);
      });
    }, mode);
    await page.waitForFunction(() => {
      let count = 0;
      window["table"].forEachNodeAfterFilterAndSort((node) => {
        if (node.displayed && !node.group && node.data?.symbol === "A") count++;
      });
      return count === 2;
    });
    await page.evaluate(async () => {
      const table = window["table"];
      const project = table.getChartProjection.bind(table);
      window["securityProjections"] = 0;
      table.getChartProjection = async (...args) => {
        window["securityProjections"]++;
        const projection = await project(...args);
        return {
          ...projection,
          columns: projection.columns.filter((column) =>
            ["date", "value"].includes(column.field),
          ),
        };
      };
      const host = document.createElement("div");
      host.style.cssText =
        "position:fixed;left:40px;top:40px;width:700px;height:450px";
      document.body.append(host);
      window["securityChart"] = table.createRangeChart({
        chartType: "line",
        category: "date",
        series: ["value"],
        categoryExplicit: true,
        seriesExplicit: true,
        chartContainer: host,
        cellRange: { columns: ["date", "value"] },
      });
      await window["securityChart"].ready;
    });
    const chart = page.locator(".workspace-chart");
    await expect(
      chart.getByRole("switch", { name: /^Treasury A,/ }),
    ).toBeVisible();
    const bounds = await chart
      .locator(".workspace-chart-plot")
      .evaluate((plot: any) => ({
        domain: plot._fullLayout.yaxis.range,
        values: plot.data[0].y.filter(Number.isFinite),
        name: plot.data[0].name,
      }));
    expect(bounds.domain[0]).toBeLessThanOrEqual(Math.min(...bounds.values));
    expect(bounds.domain[1]).toBeGreaterThanOrEqual(Math.max(...bounds.values));
    expect(bounds.values).toEqual([-1, 3]);
    expect(bounds.name).toBe("Treasury A");
    if (mode === "filtered") {
      await page.evaluate(async () => {
        const table = window["table"];
        table.setFilterModel({
          symbol: { filterType: "text", type: "equals", filter: "B" },
        });
        await table.whenReady();
      });
    } else {
      await page.evaluate(() =>
        window["table"].forEachNodeAfterFilterAndSort((node) => {
          if (node.group && node.key === "A") node.setExpanded(false);
        }),
      );
      await page.waitForFunction(() => {
        let count = 0;
        window["table"].forEachNodeAfterFilterAndSort((node) => {
          if (node.displayed && !node.group && node.data?.symbol === "A")
            count++;
        });
        return count === 0;
      });
    }
    await page.evaluate(() =>
      window["table"].forEachNodeAfterFilterAndSort((node) => {
        if (node.group && node.key === "B") node.setExpanded(true);
      }),
    );
    await page.waitForFunction(() => {
      let count = 0;
      window["table"].forEachNodeAfterFilterAndSort((node) => {
        if (node.displayed && !node.group && node.data?.symbol === "B") count++;
      });
      return count === 2;
    });
    await expect(
      chart.getByRole("switch", { name: /^Treasury B,/ }),
    ).toBeVisible();
    await page.evaluate(async () => {
      const ref = window["securityChart"],
        model = ref.getModel();
      await Promise.race([
        ref.ready,
        new Promise((_, reject) =>
          setTimeout(
            () =>
              reject(
                new Error(
                  "Group data update did not settle before style editing.",
                ),
              ),
            5000,
          ),
        ),
      ]);
      const before = window["securityProjections"];
      ref.update({
        options: {
          ...model.options,
          series: {
            ...model.options.series,
            value: { ...model.options.series.value, name: "My yield" },
          },
        },
      });
      await ref.ready;
      if (window["securityProjections"] !== before)
        throw new Error("A style edit requested a new table projection.");
    });
    await expect(
      chart.getByRole("switch", { name: /^My yield,/ }),
    ).toBeVisible();
    const downloading = page.waitForEvent("download");
    await page.evaluate(() =>
      window["securityChart"].export("svg", "security"),
    );
    const file = info.outputPath("security.svg");
    await (await downloading).saveAs(file);
    expect(readFileSync(file, "utf8")).toContain("My yield");
    await page.evaluate(async () => {
      const ref = window["securityChart"],
        model = ref.getModel();
      ref.update({
        options: {
          ...model.options,
          legend: {
            ...model.options.legend,
            enabled: false,
            enabledExplicit: true,
          },
        },
      });
      await ref.ready;
    });
    await expect(chart.getByRole("switch", { name: /^My yield,/ })).toHaveCount(
      0,
    );
  });
