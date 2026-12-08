import { expect, test } from "@playwright/test";
import { writeFile } from "node:fs/promises";
for (const mode of ["dark", "light"])
  test(`${mode} Zoom toolbar matches original geometry, color and icons`, async ({
    page,
    context,
  }, info) => {
    test.skip(
      !process.env.WORKSPACE_REFERENCE_URL,
      "Original Workspace reference server required.",
    );
    const native = await context.newPage();
    await native.goto(
      `${process.env.WORKSPACE_REFERENCE_URL}/tests/chart-integrated-reference.html?workspace&plot&series=price&data=count20`,
    );
    await native.waitForFunction(() => document.body.dataset.ready === "true");
    if (mode === "light")
      await native.evaluate(async () => {
        const { api, ref } = window["integratedChartReference"];
        api.updateChart({
          type: "rangeChartUpdate",
          chartId: ref.chartId,
          chartThemeName: "openbb-light",
        });
        await ref.chart.waitForUpdate();
      });
    await page.goto("/tests/charts/renderer.html");
    await page.waitForFunction(() => window["chart"]);
    await page.evaluate(async (mode) => {
      const chart = window["chart"];
      await chart.ready;
      document.getElementById("root")!.style.cssText =
        "width:600px;height:400px";
      chart.setData(
        Array.from({ length: 20 }, (_, i) => ({
          sector: String.fromCharCode(65 + i),
          price: (i + 1) * 10,
        })),
        window["chartColumns"],
      );
      chart.update({
        chartType: "groupedColumn",
        series: ["price"],
        chartThemeName: `openbb-${mode}`,
      });
      await chart.ready;
    }, mode);
    for (const target of [native, page]) {
      await target.mouse.move(350, 150);
      await expect
        .poll(() =>
          target
            .getByRole("button", { name: "Zoom out", exact: true })
            .evaluate(
              (button) =>
                getComputedStyle(button.closest("[role=toolbar]")!).opacity,
            ),
        )
        .toBe("0");
      await target.mouse.move(350, 340);
      await expect
        .poll(() =>
          target
            .getByRole("button", { name: "Zoom out", exact: true })
            .evaluate(
              (button) =>
                getComputedStyle(button.closest("[role=toolbar]")!).opacity,
            ),
        )
        .toBe("1");
      await target.mouse.move(350, 150);
      await target
        .getByRole("button", { name: "Zoom out", exact: true })
        .focus();
    }
    const read = async (target: typeof page) =>
      target
        .getByRole("button", { name: "Zoom out", exact: true })
        .evaluate((button) => {
          const root =
              button.closest("[role=toolbar]") ??
              button.closest(".workspace-chart-zoom")!,
            s = getComputedStyle(root);
          return {
            rect: root.getBoundingClientRect().toJSON(),
            style: {
              font: s.font,
              color: s.color,
              background: s.backgroundColor,
              border: s.border,
              borderRadius: s.borderRadius,
              padding: s.padding,
              gap: s.gap,
            },
            html: root.outerHTML,
            buttons: [...root.querySelectorAll("button")].map((b) => {
              const c = getComputedStyle(b);
              return {
                title: b.title,
                rect: b.getBoundingClientRect().toJSON(),
                color: c.color,
                background: c.backgroundColor,
                padding: c.padding,
                border: c.border,
                svg: b.querySelector("svg")?.outerHTML,
                icon: (() => {
                  const el = b.querySelector("span")!,
                    c = getComputedStyle(el);
                  return {
                    mask: c.maskImage,
                    width: c.width,
                    height: c.height,
                    background: c.backgroundColor,
                  };
                })(),
              };
            }),
          };
        });
    const expected = await read(native),
      actual = await read(page);
    await writeFile(
      info.outputPath("zoom-toolbar.json"),
      JSON.stringify({ expected, actual }, null, 2),
    );
    await info.attach("toolbar", {
      path: info.outputPath("zoom-toolbar.json"),
      contentType: "application/json",
    });
    expect(actual.rect).toEqual(expected.rect);
    expect(actual.style).toEqual(expected.style);
    expect(
      actual.buttons.map((b) => ({
        title: b.title,
        rect: b.rect,
        color: b.color,
        background: b.background,
        padding: b.padding,
        border: b.border,
        icon: b.icon,
      })),
    ).toEqual(
      expected.buttons.map((b) => ({
        title: b.title,
        rect: b.rect,
        color: b.color,
        background: b.background,
        padding: b.padding,
        border: b.border,
        icon: b.icon,
      })),
    );
    await native.close();
  });
