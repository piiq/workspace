import { expect, test } from "@playwright/test";

for (const type of ["number", "time"] as const)
  test(`continuous ${type} range-area category axes match native domains and point spacing`, async ({
    page,
    context,
  }) => {
    test.skip(
      !process.env.WORKSPACE_REFERENCE_URL,
      "An original Workspace reference server is required.",
    );
    const source = await context.newPage();
    const values =
      type === "number"
        ? [1, 10, 20]
        : [Date.UTC(2026, 0, 1), Date.UTC(2026, 0, 10), Date.UTC(2026, 1, 1)];
    const rows = values.map((sector, i) => ({
      sector,
      price: [10, -5, 20][i],
      volume: (i + 1) * 100,
      change: [3, -2, 4][i],
    }));
    await source.goto(
      `${process.env.WORKSPACE_REFERENCE_URL}/tests/chart-integrated-reference.html?workspace&plot&type=rangeArea&series=price,volume,change`,
    );
    await source.waitForFunction(() => document.body.dataset.ready === "true");
    const expected = await source.evaluate(
      async ({ rows, type }) => {
        const { api, ref } = window["integratedChartReference"],
          proxy = ref.chart;
        api.setGridOption("rowData", rows);
        await new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(resolve)),
        );
        await proxy.waitForUpdate();
        const options = proxy.getOptions();
        await proxy.updateDelta({
          axes: options.axes.map((axis) =>
            axis.position === "bottom"
              ? {
                  ...axis,
                  type,
                  label: {
                    ...axis.label,
                    format: type === "time" ? "%d %B %Y" : undefined,
                  },
                }
              : axis,
          ),
        });
        await proxy.waitForUpdate();
        const chart = proxy.chart;
        return {
          plot: { ...chart.seriesRect },
          domain: chart.axes
            .find((axis) => axis.position === "bottom")
            .scale.domain.map(Number),
          positions: chart.series[0].contextNodeData.nodeData
            .filter((_, i) => i % 2 === 0)
            .map((node) => node.point.x),
        };
      },
      { rows, type },
    );
    await page.goto("/tests/charts/renderer.html");
    await page.waitForFunction(() => window["chart"]);
    const actual = await page.evaluate(
      async ({ rows, type }) => {
        const { chart } = window as any;
        document.getElementById("root")!.style.cssText =
          "width:600px;height:400px";
        chart.setData(rows, window["chartColumns"]);
        chart.update({
          chartType: "rangeArea",
          category: "sector",
          series: ["price", "volume", "change"],
        });
        await chart.ready;
        const model = chart.getModel();
        chart.update({
          options: {
            ...model.options,
            axes: {
              ...model.options.axes,
              x: {
                ...model.options.axes.x,
                type,
                format: type === "time" ? "%d %B %Y" : undefined,
              },
            },
          },
        });
        await chart.ready;
        await new Promise((resolve) => requestAnimationFrame(resolve));
        await chart.ready;
        const element = document.querySelector(".workspace-chart-scene") as any,
          scene = element.__scene,
          bounds = element.getBoundingClientRect(),
          root = document.getElementById("root")!.getBoundingClientRect(),
          path = "/src/lib/charts/scene-axes.ts",
          { cartesianLayout } = await import(path),
          blank = {
            ...scene,
            plot: { x: 20, y: 20, width: 560, height: 327 },
            nodes: [],
            marks: [],
          },
          layout = cartesianLayout(
            blank,
            chart.getModel(),
            rows.map((row) => String(row.sector)),
            rows.flatMap((row) => [row.price, row.volume, row.change]),
            true,
            rows.map((row) => row.sector),
          );
        return {
          plot: {
            ...scene.plot,
            x: scene.plot.x + bounds.x - root.x,
            y: scene.plot.y + bounds.y - root.y,
          },
          domain: scene.domains.x,
          positions: rows.map((_, i) => layout.center(i) - layout.p.x),
        };
      },
      { rows, type },
    );
    expect(actual.plot).toEqual(expected.plot);
    expect(actual.domain).toEqual(expected.domain);
    for (const [index, position] of actual.positions.entries())
      expect(position).toBeCloseTo(expected.positions[index], 6);
    await source.close();
  });

for (const count of [3,12])
  test(`automatic category rotation follows original collision behavior for ${count} labels`,async({page,context})=>{
    test.skip(!process.env.WORKSPACE_REFERENCE_URL,"Original Workspace reference server required.");
    const source=await context.newPage(),rows=Array.from({length:count},(_,i)=>({sector:`Category ${i} very long label`,price:10+i}));
    await source.goto(`${process.env.WORKSPACE_REFERENCE_URL}/tests/chart-integrated-reference.html?workspace&plot&type=rangeArea&series=price`);
    await source.waitForFunction(()=>document.body.dataset.ready==="true");
    const expected=await source.evaluate(async(rows)=>{
      const {api,ref}=window["integratedChartReference"];api.setGridOption("rowData",rows);
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));await ref.chart.waitForUpdate();
      const proxy=ref.chart;await proxy.updateDelta({axes:proxy.getOptions().axes.map(a=>a.position==="bottom"?{...a,label:{...a.label,rotation:undefined,autoRotate:true}}:a)});await proxy.waitForUpdate();
      const axis=proxy.chart.axes.find(a=>a.position==="bottom");
      return {plot:{...proxy.chart.seriesRect},rotation:axis.tickLabelGroupSelection.nodes()[0].rotation};
    },rows);
    await page.goto("/tests/charts/renderer.html");await page.waitForFunction(()=>window["chart"]);
    const actual=await page.evaluate(async(rows)=>{
      const chart=window["chart"];document.getElementById("root")!.style.cssText="width:600px;height:400px";
      chart.setData(rows,window["chartColumns"]);chart.update({chartType:"rangeArea",category:"sector",series:["price"]});await chart.ready;
      const model=chart.getModel();model.options.axes.x.autoRotate=true;model.options.axes.x.rotationExplicit=false;chart.update(model);await chart.ready;
      const host=document.querySelector(".workspace-chart-scene") as any,scene=host.__scene;
      return {plot:scene.plot,rotation:scene.nodes.find(n=>n.kind==="text"&&n.text==="Category 0 very long label").rotation??0};
    },rows);
    expect(actual.plot).toEqual(expected.plot);
    expect((actual.rotation+360)%360).toBeCloseTo((expected.rotation*180/Math.PI+360)%360,6);
    await source.close();
  });
