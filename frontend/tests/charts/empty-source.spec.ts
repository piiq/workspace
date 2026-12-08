import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";

for (const profile of ["workspace", "stock"])
  for (const type of ["groupedColumn", "rangeBar"])
    test(`${profile} ${type} empty state covers legend, keeps exports and recovers`, async ({
      page,
      context,
    }, info) => {
      await page.goto(
        `/tests/charts/renderer.html${profile === "stock" ? "?profile=stock" : ""}`,
      );
      await page.waitForFunction(() => window["chart"]);
      await page.evaluate(async (type) => {
        const c = window["chart"];
        await c.ready;
        document.getElementById("root")!.style.cssText =
          "width:600px;height:400px";
        c.setData([
          { sector: "Alpha", price: 10, volume: 100, change: 3 },
          { sector: "Beta", price: -5, volume: 200, change: -2 },
          { sector: "Gamma", price: 20, volume: 300, change: 4 },
        ]);
        c.update({ chartType: type });
        await c.ready;
      }, type);
      const originalLegend = await page
        .getByRole("switch")
        .first()
        .boundingBox();
      const download = async (name: string) => {
        const pending = page.waitForEvent("download");
        await page.evaluate(
          (name) => window["chart"].export("png", name),
          name,
        );
        const file = await pending;
        await file.saveAs(info.outputPath(`${name}.png`));
        return readFile(info.outputPath(`${name}.png`));
      };
      const before = await download("before");
      await page.evaluate(async () => {
        window["chart"].update({ series: [] });
        await window["chart"].ready;
      });
      const empty = page.locator(".workspace-chart-empty");
      await expect(empty).toBeVisible();
      const measure = async (target: typeof page, selector: string) =>
        target.locator(selector).evaluate((el) => {
          const b = el.getBoundingClientRect(),
            s = getComputedStyle(el);
          return {
            box: { width: b.width, height: b.height },
            font: s.font,
            color: s.color,
            background: s.backgroundColor,
            pointer: s.pointerEvents,
            text: el.textContent?.trim(),
          };
        });
      const actual = await measure(page, ".workspace-chart-empty");
      expect(actual.box).toEqual({ width: 600, height: 400 });
      if (process.env.WORKSPACE_REFERENCE_URL) {
        const source = await context.newPage();
        await source.goto(
          `${process.env.WORKSPACE_REFERENCE_URL}/tests/chart-integrated-reference.html?${profile}&plot&type=${type}&series=price,volume,change`,
        );
        await source.waitForFunction(
          () => document.body.dataset.ready === "true",
        );
        await source.evaluate(() => {
          const { api, ref } = window["integratedChartReference"];
          api.updateChart({
            type: "rangeChartUpdate",
            chartId: ref.chartId,
            cellRange: { columns: ["sector"] },
          });
        });
        await expect(source.locator(".ag-chart-empty-text")).toBeVisible();
        expect(actual).toEqual(await measure(source, ".ag-chart-empty-text"));
        await source.close();
      }
      await expect(page.getByRole("switch")).toHaveCount(0);
      if (originalLegend)
        await page.mouse.click(
          originalLegend.x + originalLegend.width / 2,
          originalLegend.y + originalLegend.height / 2,
        );
      expect(
        await page.evaluate(() => window["chart"].getModel().series),
      ).toEqual([]);
      expect(await download("empty")).toEqual(before);
      await expect(empty).toBeVisible();
      await page.evaluate(async () => {
        window["chart"].update({ series: ["price", "volume", "change"] });
        await window["chart"].ready;
      });
      await expect(empty).toHaveCount(0);
      await expect(page.getByRole("switch")).toHaveCount(3);
    });
