import { expect, test } from "@playwright/test";

for (const type of ["groupedColumn", "stackedColumn", "normalizedColumn", "groupedBar", "stackedBar", "normalizedBar", "line", "stackedLine", "normalizedLine", "area", "stackedArea", "normalizedArea", "histogram", "columnLineCombo", "areaColumnCombo", "customCombo"])
  test(`${type} labels preserve native values, anchors and padding`, async ({
    page,
    context,
  }) => {
    test.skip(
      !process.env.WORKSPACE_REFERENCE_URL,
      "Original Workspace reference server required.",
    );
    const source = await context.newPage();
    await source.goto(
      `${process.env.WORKSPACE_REFERENCE_URL}/tests/chart-integrated-reference.html?workspace&plot&type=${type}&series=price,volume,change`,
    );
    await source.waitForFunction(() => document.body.dataset.ready === "true");
    const expected = await source.evaluate(async () => {
      const proxy = window["integratedChartReference"].ref.chart;
      await proxy.updateDelta({
        series: proxy
          .getOptions()
          .series.map((s) => ({ ...s, label: { ...s.label, enabled: true } })),
      });
      await proxy.waitForUpdate();
      return proxy.chart.series.flatMap(
        (s) =>
          s.labelSelection
            ?.nodes()
            .filter((n) => n.visible)
            .map((n) => ({ text: n.text, x: n.x, y: n.y })) ?? [],
      );
    });
    await page.goto("/tests/charts/renderer.html");
    await page.waitForFunction(() => window["chart"]);
    const actual = await page.evaluate(async (type) => {
      const chart = window["chart"],
        root = document.getElementById("root")!;
      root.style.cssText = "width:600px;height:400px";
      chart.setData(
        [
          { sector: "Alpha", price: 10, volume: 100, change: 3 },
          { sector: "Beta", price: -5, volume: 200, change: -2 },
          { sector: "Gamma", price: 20, volume: 300, change: 4 },
        ],
        window["chartColumns"],
      );
      chart.update({
        chartType: type,
        category: "sector",
        series: ["price", "volume", "change"],
      });
      await chart.ready;
      const model = chart.getModel();
      for (const style of Object.values(model.options.series) as any[])
        style.labels = true;
      chart.update(model);
      await chart.ready;
      const el = document.querySelector(".workspace-chart-plot") as any,
        full = el._fullLayout;
      return [...el.querySelectorAll(".workspace-chart-data-labels text")].map(
        (n: any) => ({
          text: n.textContent,
          x: Number(n.getAttribute("x")) - full.xaxis._offset,
          y: Number(n.getAttribute("y")) - full.yaxis._offset,
        }),
      );
    }, type);
    expect(actual).toHaveLength(expected.length);
    for (const [index, label] of actual.entries()) {
      expect(label.text).toBe(expected[index].text);
      expect(label.x).toBeCloseTo(expected[index].x, 5);
      expect(label.y).toBeCloseTo(expected[index].y, 5);
    }
    await source.close();
  });

test("hover crosshairs snap to data and empty updates retain presentation", async ({
  page,
}) => {
  await page.goto("/tests/charts/renderer.html");
  await page.waitForFunction(() => window["chart"]);
  await page.evaluate(async () => {
    const chart = window["chart"];
    await chart.ready;
    const m = chart.getModel();
    m.options.crosshair.label = true;
    chart.update(m);
    await chart.ready;
  });
  const bar = page.locator(".barlayer .trace:first-child .point path").first(),
    box = await bar.boundingBox();
  await page.mouse.move(box!.x + box!.width / 2, box!.y + box!.height / 2);
  await expect(page.getByRole("tooltip")).toBeVisible();
  const result = await page.evaluate(() => {
    const plot = document.querySelector(".workspace-chart-plot") as any,
      canvas = document.querySelector(
        ".workspace-chart-crosshair",
      ) as HTMLCanvasElement,
      ctx = canvas.getContext("2d")!,
      l = plot._fullLayout,
      item = plot.calcdata[0][0],
      x = l.xaxis._offset + Math.floor(l.xaxis.l2p((item.p0 + item.p1) / 2)),
      y = l.yaxis._offset + Math.floor(l.yaxis.l2p(item.s1)),
      dpr = devicePixelRatio;
    return {
      xPaint: ctx
        .getImageData(
          Math.round(x * dpr) - 1,
          Math.round((l.yaxis._offset + 20) * dpr),
          3,
          20,
        )
        .data.some((v) => v > 0),
      yPaint: ctx
        .getImageData(
          Math.round((l.xaxis._offset + 20) * dpr),
          Math.round(y * dpr) - 1,
          20,
          3,
        )
        .data.some((v) => v > 0),
    };
  });
  expect(result).toEqual({ xPaint: true, yPaint: true });
  await page.mouse.move(0, 0);
  const before = await page
    .locator(".workspace-chart-native-legend")
    .boundingBox();
  await page.evaluate(async () => {
    window["chart"].setData([], window["chartColumns"]);
    await window["chart"].ready;
  });
  expect(
    await page.locator(".workspace-chart-native-legend").boundingBox(),
  ).toEqual(before);
  expect(await page.evaluate(() => window["chart"].getData())).toEqual([]);
});

