import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
const reference = JSON.parse(
  readFileSync(
    process.env.WORKSPACE_CHART_SOURCE_LAYOUTS ??
      new URL("./fixtures/source-specialized-layouts.json", import.meta.url),
    "utf8",
  ),
);

for (const dataset of ["base", "repeated"] as const)
  for (const type of ["pie", "donut"] as const)
    test(`${type} ${dataset} rings, labels and data angles match original Workspace`, async ({
      page,
    }) => {
      await page.goto(
        `/tests/charts/renderer.html${reference.profile === "stock" ? "?profile=stock" : ""}`,
      );
      await page.waitForFunction(() => window["chart"]);
      await page.evaluate(
        async ({ dataset, type }) => {
          const chart = window["chart"];
          document.getElementById("root")!.style.cssText =
            "width:600px;height:400px";
          const rows =
            dataset === "repeated"
              ? [10, 20, -5, 15, 30].map((price, index) => ({
                  sector: index < 3 ? "Alpha" : "Beta",
                  price,
                  volume: (index + 1) * 100,
                  change: index + 1,
                }))
              : [
                  { sector: "Alpha", price: 10, volume: 100, change: 3 },
                  { sector: "Beta", price: -5, volume: 200, change: -2 },
                  { sector: "Gamma", price: 20, volume: 300, change: 4 },
                ];
          chart.setData(rows, [
            {
              field: "sector",
              headerName: "Sector",
              chartDataType: "category",
            },
            ...["price", "volume", "change"].map((field) => ({
              field,
              headerName: field[0].toUpperCase() + field.slice(1),
              chartDataType: "series",
              cellDataType: "number",
            })),
          ]);
          chart.update({
            chartType: type,
            category: "sector",
            series: ["price", "volume", "change"],
          });
          await chart.ready;
        },
        { dataset, type },
      );
      await page.waitForFunction(() => {
        const element = document.querySelector(".workspace-chart-scene") as any,
          scene = element?.__scene,
          box = element?.getBoundingClientRect();
        return (
          scene?.domains?.rings &&
          Math.abs(scene.width - box.width) < 0.1 &&
          Math.abs(scene.height - box.height) < 0.1
        );
      });
      const actual = await page.evaluate(() => {
        const el = document.querySelector(".workspace-chart-scene") as any,
          scene = el.__scene,
          bounds = el.getBoundingClientRect(),
          root = document.getElementById("root")!.getBoundingClientRect(),
          x = bounds.x - root.x,
          y = bounds.y - root.y;
        return {
          plot: { ...scene.plot, x: scene.plot.x + x, y: scene.plot.y + y },
          rings: scene.domains.rings,
          labels: scene.nodes
            .filter((node) => node.kind === "text")
            .map((node) => ({
              text: node.text,
              x: node.x + x,
              y: node.y + y,
              size: node.font.fontSize,
              fill: node.font.color,
            })),
        };
      });
      const native = reference.datasets[dataset][type];
      expect.soft(actual.plot).toEqual(native.plot);
      expect(actual.rings).toHaveLength(native.series.length);
      for (const [index, ring] of actual.rings.entries()) {
        const source = native.series[index];
        expect
          .soft(ring.inner, `${type} ring${index} inner`)
          .toBeCloseTo(source.nodes[0].innerRadius, 4);
        expect
          .soft(ring.outer, `${type} ring${index} outer`)
          .toBeCloseTo(source.nodes[0].outerRadius, 4);
        for (const [point, slice] of ring.slices.entries()) {
          expect
            .soft(slice.start)
            .toBeCloseTo(source.nodes[point].startAngle, 8);
          expect.soft(slice.end).toBeCloseTo(source.nodes[point].endAngle, 8);
        }
      }
      const labels = native.labels.filter(
        (label) =>
          (reference.profile === "stock"
            ? label.y < native.plot.y + native.plot.height + 20
            : label.fontSize !== "11px") && !/^\d+ \/ \d+$/.test(label.text),
      );
      expect.soft(actual.labels).toHaveLength(labels.length);
      for (const [index, label] of actual.labels.entries()) {
        const source = labels[index];
        expect.soft(label.text).toBe(source?.text);
        expect.soft(label.fill).toBe(source?.fill);
        expect.soft(label.size).toBe(parseFloat(source?.fontSize));
        expect.soft(label.x).toBeCloseTo(source?.x, 4);
        expect.soft(label.y).toBeCloseTo(source?.y, 4);
      }
    });

test("pie callout and sector settings independently change painted labels, lines, legend actions and SVG export", async ({
  page,
}, info) => {
  await page.goto("/tests/charts/renderer.html");
  await page.waitForFunction(() => window["chart"]);
  await page.evaluate(async () => {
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
    const model = chart.getModel(),
      style = model.options.series.price;
    chart.update({
      options: {
        ...model.options,
        series: {
          ...model.options.series,
          price: {
            ...style,
            calloutFont: { ...style.labelFont, fontSize: 18, color: "#1155ff" },
            sectorFont: { ...style.labelFont, fontSize: 8, color: "#ee1122" },
            sectorPosition: 0.8,
            calloutLength: 25,
            calloutOffset: 8,
            calloutStrokeWidth: 4,
            calloutStrokeColor: "#bada55",
          },
        },
      },
    });
    await chart.ready;
  });
  const painted = await page.evaluate(() => {
    const scene = (document.querySelector(".workspace-chart-scene") as any)
      .__scene;
    return {
      labels: scene.nodes
        .filter((node) => node.kind === "text")
        .map((node) => ({
          text: node.text,
          size: node.font.fontSize,
          color: node.font.color,
        })),
      lines: scene.nodes
        .filter(
          (node) => node.kind === "path" && node.paint.stroke === "#bada55",
        )
        .map((node) => {
          const path = document.createElementNS(
            "http://www.w3.org/2000/svg",
            "path",
          );
          path.setAttribute("d", node.d);
          return {
            width: node.paint.strokeWidth,
            length: path.getTotalLength(),
          };
        }),
    };
  });
  expect(painted.labels).toContainEqual({
    text: "Alpha",
    size: 18,
    color: "#1155ff",
  });
  expect(painted.labels).toContainEqual({
    text: "10",
    size: 8,
    color: "#ee1122",
  });
  expect(painted.lines).toHaveLength(2);
  for (const line of painted.lines) {
    expect(line.width).toBe(4);
    expect(line.length).toBeCloseTo(25, 3);
  }
  const downloading = page.waitForEvent("download");
  await page.evaluate(() => window["chart"].export("svg", "styled-pie"));
  const file = await downloading,
    path = info.outputPath("styled-pie.svg");
  await file.saveAs(path);
  const svg = await readFile(path, "utf8");
  expect(svg).toContain('font-size="18"');
  expect(svg).toContain('stroke="#bada55"');
  await page
    .getByRole("switch", { name: "Alpha, Legend item 1 of 3", exact: true })
    .click();
  await expect(
    page.getByRole("switch", {
      name: "Alpha, Legend item 1 of 3",
      exact: true,
    }),
  ).not.toBeChecked();
  await expect
    .poll(() =>
      page.evaluate(() =>
        (
          document.querySelector(".workspace-chart-scene") as any
        ).__scene.marks.map((mark) => mark.row.sector),
      ),
    )
    .toEqual(["Gamma"]);
});
