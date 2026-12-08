import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";

const source = JSON.parse(
  readFileSync(
    process.env.WORKSPACE_CHART_SOURCE_POLAR_TITLES ??
      new URL("./fixtures/source-polar-titles.json", import.meta.url),
    "utf8",
  ),
);
for (const type of Object.keys(source))
  for (const size of ["default", "20"])
    test(`polar ${type} title ${size} matches original caption and plot`, async ({
      page,
    }) => {
      await page.goto("/tests/charts/renderer.html");
      await page.waitForFunction(() => window["chart"]);
      const actual = await page.evaluate(
        async ({ type, size }) => {
          const chart = window["chart"],
            root = document.getElementById("root")!;
          await chart.ready;
          root.style.cssText = "width:600px;height:400px";
          chart.setData([
            { sector: "Alpha", price: 10, volume: 100, change: 3 },
            { sector: "Beta", price: -5, volume: 200, change: -2 },
            { sector: "Gamma", price: 20, volume: 300, change: 4 },
          ]);
          chart.update({
            chartType: type,
            category: "sector",
            series: ["price", "volume", "change"],
          });
          await chart.ready;
          const model = chart.getModel();
          model.options.polarTitle = {
            enabled: true,
            text: "Polar witness",
            spacing: 25,
            font: { ...model.options.axes.y.titleFont, fontSize: 13 },
          };
          if (size !== "default")
            model.options.polarTitle.font.fontSize = Number(size);
          chart.update(model);
          await chart.ready;
          const host = document.querySelector(".workspace-chart-scene") as any,
            scene = host.__scene,
            box = host.getBoundingClientRect(),
            outer = root.getBoundingClientRect(),
            dx = box.x - outer.x,
            dy = box.y - outer.y,
            label = scene.nodes.find(
              (node) => node.kind === "text" && node.text === "Polar witness",
            );
          return {
            plot: { ...scene.plot, x: scene.plot.x + dx, y: scene.plot.y + dy },
            label: {
              x: label.x + dx,
              y: label.y + dy,
              rotation: label.rotation,
              font: {
                fontFamily: label.font.fontFamily,
                fontSize: label.font.fontSize,
                fontWeight: String(label.font.fontWeight ?? 400),
                color:
                  label.font.color === "#ffffff" ? "#fff" : label.font.color,
              },
            },
          };
        },
        { type, size },
      );
      const expected = source[type][size],
        label = expected.labels.find((label) => label.text === "Polar witness");
      expect(actual.plot).toEqual(expected.plot);
      expect(actual.label.font).toEqual(label.font);
      expect(actual.label.rotation).toBe(label.rotation);
      expect(actual.label.x).toBeCloseTo(label.x, 6);
      expect(actual.label.y).toBeCloseTo(label.y, 5);
    });
