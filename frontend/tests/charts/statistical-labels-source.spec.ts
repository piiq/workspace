import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";

const source = JSON.parse(
  readFileSync(
    process.env.WORKSPACE_CHART_SOURCE_RANGE_LABELS ??
      new URL("./fixtures/source-statistical-labels.json", import.meta.url),
    "utf8",
  ),
);
for (const name of Object.keys(source))
  test(`statistical labels ${name} match original Workspace`, async ({
    page,
  }) => {
    await page.goto("/tests/charts/renderer.html");
    await page.waitForFunction(() => window["chart"]);
    const actual = await page.evaluate(async (name) => {
      const [type, direction, placement] = name.split("-"),
        chart = window["chart"],
        root = document.getElementById("root")!;
      await chart.ready;
      root.style.cssText = "width:600px;height:400px";
      chart.setData(
        [10, 20, -5, 15, 30].map((price, index) => ({
          sector: index < 3 ? "Alpha" : "Beta",
          price,
        })),
        [
          { field: "sector", chartDataType: "category" },
          { field: "price", cellDataType: "number", chartDataType: "series" },
        ],
      );
      chart.update({ chartType: type, category: "sector", series: ["price"] });
      await chart.ready;
      const model = chart.getModel();
      model.options.direction = direction;
      model.options.series.price.labels = true;
      model.options.series.price.labelPlacement = placement;
      chart.update(model);
      await chart.ready;
      const host = document.querySelector(".workspace-chart-scene") as any,
        scene = host.__scene,
        box = host.getBoundingClientRect(),
        outer = root.getBoundingClientRect(),
        dx = box.x - outer.x,
        dy = box.y - outer.y;
      return {
        plot: { ...scene.plot, x: scene.plot.x + dx, y: scene.plot.y + dy },
        labels: scene.nodes
          .filter((node) => node.kind === "text" && node.font.fontSize === 12)
          .map((node) => ({
            text: node.text,
            x: node.x + dx,
            y: node.y + dy,
            font: {
              ...node.font,
              fontWeight: String(node.font.fontWeight ?? 400),
            },
            align: node.align,
            baseline: node.baseline,
          })),
      };
    }, name);
    expect(actual.plot).toEqual(source[name].plot);
    expect(actual.labels).toHaveLength(source[name].labels.length);
    for (const [index, label] of actual.labels.entries()) {
      const expected = source[name].labels[index];
      expect({
        ...label,
        x: 0,
        y: 0,
        font: {
          ...label.font,
          color: label.font.color === "#ffffff" ? "#fff" : label.font.color,
        },
      }).toEqual({
        ...expected,
        x: 0,
        y: 0,
        font: { ...expected.font, fontStyle: "normal" },
      });
      expect(label.x).toBeCloseTo(expected.x, 6);
      expect(label.y).toBeCloseTo(expected.y, 6);
    }
  });
