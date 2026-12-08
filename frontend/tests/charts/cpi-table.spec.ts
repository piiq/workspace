import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";

const rows = JSON.parse(
  readFileSync(
    new URL("./fixtures/cpi-quarterly-yoy.json", import.meta.url),
    "utf8",
  ),
);

test("CPI saved None aggregation restores as an unaggregated column", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/tests/table/renderer.html");
  await page.waitForFunction(() => window["table"]);
  const result = await page.evaluate(async (rows) => {
    const table = window["table"];
    await table.updateGridOptions({
      rowData: rows,
      columnDefs: [
        { field: "country", rowGroup: true },
        { field: "date", cellDataType: "dateString" },
        { field: "value", cellDataType: "number", aggFunc: "none" },
      ],
      initialState: {
        rowGroup: { groupColIds: ["country"] },
        aggregation: {
          aggregationModel: [{ colId: "value", aggFunc: "none" }],
        },
      },
    });
    await table.whenReady();
    return {
      aggregation: table
        .getColumnState()
        .find((column) => column.colId === "value").aggFunc,
      rows: table.getDisplayedRowCount(),
    };
  }, rows);
  expect(result.aggregation).toBeNull();
  expect(result.rows).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});

for (const groups of [["country"], ["country", "date"]]) {
  test(`CPI ${groups.join("/")} grouped table charts retain data with no extra aggregation`, async ({
    page,
  }, info) => {
    const chartType = groups.length === 1 ? "line" : "groupedColumn";
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto("/tests/table/renderer.html");
    await page.waitForFunction(() => window["table"]);
    const result = await page.evaluate(
      async ({ rows, groups, chartType }) => {
        const table = window["table"];
        await table.updateGridOptions({
          rowData: rows,
          chartThemes: ["openbb-dark", "openbb-light"],
          customChartThemes: {
            "openbb-dark": {
              baseTheme: "ag-default-dark",
              params: { backgroundColor: "#151518", textColor: "#fff" },
            },
            "openbb-light": {
              baseTheme: "ag-default",
              params: { backgroundColor: "#ffffff", textColor: "#181d1f" },
            },
          },
          columnDefs: [
            {
              field: "country",
              chartDataType: "category",
              enableRowGroup: true,
            },
            {
              field: "date",
              chartDataType: "category",
              cellDataType: "dateString",
              enableRowGroup: true,
            },
            {
              field: "value",
              chartDataType: "series",
              cellDataType: "number",
              ...(groups.length > 1 ? { aggFunc: "sum" } : {}),
            },
          ],
          initialState: {
            rowGroup: { groupColIds: groups },
            rowGroupExpansion: {
              expandedRowGroupIds:
                groups.length === 1 ? ["row-group-country-denmark"] : [],
            },
            aggregation: {
              aggregationModel:
                groups.length > 1 ? [{ colId: "value", aggFunc: "sum" }] : [],
            },
          },
        });
        await table.whenReady();
        const before = JSON.stringify(table.getState());
        const cellRange = {
          columns:
            groups.length === 1
              ? ["date", "ag-Grid-AutoColumn", "value"]
              : ["ag-Grid-AutoColumn", "value"],
        };
        const projection = await table.getChartProjection(cellRange, {
          chartType,
          aggFunc: "none",
        });
        const host = document.createElement("div");
        host.style.cssText =
          "position:fixed;left:40px;top:80px;width:900px;height:500px";
        document.body.append(host);
        const getProjection = table.getChartProjection.bind(table);
        let release!: () => void;
        const firstProjection = new Promise<void>((resolve) => {
          release = resolve;
        });
        table.getChartProjection = async (...args) => {
          await firstProjection;
          return getProjection(...args);
        };
        const published: { category?: string; series?: string[] }[] = [];
        const chart = table.createRangeChart({
          chartType,
          aggFunc: "none",
          cellRange,
          chartContainer: host,
          onModelChange: (model) =>
            published.push({
              category: model.category,
              series: [...model.series],
            }),
        });
        window["cpiChart"] = chart;
        await new Promise<void>((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        );
        chart.update({
          chartThemeOverrides: { common: { padding: { top: 20 } } },
        });
        const beforeProjection = published.length;
        release();
        await chart.ready;
        table.getChartProjection = getProjection;
        document.getElementById("root")!.style.display = "none";
        return {
          values: projection.data.map((row) => row.value),
          series: projection.series,
          unchanged: before === JSON.stringify(table.getState()),
          beforeProjection,
          published,
        };
      },
      { rows, groups, chartType },
    );
    expect(result.series).toEqual(["value"]);
    expect(result.beforeProjection).toBe(0);
    expect(result.published.length).toBeGreaterThan(0);
    expect(
      result.published.every(
        (model) =>
          model.category !== "__category__" && model.series?.includes("value"),
      ),
    ).toBe(true);
    expect(result.values.length).toBeGreaterThan(0);
    expect(result.values.filter(Number.isFinite).length).toBe(
      groups.length === 1 ? 61 : 2,
    );
    expect(result.unchanged).toBe(true);
    await expect(
      page.getByRole("img", { name: `${chartType} chart`, exact: true }),
    ).toBeVisible();
    await expect(
      page.getByText("No data available to be charted.", { exact: true }),
    ).toHaveCount(0);
    if (groups.length === 1) {
      const domain = await page
        .locator(".workspace-chart-plot")
        .evaluate((plot: any) => ({
          coordinates: [...new Set(plot.data[0].x)],
          values: plot.data[0].y.filter(Number.isFinite).length,
        }));
      expect(domain.coordinates).toHaveLength(2);
      expect(domain.values).toBe(61);
      await expect(
        page.locator(".workspace-chart-grouped-axis text"),
      ).toHaveText(["australia", "denmark"]);
      const styled = await page.evaluate(async () => {
        const chart = window["cpiChart"],
          original = structuredClone(chart.getModel().options);
        chart.update({
          options: {
            ...original,
            axes: {
              ...original.axes,
              x: {
                ...original.axes.x,
                reverse: true,
                titleEnabled: true,
                title: "Countries",
                tickColor: "#ff00ff",
                tickWidth: 3,
                gridColor: "#00ffff",
                gridWidth: 2,
              },
            },
          },
        });
        await chart.ready;
        const plot = document.querySelector(".workspace-chart-plot") as any,
          axis = plot._fullLayout.xaxis,
          layer = plot.querySelector(".workspace-chart-grouped-axis"),
          labels = [
            ...layer.querySelectorAll(
              "text:not(.workspace-chart-grouped-title)",
            ),
          ].map((node: SVGTextElement) => ({
            text: node.textContent,
            x: Number(node.getAttribute("x")),
          })),
          ticks = [...layer.querySelectorAll('[data-axis-part="tick"]')].map(
            (node: SVGElement) => [
              node.getAttribute("stroke"),
              node.getAttribute("stroke-width"),
            ],
          ),
          grids = [
            ...plot.querySelectorAll(
              '.workspace-chart-grouped-grid [data-axis-part="grid"]',
            ),
          ].map((node: SVGElement) => [
            node.getAttribute("stroke"),
            node.getAttribute("stroke-width"),
          ]),
          title = layer.querySelector(".workspace-chart-grouped-title"),
          result = {
            labels,
            ticks,
            grids,
            expected: [axis.l2p(0), axis.l2p(1)],
            titleY: Number(title.getAttribute("y")),
          };
        chart.update({ options: original });
        await chart.ready;
        return result;
      });
      expect(styled.labels.map((label) => label.text)).toEqual([
        "australia",
        "denmark",
      ]);
      styled.labels.forEach((label, index) =>
        expect(label.x).toBeCloseTo(styled.expected[index], 8),
      );
      expect(styled.labels[0].x).toBeGreaterThan(styled.labels[1].x);
      expect(styled.ticks).toEqual(Array(3).fill(["#ff00ff", "3"]));
      expect(styled.grids).toEqual(Array(3).fill(["#00ffff", "2"]));
      expect(styled.titleY).toBe(71);
      const downloading = page.waitForEvent("download");
      await page.evaluate(
        async () => await window["cpiChart"].export("svg", "CPI"),
      );
      const download = await downloading,
        file = info.outputPath("cpi.svg");
      await download.saveAs(file);
      const svg = readFileSync(file, "utf8");
      const exported = await page.evaluate((svg) => {
        const document = new DOMParser().parseFromString(svg, "image/svg+xml"),
          grid = document.querySelector(".workspace-chart-grouped-grid")!,
          axis = document.querySelector(".workspace-chart-grouped-axis")!,
          traces = document.querySelector(".cartesianlayer")!;
        return {
          labels: [...axis.querySelectorAll("text")].map(
            (node) => node.textContent,
          ),
          gridBehind: Boolean(
            grid.compareDocumentPosition(traces) &
              Node.DOCUMENT_POSITION_FOLLOWING,
          ),
          axisAbove: Boolean(
            axis.compareDocumentPosition(traces) &
              Node.DOCUMENT_POSITION_PRECEDING,
          ),
        };
      }, svg);
      expect(exported).toEqual({
        labels: ["australia", "denmark"],
        gridBehind: true,
        axisAbove: true,
      });
    }
    await expect(
      page.getByRole("button", { name: "Chart menu", exact: true }),
    ).toHaveCount(0);
    await page.evaluate(() => window["cpiChart"].openSettings(true));
    await expect(
      page.getByRole("tab", { name: "Actions", exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("tab", { name: "Chart", exact: true }),
    ).toBeVisible();
    await page.getByRole("tab", { name: "Chart", exact: true }).click();
    const initial = await page.evaluate(
      () => window["cpiChart"].getModel().chartThemeName,
    );
    await page
      .getByRole("button", { name: "Next chart theme", exact: true })
      .click();
    await expect
      .poll(() =>
        page.evaluate(() => window["cpiChart"].getModel().chartThemeName),
      )
      .not.toBe(initial);
    await page
      .getByRole("button", { name: "Previous chart theme", exact: true })
      .click();
    await expect
      .poll(() =>
        page.evaluate(() => window["cpiChart"].getModel().chartThemeName),
      )
      .toBe(initial);
    if (groups.length === 1) {
      await page.getByRole("tab", { name: "Set Up", exact: true }).click();
      await page
        .getByRole("combobox", { name: "Category", exact: true })
        .click();
      await page.getByRole("option", { name: "Date", exact: true }).click();
      await page.evaluate(async () => await window["cpiChart"].ready);
      const dates = await page
        .locator(".workspace-chart-plot")
        .evaluate((plot: any) => ({
          ticks: plot._fullLayout.xaxis.ticktext,
          coordinates: [...new Set(plot.data[0].x)].length,
          values: plot.data[0].y.filter(Number.isFinite).length,
          blankRows: window["cpiChart"]
            .getData()
            .filter((row) => row.date == null).length,
        }));
      expect(dates.coordinates).toBe(63);
      expect(dates.values).toBe(61);
      expect(dates.ticks.some((text) => /^2010-/.test(text))).toBe(true);
      expect(dates.blankRows).toBe(2);
      expect(dates.ticks.join(" ")).not.toContain("1970");
    }
    const restored = await page.evaluate(async () => {
      const previous = window["cpiChart"],
        host = previous.chartElement.parentElement,
        saved = structuredClone(previous.getModel());
      previous.destroyChart();
      delete saved.categoryExplicit;
      delete saved.seriesExplicit;
      const chart = window["table"].createRangeChart({
        ...saved,
        category: "__category__",
        categories: ["__category__"],
        series: [],
        chartContainer: host,
      });
      window["cpiChart"] = chart;
      await chart.ready;
      const recovered = {
        series: chart.getModel().series,
        category: chart.getModel().category,
      };
      chart.update({ series: [] });
      await chart.ready;
      const empty = structuredClone(chart.getModel());
      chart.destroyChart();
      const explicit = window["table"].createRangeChart({
        ...empty,
        chartContainer: host,
      });
      window["cpiChart"] = explicit;
      await explicit.ready;
      return {
        recovered,
        explicit: explicit.getModel().series,
        explicitFlag: explicit.getModel().seriesExplicit,
      };
    });
    expect(restored.recovered.series).toEqual(["value"]);
    expect(restored.recovered.category).not.toBe("__category__");
    expect(restored.explicit).toEqual([]);
    expect(restored.explicitFlag).toBe(true);
    await expect(
      page.getByText("No data available to be charted.", { exact: true }),
    ).toBeVisible();
    if (groups.length === 1) {
      await page.evaluate(async () => {
        window["cpiChart"].update({
          chartType: "histogram",
          series: ["value"],
          seriesExplicit: true,
        });
        await window["cpiChart"].ready;
      });
      await expect(
        page.getByRole("img", { name: "histogram chart", exact: true }),
      ).toBeVisible();
      await expect(page.locator(".workspace-chart-grouped-axis")).toHaveCount(
        0,
      );
      expect(
        await page
          .locator(".workspace-chart-plot")
          .evaluate((plot: any) => plot._fullLayout.xaxis.type),
      ).toBe("linear");
      expect(await page.locator(".barlayer .point").count()).toBeGreaterThan(0);
    }
    expect(errors).toEqual([]);
  });
}