test("custom label formatter, padding and font styles match native chart labels",async({page,context})=>{
  test.skip(!process.env.WORKSPACE_REFERENCE_URL,"Original Workspace reference server required.");
  const source=await context.newPage();
  await source.goto(`${process.env.WORKSPACE_REFERENCE_URL}/tests/chart-integrated-reference.html?workspace&plot&type=groupedColumn&series=price,volume,change`);
  await source.waitForFunction(()=>document.body.dataset.ready==="true");
  const expected=await source.evaluate(async()=>{
    const p=window["integratedChartReference"].ref.chart;
    await p.updateDelta({series:p.getOptions().series.map(s=>({...s,label:{...s.label,enabled:true,padding:3,fontSize:18,fontWeight:"bold",fontStyle:"italic",formatter:({value})=>`(${value})`}}))});await p.waitForUpdate();
    return p.chart.series.flatMap(s=>s.labelSelection.nodes().filter(n=>n.visible).map(n=>({text:n.text,x:n.x,y:n.y,fontSize:n.fontSize,fontStyle:n.fontStyle,fontWeight:n.fontWeight})));
  });
  await page.goto("/tests/charts/renderer.html");await page.waitForFunction(()=>window["chart"]);
  const actual=await page.evaluate(async()=>{
    const chart=window["chart"];document.getElementById("root")!.style.cssText="width:600px;height:400px";
    chart.setData([{sector:"Alpha",price:10,volume:100,change:3},{sector:"Beta",price:-5,volume:200,change:-2},{sector:"Gamma",price:20,volume:300,change:4}],window["chartColumns"]);
    await chart.ready;const m=chart.getModel();for(const s of Object.values(m.options.series) as any[]){s.labels=true;s.labelPadding=3;s.labelFont={...s.labelFont,fontSize:18,fontWeight:"bold",fontStyle:"italic"};s.labelFormatter=({value})=>`(${value})`;}
    chart.update(m);await chart.ready;
    const p=document.querySelector(".workspace-chart-plot") as any;
    return [...p.querySelectorAll(".workspace-chart-data-labels text")].map((n:any)=>({text:n.textContent,x:Number(n.getAttribute("x"))-p._fullLayout.xaxis._offset,y:Number(n.getAttribute("y"))-p._fullLayout.yaxis._offset,fontSize:Number(n.getAttribute("font-size")),fontStyle:n.getAttribute("font-style"),fontWeight:n.getAttribute("font-weight")}));
  });
  expect(actual).toHaveLength(expected.length);
  for(const [index,n]of actual.entries()){
    expect({...n,x:0,y:0}).toEqual({...expected[index],x:0,y:0});expect(n.x).toBeCloseTo(expected[index].x,5);expect(n.y).toBeCloseTo(expected[index].y,5);
  }
  await source.close();
});

test("unsnapped crosshairs track the pointer with hidden tooltips and formatted category labels",async({page})=>{
  await page.goto("/tests/charts/renderer.html");await page.waitForFunction(()=>window["chart"]);
  await page.evaluate(async()=>{
    const chart=window["chart"];await chart.ready;const m=chart.getModel();m.options.tooltip=false;m.options.crosshair={...m.options.crosshair,snap:false,label:true};m.options.axes.y.crosshairLabelRenderer=({value})=>({text:`Value ${Number(value).toFixed(1)}`});chart.update(m);await chart.ready;
    const canvas=document.querySelector(".workspace-chart-crosshair") as any,ctx=canvas.getContext("2d"),fill=ctx.fillText.bind(ctx);canvas.__labels=[];
    ctx.fillText=(text,...args)=>{canvas.__labels.push(String(text));return fill(text,...args);};
  });
  const box=await page.locator(".barlayer .trace:nth-child(2) .point path").first().boundingBox();
  await page.mouse.move(box!.x+box!.width*.3,box!.y+box!.height*.3);
  const before=await page.locator(".workspace-chart-crosshair").evaluate((n:HTMLCanvasElement)=>n.toDataURL());
  await page.mouse.move(box!.x+box!.width*.6,box!.y+box!.height*.6);
  await expect(page.getByRole("tooltip")).toBeHidden();
  const result=await page.locator(".workspace-chart-crosshair").evaluate((n:any)=>({labels:n.__labels,pixels:n.toDataURL()}));
  expect(result.labels).toContain("Alpha");expect(result.labels.some(value=>value.startsWith("Value "))).toBe(true);expect(result.pixels).not.toBe(before);
});
