import { expect, test } from "@playwright/test";
const ready = async (page: any, remote = false) => {
  const errors: string[] = [];
  page.on("pageerror", (error: Error) => errors.push(error.message));
  await page.goto(`/tests/table/renderer.html${remote ? "?remote" : ""}`);
  await page.waitForFunction(() => window["table"]?.engine?.total === 10000);
  await expect(page.locator(".grid-cell").first()).toBeVisible();
  return errors;
};
test("Destroying a table during rendering stops reads before worker disposal", async ({
  page,
}) => {
  const errors = await ready(page);
  const result = await page.evaluate(async () => {
    const table = window["table"];
    let release!: () => void;
    let started!: () => void;
    const rendering = new Promise<void>((resolve) => {
      started = resolve;
    });
    const resume = new Promise<void>((resolve) => {
      release = resolve;
    });
    let readsAfterDestroy = 0;
    const read = table.engine.visibleData.bind(table.engine);
    table.engine.visibleData = (...args) => {
      if (table.destroyed) {
        readsAfterDestroy++;
        throw new Error("Read after table destruction");
      }
      return read(...args);
    };
    table.grid.render = async () => {
      started();
      await resume;
    };
    const work = table.change().then(
      () => null,
      (error) => error.message,
    );
    await rendering;
    table.destroy();
    await table.engine.operations;
    release();
    return { error: await work, readsAfterDestroy };
  });
  expect(result).toEqual({ error: null, readsAfterDestroy: 0 });
  expect(errors).toEqual([]);
});
test("Perspective sorts, filters, preserves column state and edits without removing rows", async ({
  page,
}) => {
  const errors = await ready(page);
  expect(await page.evaluate(() => window["table"].engine.table.get_index())).toBe(
    "__psp_id__",
  );
  await page.evaluate(() =>
    window["table"].setFilterModel({
      price: { filterType: "number", type: "greaterThan", filter: 9990 },
    }),
  );
  await expect
    .poll(() => page.evaluate(() => window["table"].getDisplayedRowCount()))
    .toBe(10);
  await page.evaluate(() =>
    window["table"].applyColumnState({
      state: [{ colId: "price", sort: "desc", pinned: "left", width: 210 }],
      applyOrder: true,
    }),
  );
  await expect(page.locator('.grid-cell[data-row="0"]').first()).toContainText(
    "9,999.25",
  );
  await expect
    .poll(() =>
      page.evaluate(() =>
        window["table"].getColumnState().find((column) => column.colId === "price"),
      ),
    )
    .toMatchObject({ pinned: "left", sort: "desc", width: 210 });
  await page.evaluate(() => window["table"].setFilterModel(null));
  await expect
    .poll(() => page.evaluate(() => window["table"].getDisplayedRowCount()))
    .toBe(10000);
  const row = page.locator(".grid-row").first();
  const original = await row.elementHandle();
  await page.evaluate(async () => {
    window["table"].applyTransactionAsync({
      update: [{ ...window["table"].engine.rows[0], price: 42 }],
    });
    await window["table"].flushAsyncTransactions();
  });
  expect(await original!.evaluate((element) => element.isConnected)).toBe(true);
  expect(errors).toEqual([]);
});
test("Grouping and pivot use Perspective and restore saved fields", async ({
  page,
}) => {
  const errors = await ready(page);
  await page.evaluate(() =>
    window["table"].applyColumnState({
      state: [
        { colId: "sector", rowGroup: true, rowGroupIndex: 0 },
        { colId: "price", aggFunc: "sum" },
      ],
    }),
  );
  await expect
    .poll(() => page.evaluate(() => window["table"].getDisplayedRowCount()))
    .toBe(3);
  await page.evaluate(() =>
    window["table"].getDisplayedRowAtIndex(0).setExpanded(true),
  );
  await expect
    .poll(() => page.evaluate(() => window["table"].getDisplayedRowCount()))
    .toBeGreaterThan(3000);
  await page.evaluate(() => {
    window["table"].setGridOption("pivotMode", true);
    window["table"].applyColumnState({
      state: [
        { colId: "sector", pivot: true, rowGroup: false },
        { colId: "price", aggFunc: "sum" },
      ],
    });
  });
  await expect
    .poll(() => page.evaluate(() => window["table"].getAllDisplayedColumns().length))
    .toBe(3);
  expect(await page.evaluate(() => window["table"].getState().pivot)).toEqual({
    pivotMode: true,
    pivotColIds: ["sector"],
  });
  expect(errors).toEqual([]);
});
test("Remote table requests real row windows, filters and expanded groups", async ({
  page,
}) => {
  const errors = await ready(page, true);
  await page.evaluate(() => {
    const viewport = document.querySelector(".grid-scroll")!;
    viewport.scrollTop = 9500 * 32;
    viewport.dispatchEvent(new Event("scroll"));
  });
  await expect
    .poll(() =>
      page.evaluate(() =>
        window["requests"].some((request) => request.startRow >= 9400),
      ),
    )
    .toBe(true);
  await page.evaluate(() =>
    window["table"].setFilterModel({
      price: { filterType: "number", type: "greaterThan", filter: 9990 },
    }),
  );
  await expect
    .poll(() => page.evaluate(() => window["table"].getDisplayedRowCount()))
    .toBe(10);
  await page.evaluate(() => {
    window["table"].setFilterModel(null);
    window["table"].applyColumnState({
      state: [
        { colId: "sector", rowGroup: true },
        { colId: "price", aggFunc: "sum" },
      ],
    });
  });
  await expect
    .poll(() => page.evaluate(() => window["table"].getDisplayedRowCount()))
    .toBe(3);
  await page.evaluate(() =>
    window["table"].getDisplayedRowAtIndex(0).setExpanded(true),
  );
  await expect
    .poll(() =>
      page.evaluate(() =>
        window["requests"].some((request) => request.groupKeys[0] === "Technology"),
      ),
    )
    .toBe(true);
  expect(errors).toEqual([]);
});

test("Million-row remote counts keep bounded blocks and DOM on far scroll", async ({
  page,
}) => {
  await page.goto("/tests/table/renderer.html?remote&million");
  await page.waitForFunction(() => window["table"]?.engine?.total === 1000000);
  await page.evaluate(() => window["table"].whenReady());
  await page.evaluate(() => window["table"].ensureIndexVisible(999000, "top"));
  await expect
    .poll(() =>
      page.evaluate(() =>
        window["requests"].some((request) => request.startRow >= 998900),
      ),
    )
    .toBe(true);
  await expect(
    page.locator(".grid-cell").filter({ hasText: "SYM999000" }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => window["table"].getDisplayedRowAtIndex(999000)?.data?.symbol,
    ),
  ).toBe("SYM999000");
  expect(await page.locator(".grid-row").count()).toBeLessThan(60);
  expect(await page.evaluate(() => window["table"].engine.rows.length)).toBeLessThan(
    1000,
  );
  expect(await page.evaluate(() => window["requests"].length)).toBeLessThan(10);
});
test("Remote block limits evict distant rows, reload them on return and retain the focused row", async ({
  page,
}) => {
  await page.goto("/tests/table/renderer.html?remote&million");
  await page.waitForFunction(() => window["table"]?.engine?.total === 1000000);
  await page.evaluate(async () => {
    const table = window["table"];
    await table.whenReady();
    await table.updateGridOptions({ maxBlocksInCache: 2 });
    for (const index of [1000, 5000, 10000, 20000, 50000, 90000]) {
      await table.ensureIndexVisible(index, "top");
      if (table.engine.rows.length > 200)
        throw new Error(`The remote cache retained ${table.engine.rows.length} rows.`);
    }
  });
  expect(
    await page.evaluate(() => window["table"].getDisplayedRowAtIndex(0)),
  ).toBeUndefined();
  expect(
    await page.evaluate(() => window["table"].engine.table.size()),
  ).toBeLessThanOrEqual(200);
  const before = await page.evaluate(
    () => window["requests"].filter((request) => request.startRow === 0).length,
  );
  await page.evaluate(() => window["table"].ensureIndexVisible(0, "top"));
  await expect(page.locator('.grid-cell[data-row="0"][data-col="0"]')).toHaveText(
    "SYM0",
  );
  expect(
    await page.evaluate(
      () => window["requests"].filter((request) => request.startRow === 0).length,
    ),
  ).toBeGreaterThan(before);
  await page.locator('.grid-cell[data-row="0"][data-col="0"]').click();
  await page.evaluate(async () => {
    const table = window["table"];
    table.clearCellSelection();
    await table.ensureIndexVisible(50000, "top");
  });
  expect(
    await page.evaluate(() => window["table"].getDisplayedRowAtIndex(0)?.data?.symbol),
  ).toBe("SYM0");
  expect(
    await page.evaluate(() => window["table"].engine.rows.length),
  ).toBeLessThanOrEqual(201);
});

test("Remote block eviction preserves expanded groups while their child blocks reload", async ({
  page,
}) => {
  await ready(page, true);
  await page.evaluate(async () => {
    const table = window["table"];
    await table.updateGridOptions({ maxBlocksInCache: 1 });
    table.applyColumnState({
      state: [
        { colId: "sector", rowGroup: true },
        { colId: "price", aggFunc: "sum" },
      ],
    });
    await table.whenReady();
    table.getDisplayedRowAtIndex(0).setExpanded(true);
  });
  await expect
    .poll(() => page.evaluate(() => window["table"].getDisplayedRowCount()))
    .toBe(3337);
  await page.evaluate(() => window["table"].ensureIndexVisible(2000, "top"));
  expect(
    await page.evaluate(() => ({
      sector: window["table"].getDisplayedRowAtIndex(0)?.data?.sector,
      expanded: window["table"].getDisplayedRowAtIndex(0)?.expanded,
      child: window["table"].getDisplayedRowAtIndex(1)?.data,
    })),
  ).toEqual({ sector: "Technology", expanded: true, child: undefined });
  const before = await page.evaluate(
    () =>
      window["requests"].filter(
        (request) => request.groupKeys[0] === "Technology" && request.startRow === 0,
      ).length,
  );
  await page.evaluate(() => window["table"].ensureIndexVisible(0, "top"));
  expect(
    await page.evaluate(() => window["table"].getDisplayedRowAtIndex(1)?.data?.symbol),
  ).toBe("SYM0");
  expect(
    await page.evaluate(
      () =>
        window["requests"].filter(
          (request) => request.groupKeys[0] === "Technology" && request.startRow === 0,
        ).length,
    ),
  ).toBeGreaterThan(before);
  expect(
    await page.evaluate(() => window["table"].engine.table.size()),
  ).toBeLessThanOrEqual(203);
});

test("Formula values, copy, CSV and XLSX honor visible columns and formatters", async ({
  page,
}, testInfo) => {
  await ready(page);
  await page.evaluate(async () => {
    const table = window["table"];
    table.updateGridOptions({
      rowData: [
        { symbol: "A", price: 2 },
        { symbol: "B", price: 3 },
      ],
      columnDefs: [
        { field: "symbol", headerName: "Label" },
        {
          field: "price",
          headerName: "Value",
          cellDataType: "number",
          valueFormatter: ({ value }) => `USD ${Number(value).toFixed(2)}`,
        },
        {
          field: "formula_double",
          headerName: "Double",
          cellDataType: "number",
          valueGetter: 'try { return getValue("price") * 2 } catch { return null; }',
          formulaTokens: [
            { type: "column", value: "price" },
            { type: "operator", value: "*" },
            { type: "number", value: "2" },
          ],
        },
      ],
    });
    await table.flushAsyncTransactions();
  });
  await expect
    .poll(() => page.evaluate(() => window["table"].getDisplayedRowCount()))
    .toBe(2);
  await expect(page.locator(".grid-row").first()).toContainText("4");
  const csv = await page.evaluate(() => window["table"].getDataAsCsv());
  expect(csv).toContain('"Label","Value","Double"');
  expect(csv).toContain('"A","USD 2.00","4"');
  expect(
    await page.evaluate(async () => {
      const table = window["table"];
      table.addCellRange({
        rowStartIndex: 0,
        rowEndIndex: 0,
        columns: ["symbol", "price", "formula_double"],
      });
      const original = navigator.clipboard.writeText.bind(navigator.clipboard);
      let copied = "";
      navigator.clipboard.writeText = async (value) => {
        copied = value;
      };
      try {
        await table.grid.copy();
        return copied;
      } finally {
        navigator.clipboard.writeText = original;
      }
    }),
  ).toBe("A\tUSD 2.00\t4");
  const waiting = page.waitForEvent("download");
  await page.evaluate(() =>
    window["table"].exportDataAsExcel({ fileName: "table.xlsx" }),
  );
  const downloaded = await waiting,
    path = testInfo.outputPath("table.xlsx");
  await downloaded.saveAs(path);
  const { default: ExcelJS } = await import("exceljs"),
    book = new ExcelJS.Workbook();
  await book.xlsx.readFile(path!);
  const sheet = book.worksheets[0];
  expect(sheet.getRow(1).values).toEqual([, "Label", "Value", "Double"]);
  expect(sheet.getRow(2).values).toEqual([, "A", "USD 2.00", 4]);
});

test("Manual column definitions inherit Set filters and export raw values without a formatter", async ({
  page,
}) => {
  await ready(page);
  await page.evaluate(async () => {
    await window["table"].updateGridOptions({
      rowData: [
        { title: null, content: { value: 0 } },
        { title: "", content: undefined },
      ],
      columnDefs: [
        { field: "title", headerName: "Title", flex: 1 },
        { field: "content", headerName: "Content", flex: 1 },
      ],
    });
  });
  await page.getByRole("button", { name: "Title column menu", exact: true }).click();
  await page.getByRole("tab", { name: "filter", exact: true }).click();
  await expect(
    page.getByRole("listbox", { name: "Filter values", exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Apply", exact: true })).toBeVisible();
  expect(await page.evaluate(() => window["table"].getDataAsCsv())).toBe(
    '"Title","Content"\r\n"","[object Object]"\r\n"",""',
  );
});

test("Pivot exports preserve header bands, merged cells, row outlines and numeric values", async ({
  page,
}, testInfo) => {
  await ready(page);
  await page.evaluate(async () => {
    const table = window["table"];
    await table.updateGridOptions({
      rowData: [
        { sector: "Technology", region: "US", price: 2, quantity: 20 },
        { sector: "Technology", region: "EU", price: 3, quantity: 30 },
        { sector: "Energy", region: "US", price: 4, quantity: 40 },
      ],
      columnDefs: [
        { field: "sector", headerName: "Sector", enableRowGroup: true },
        { field: "region", headerName: "Region", enablePivot: true },
        { field: "price", headerName: "Price", enableValue: true },
        { field: "quantity", headerName: "Quantity", enableValue: true },
      ],
      pivotMode: true,
    });
    table.applyColumnState({
      state: [
        { colId: "sector", rowGroup: true },
        { colId: "region", pivot: true },
        { colId: "price", aggFunc: "sum" },
        { colId: "quantity", aggFunc: "sum" },
      ],
    });
    await table.whenReady();
  });
  const csv = await page.evaluate(() => window["table"].getDataAsCsv());
  expect(csv.split("\r\n")[0]).toBe('"","EU","","US",""');
  expect(csv.split("\r\n")[1]).toContain(
    '"sum(Price)","sum(Quantity)","sum(Price)","sum(Quantity)"',
  );
  expect(csv).toContain("Technology");
  const waiting = page.waitForEvent("download");
  await page.evaluate(() => window["table"].exportDataAsExcel());
  const downloaded = await waiting,
    path = testInfo.outputPath("pivot.xlsx");
  await downloaded.saveAs(path);
  const { default: ExcelJS } = await import("exceljs"),
    book = new ExcelJS.Workbook();
  await book.xlsx.readFile(path);
  const sheet = book.worksheets[0];
  expect(sheet.model.merges).toEqual(["B1:C1", "D1:E1"]);
  expect(sheet.rowCount).toBe(4);
  expect(sheet.getCell("D3").value).toBe(2);
  expect(sheet.getCell("E3").value).toBe(20);
  expect(sheet.getCell("B3").value).toBe(3);
  expect(sheet.getRow(3).outlineLevel).toBe(0);
  expect(sheet.getColumn(2).width).toBeGreaterThan(0);
});

test("Header filters, column visibility and editable keyboard lifecycle work through UI", async ({
  page,
}) => {
  const errors = await ready(page);
  await page.getByRole("button", { name: "Price column menu", exact: true }).click();
  await page.getByRole("tab", { name: "filter", exact: true }).click();
  await page.getByLabel("Filter Value", { exact: true }).first().fill("9999.25");
  await page.getByRole("button", { name: "Apply", exact: true }).click();
  await expect
    .poll(() => page.evaluate(() => window["table"].getDisplayedRowCount()))
    .toBe(1);
  await page.evaluate(() => window["table"].setFilterModel(null));
  await expect
    .poll(() => page.evaluate(() => window["table"].getDisplayedRowCount()))
    .toBe(10000);
  await page.getByRole("button", { name: "Columns", exact: true }).click();
  const symbolToggle = page
    .locator(".native-column-list")
    .getByRole("checkbox", { name: "Symbol visibility", exact: true });
  await symbolToggle.uncheck();
  await expect(
    page.getByRole("columnheader", { name: "Symbol", exact: true }),
  ).toHaveCount(0);
  await symbolToggle.check();
  await expect(
    page.getByRole("columnheader", { name: "Symbol", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Columns", exact: true }).click();
  const price = page.locator('.grid-cell[data-row="0"][data-col="2"]');
  await price.dblclick();
  const editor = page.getByRole("spinbutton", { name: "Edit Price" });
  await editor.fill("123.5");
  await editor.press("Enter");
  await expect(editor).toHaveCount(0);
  await expect(price).toContainText("123.5");
  await price.dblclick();
  await page.getByRole("spinbutton", { name: "Edit Price" }).fill("987");
  await page.getByRole("spinbutton", { name: "Edit Price" }).press("Escape");
  await expect(editor).toHaveCount(0);
  await expect(price).toContainText("123.5");
  expect(await page.evaluate(() => window["table"].engine.rows.length)).toBe(10000);
  expect(errors).toEqual([]);
});

test("Data transactions retain active sidebar search, tools, row-group panel and pager", async ({
  page,
}) => {
  await ready(page);
  await page.getByRole("button", { name: "Columns", exact: true }).click();
  const search = page.getByRole("textbox", { name: "Filter Columns Input" });
  await search.fill("Pri");
  await search.focus();
  const input = await search.elementHandle(),
    tools = await page
      .getByRole("button", { name: "Columns", exact: true })
      .elementHandle(),
    group = await page.locator(".native-row-group-panel").elementHandle();
  await page.evaluate(async () => {
    window["table"].applyTransactionAsync({
      update: [{ ...window["table"].engine.rows[0], price: 1234 }],
    });
    await window["table"].flushAsyncTransactions();
  });
  expect(
    await input!.evaluate(
      (element) => element.isConnected && document.activeElement === element,
    ),
  ).toBe(true);
  await expect(search).toHaveValue("Pri");
  expect(await tools!.evaluate((element) => element.isConnected)).toBe(true);
  expect(await group!.evaluate((element) => element.isConnected)).toBe(true);
  await page.getByRole("button", { name: "Columns", exact: true }).click();
  await page.evaluate(() =>
    window["table"].updateGridOptions({
      pagination: true,
      paginationPageSize: 100,
    }),
  );
  await expect(page.locator(".table-pagination")).toBeVisible();
  const pager = await page.locator(".table-pagination").elementHandle(),
    picker = await page
      .locator(".table-pagination")
      .getByRole("combobox")
      .elementHandle();
  await page.evaluate(async () => {
    window["table"].applyTransactionAsync({
      update: [{ ...window["table"].engine.rows[1], price: 4321 }],
    });
    await window["table"].flushAsyncTransactions();
  });
  expect(await pager!.evaluate((element) => element.isConnected)).toBe(true);
  expect(await picker!.evaluate((element) => element.isConnected)).toBe(true);
});
test("Readiness exposes visible source nodes and state events describe actual changes", async ({
  page,
}) => {
  await ready(page);
  expect(
    await page.evaluate(async () => {
      const table = window["table"];
      await table.whenReady();
      const nodes: any[] = [];
      table.forEachNode((node) => {
        if (node.displayed) nodes.push(node.data);
      });
      return nodes[0]?.symbol;
    }),
  ).toBe("SYM0");
  const events = await page.evaluate(async () => {
    const table = window["table"],
      events: string[] = [];
    const off = table.subscribe((event) => events.push(event.type));
    table.applyTransactionAsync({ update: [] });
    await table.flushAsyncTransactions();
    off();
    return events;
  });
  expect(events).not.toContain("columnPivotModeChanged");
  expect(events).not.toContain("filterChanged");
  expect(events).not.toContain("columnRowGroupChanged");
  await page.evaluate(() =>
    window["table"].updateGridOptions({
      columnDefs: window["table"]
        .getColumnDefs()
        .map((column) =>
          column.field === "active" ? { ...column, editable: false } : column,
        ),
    }),
  );
  await expect(
    page.locator('.grid-cell[data-row="0"][data-col="3"] input[type=checkbox]'),
  ).toBeDisabled();
});

for (const remote of [false, true])
  test(`Saved ${remote ? "server" : "client"} grouping IDs restore expansion, generated-column widths and pinning`, async ({
    page,
  }) => {
    await ready(page, remote);
    const groupId = remote ? "0" : "row-group-sector-Technology",
      columnId = remote ? "ag-Grid-AutoColumn-sector" : "ag-Grid-AutoColumn";
    await page.evaluate(
      async ({ groupId, columnId }) => {
        const table = window["table"];
        await table.updateGridOptions({
          initialState: {
            rowGroup: { groupColIds: ["sector"] },
            aggregation: {
              aggregationModel: [{ colId: "price", aggFunc: "sum" }],
            },
            rowGroupExpansion: { expandedRowGroupIds: [groupId] },
            columnSizing: {
              columnSizingModel: [{ colId: columnId, width: 260 }],
            },
            columnPinning: { leftColIds: [columnId], rightColIds: [] },
          },
        });
        await table.whenReady();
      },
      { groupId, columnId },
    );
    expect(await page.evaluate(() => window["table"].getDisplayedRowCount())).toBe(
      3337,
    );
    expect(
      await page.evaluate((id) => window["table"].getRowNode(id)?.expanded, groupId),
    ).toBe(true);
    expect(
      await page.evaluate(
        (id) => window["table"].getColumn(id)?.getActualWidth(),
        columnId,
      ),
    ).toBe(260);
    expect(
      await page.evaluate((id) => window["table"].getColumn(id)?.getPinned(), columnId),
    ).toBe("left");
    expect(
      await page.evaluate(
        () => window["table"].getDisplayedRowAtIndex(1)?.data?.symbol,
      ),
    ).toBe("SYM0");
    expect(
      await page.evaluate(
        () => window["table"].getState().rowGroupExpansion.expandedRowGroupIds,
      ),
    ).toContain(groupId);
  });

test("Failed model work rejects readiness and snapshots, then a valid datasource recovers", async ({
  page,
}) => {
  await ready(page, true);
  const result = await page.evaluate(async () => {
    const table = window["table"],
      original = table.getGridOption("serverSideDatasource");
    let update = false,
      ready = false,
      snapshot = false,
      transactions = false,
      serverTransactions = false;
    try {
      await table.updateGridOptions({
        serverSideDatasource: { getRows: (params) => params.fail() },
      });
    } catch {
      update = true;
    }
    try {
      await table.whenReady();
    } catch {
      ready = true;
    }
    try {
      await table.getData();
    } catch {
      snapshot = true;
    }
    try {
      await table.flushAsyncTransactions();
    } catch {
      transactions = true;
    }
    try {
      await table.flushServerSideAsyncTransactions();
    } catch {
      serverTransactions = true;
    }
    await table.updateGridOptions({ serverSideDatasource: original });
    await table.whenReady();
    return {
      update,
      ready,
      snapshot,
      transactions,
      serverTransactions,
      rows: table.getDisplayedRowCount(),
    };
  });
  expect(result).toEqual({
    update: true,
    ready: true,
    snapshot: true,
    transactions: true,
    serverTransactions: true,
    rows: 10000,
  });
});

test("Chart projections honor selected columns and row bounds without changing table state", async ({
  page,
}) => {
  await ready(page);
  const result = await page.evaluate(async () => {
    const table = window["table"],
      before = JSON.stringify(table.getState()),
      value = await table.getChartProjection(
        { rowStartIndex: 2, rowEndIndex: 4, columns: ["price"] },
        { chartType: "groupedColumn" },
      );
    return {
      unchanged: before === JSON.stringify(table.getState()),
      data: value.data,
      category: value.category,
      series: value.series,
      pivotChart: value.pivotChart,
    };
  });
  expect(result.unchanged).toBe(true);
  expect(result.pivotChart).toBe(false);
  expect(result.series).toEqual(["price"]);
  expect(result.category).toBe("AG-GRID-DEFAULT-CATEGORY");
  expect(result.data.map((row) => row.price)).toEqual([2.25, 3.25, 4.25]);
  expect(result.data.map((row) => row["AG-GRID-DEFAULT-CATEGORY"])).toEqual([1, 2, 3]);
});
for (const remote of [false, true])
  test(`${remote ? "Server response" : "Client"} pivot columns preserve public IDs, values, sizing and chart fields`, async ({
    page,
  }) => {
    await ready(page, remote);
    await page.evaluate(async () => {
      const table = window["table"];
      await table.updateGridOptions({ pivotMode: true });
      table.applyColumnState({
        state: [
          { colId: "sector", pivot: true },
          { colId: "price", aggFunc: "sum" },
        ],
      });
      await table.whenReady();
    });
    const result = await page.evaluate(async () => {
      const table = window["table"],
        ids = table.getAllDisplayedColumns().map((column) => column.getColId()),
        node = table.getDisplayedRowAtIndex(0),
        values = ids.map((id) => table.getCellValue({ rowNode: node, colKey: id }));
      table.setColumnWidths([{ key: ids[0], newWidth: 222 }]);
      await table.whenReady();
      const projection = await table.getChartProjection(
        { columns: ids, rowStartIndex: 0, rowEndIndex: 0 },
        { chartType: "groupedColumn" },
      );
      return {
        ids,
        values,
        width: table.getColumn(ids[0]).getActualWidth(),
        series: projection.series,
        pivotChart: projection.pivotChart,
        projected: projection.data[0],
      };
    });
    expect(result.ids).toHaveLength(3);
    if (remote) {
      expect(result.ids).toEqual(["Technology_price", "Finance_price", "Energy_price"]);
      expect(result.values).toEqual([10, 20, 30]);
    } else expect(result.ids.every((id) => id.startsWith("pivot_sector_"))).toBe(true);
    expect(result.width).toBe(222);
    expect(result.pivotChart).toBe(true);
    expect(result.series).toEqual(result.ids);
    for (const field of result.series)
      expect(Number(result.projected[field])).toBeGreaterThan(0);
  });

test("A closed sidebar preserves restored pins in a narrow table during initial measurement", async ({
  page,
}) => {
  await page.goto("/tests/table/renderer.html?narrow-pinned");
  await page.waitForFunction(() => window["table"]?.engine?.total === 10000);
  await page.evaluate(() => window["table"].whenReady());
  await expect(page.getByRole("gridcell", { name: "SYM0", exact: true })).toHaveClass(
    /native-pinned/,
  );
  const state = await page.evaluate(() => ({
    pins: window["table"].getState().columnPinning,
    width: window["table"].grid.body.clientWidth,
    panel: window["table"].getOpenedToolPanel(),
  }));
  expect(state.pins.leftColIds).toEqual(["symbol"]);
  expect(state.width).toBeGreaterThan(230);
  expect(state.panel).toBeFalsy();
  await page.reload();
  await page.waitForFunction(() => window["table"]?.engine?.total === 10000);
  await page.evaluate(() => window["table"].whenReady());
  await expect(page.getByRole("gridcell", { name: "SYM0", exact: true })).toHaveClass(
    /native-pinned/,
  );
});

test("streaming lookup retains filtered and collapsed source rows", async ({
  page,
}) => {
  const errors = await ready(page);
  await page.evaluate(async () => {
    const table = window["table"];
    await table.updateGridOptions({
      getRowId: ({ data }) => data.symbol,
      rowData: [
        { symbol: "AAPL", sector: "Technology", price: 123 },
        { symbol: "MSFT", sector: "Technology", price: 300 },
      ],
    });
    table.setFilterModel({
      price: { filterType: "number", type: "greaterThan", filter: 200 },
    });
    await table.whenReady();
  });
  await expect(page.getByRole("gridcell", { name: "AAPL", exact: true })).toHaveCount(
    0,
  );
  expect(
    await page.evaluate(() => {
      const node = window["table"].getRowNode("AAPL");
      return {
        data: node?.data,
        rowIndex: node?.rowIndex,
        displayed: node?.displayed,
      };
    }),
  ).toEqual({
    data: { symbol: "AAPL", sector: "Technology", price: 123 },
    rowIndex: null,
    displayed: false,
  });
  await page.evaluate(async () => {
    const table = window["table"];
    table.applyTransactionAsync({
      update: [{ ...table.getRowNode("AAPL").data, price: 456 }],
    });
    await table.flushAsyncTransactions();
  });
  await expect(page.getByRole("gridcell", { name: "AAPL", exact: true })).toBeVisible();
  await expect(page.getByRole("gridcell", { name: "456", exact: true })).toBeVisible();
  await page.evaluate(async () => {
    const table = window["table"];
    table.setRowGroupColumns(["sector"]);
    await table.whenReady();
    const node = table.getRowNode("AAPL");
    if (!node?.data) throw new Error("Collapsed group lost its source row");
    table.applyTransactionAsync({ update: [{ ...node.data, price: 789 }] });
    await table.flushAsyncTransactions();
    table.getDisplayedRowAtIndex(0).setExpanded(true);
    await table.whenReady();
  });
  await expect(page.getByRole("gridcell", { name: "789", exact: true })).toBeVisible();
  expect(
    await page.evaluate(async () => {
      const table = window["table"];
      await table.updateGridOptions({ getRowId: undefined });
      const node = table.getRowNode("0");
      return {
        symbol: node?.data?.symbol,
        rowIndex: node?.rowIndex,
        displayed: node?.displayed,
      };
    }),
  ).toEqual({ symbol: "AAPL", rowIndex: 1, displayed: true });
  expect(errors).toEqual([]);
});

test("schema replacement removes stale filters and sorts and retains surviving state", async ({
  page,
}) => {
  const errors = await ready(page);
  const state = await page.evaluate(async () => {
    const table = window["table"];
    table.setFilterModel({
      symbol: { filterType: "text", type: "startsWith", filter: "SYM" },
      price: { filterType: "number", type: "greaterThan", filter: 200 },
    });
    table.applyColumnState({
      state: [
        { colId: "symbol", sort: "asc" },
        { colId: "price", sort: "desc" },
      ],
    });
    await table.whenReady();
    await table.updateGridOptions({
      columnDefs: [{ field: "symbol" }, { field: "volume", cellDataType: "number" }],
      rowData: [
        { symbol: "SYM1", volume: 42 },
        { symbol: "OTHER", volume: 99 },
      ],
    });
    await table.whenReady();
    return table.getState();
  });
  expect(state.filter.filterModel).toEqual({
    symbol: { filterType: "text", type: "startsWith", filter: "SYM" },
  });
  expect(state.sort.sortModel).toEqual([{ colId: "symbol", sort: "asc" }]);
  await expect(page.getByRole("gridcell", { name: "42", exact: true })).toBeVisible();
  await expect(page.getByRole("gridcell", { name: "OTHER", exact: true })).toHaveCount(
    0,
  );
  expect(errors).toEqual([]);
});

test("empty schemas render a no-data state and can load a later response", async ({
  page,
}) => {
  const errors = await ready(page);
  await page.evaluate(async () => {
    const table = window["table"];
    await table.updateGridOptions({ columnDefs: [], rowData: [] });
    await table.whenReady();
  });
  await expect(page.getByText("No Rows To Show", { exact: true })).toBeVisible();
  expect(await page.evaluate(() => window["table"].getDisplayedRowCount())).toBe(0);
  await page.evaluate(async () => {
    await window["table"].updateGridOptions({
      columnDefs: [{ field: "symbol" }],
      rowData: [{ symbol: "AAPL" }],
    });
  });
  await expect(page.getByRole("gridcell", { name: "AAPL", exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});

test("remote Expand All expands later roots and newly loaded nested groups", async ({
  page,
}) => {
  const errors = await ready(page, true);
  const expanded = await page.evaluate(async () => {
    const table = window["table"];
    table.setRowGroupColumns(["sector", "active"]);
    await table.whenReady();
    await table.engine.setDepth(table.state, 2);
    await table.change();
    return {
      groups: table.state.expandedGroups.map((path) => JSON.parse(path)).sort(),
      rows: table.getDisplayedRowCount(),
    };
  });
  expect(expanded.groups).toEqual(
    [
      ["Energy"],
      ["Energy", false],
      ["Energy", true],
      ["Finance"],
      ["Finance", false],
      ["Finance", true],
      ["Technology"],
      ["Technology", false],
      ["Technology", true],
    ].sort(),
  );
  expect(expanded.rows).toBe(10009);
  await page.evaluate(async () => {
    const table = window["table"];
    await table.engine.setDepth(table.state, 0);
    await table.change();
  });
  expect(await page.evaluate(() => window["table"].getDisplayedRowCount())).toBe(3);
  expect(errors).toEqual([]);
});

test("destroying or disabling pagination closes its page-size popup", async ({
  page,
}) => {
  const errors = await ready(page);
  await page.evaluate(() => {
    const listeners = new Map<string, Set<unknown>>();
    const track = (target: EventTarget, name: string, types: string[]) => {
      const add = target.addEventListener,
        remove = target.removeEventListener;
      target.addEventListener = function (type, listener, options) {
        if (types.includes(type)) {
          const key = `${name}:${type}`;
          const active = listeners.get(key) ?? new Set();
          active.add(listener);
          listeners.set(key, active);
        }
        add.call(this, type, listener, options);
      };
      target.removeEventListener = function (type, listener, options) {
        listeners.get(`${name}:${type}`)?.delete(listener);
        remove.call(this, type, listener, options);
      };
    };
    track(document, "document", ["pointerdown"]);
    track(window, "window", ["resize", "scroll"]);
    window["paginationListenerCount"] = () =>
      [...listeners.values()].reduce((count, active) => count + active.size, 0);
  });
  await page.evaluate(() => window["table"].updateGridOptions({ pagination: true }));
  expect(
    await page.evaluate(() => window["paginationListenerCount"]()),
  ).toBeGreaterThan(0);
  await page.getByRole("combobox", { name: "Page Size", exact: true }).click();
  await expect(page.getByRole("listbox")).toBeVisible();
  await page.evaluate(() => window["table"].updateGridOptions({ pagination: false }));
  await expect(page.getByRole("listbox")).toHaveCount(0);
  await page.evaluate(() => window["table"].updateGridOptions({ pagination: true }));
  await page.getByRole("combobox", { name: "Page Size", exact: true }).click();
  await expect(page.getByRole("listbox")).toBeVisible();
  await page.evaluate(() => window["table"].destroy());
  await expect(page.getByRole("listbox")).toHaveCount(0);
  expect(await page.evaluate(() => window["paginationListenerCount"]())).toBe(0);
  expect(errors).toEqual([]);
});

for (const totals of [false, true])
  test(`generated pivot ${totals ? "total" : "leaf"} sorts survive schema refresh and discard removed sources`, async ({
    page,
  }) => {
    const errors = await ready(page);
    await page.evaluate(async (totals) => {
      const table = window["table"];
      await table.updateGridOptions({
        pivotMode: true,
        columnDefs: [
          { field: "country", rowGroup: true },
          { field: "sector", pivot: true },
          { field: "active", pivot: totals },
          {
            field: "price",
            headerName: "Price",
            cellDataType: "number",
            aggFunc: "sum",
          },
        ],
        rowData: [
          { country: "US", sector: "Technology", active: false, price: 10 },
          { country: "UK", sector: "Technology", active: false, price: 30 },
          { country: "CA", sector: "Technology", active: false, price: 20 },
        ],
      });
    }, totals);
    const sort = async () => {
      const header = page.locator(".grid-header-cell.numeric").last();
      await header.hover();
      await header
        .getByRole("button", {
          name: "Sort sum(Price) descending",
          exact: true,
        })
        .click();
      await expect
        .poll(() => page.evaluate(() => window["table"].state.sort[0]?.[1]))
        .toBe("desc");
      await page.evaluate(() => window["table"].whenReady());
    };
    const snapshot = () =>
      page.evaluate(() => {
        const table = window["table"];
        return {
          state: table.getState().sort,
          order: Array.from(
            { length: table.getDisplayedRowCount() },
            (_, index) => table.getDisplayedRowAtIndex(index).key,
          ),
        };
      });
    const refresh = () =>
      page.evaluate(async () => {
        const table = window["table"];
        await table.updateGridOptions({
          columnDefs: table.getColumnDefs(),
          rowData: table.engine.rows,
        });
      });
    await sort();
    const before = await snapshot();
    expect(before.order).toEqual(["UK", "CA", "US"]);
    expect(
      await page.evaluate(() =>
        window["table"].state.sort[0][0].startsWith("__pivot_total_"),
      ),
    ).toBe(totals);
    await refresh();
    expect(await snapshot()).toEqual(before);
    if (!totals) {
      await page.evaluate(async () => {
        const table = window["table"];
        table.setColumnsVisible([table.state.sort[0][0]], false);
        await table.whenReady();
      });
      const hidden = await snapshot();
      await refresh();
      expect(await snapshot()).toEqual(hidden);
    }
    await page.evaluate(async () => {
      const table = window["table"];
      const definitions = table.getColumnDefs();
      await table.updateGridOptions({
        columnDefs: definitions.filter((column) => column.field !== "price"),
        rowData: table.engine.rows,
      });
    });
    expect((await snapshot()).state.sortModel).toEqual([]);
    await page.evaluate(async () => {
      const table = window["table"];
      await table.updateGridOptions({
        columnDefs: [
          { field: "country", rowGroup: true },
          { field: "sector", pivot: true },
          { field: "active", pivot: table.state.pivot.includes("active") },
          {
            field: "price",
            headerName: "Price",
            cellDataType: "number",
            aggFunc: "sum",
          },
        ],
        rowData: table.engine.rows,
      });
      table.state.hidden = [];
      await table.change();
    });
    await sort();
    await page.evaluate(async () => {
      const table = window["table"];
      await table.updateGridOptions({
        columnDefs: table.getColumnDefs().filter((column) => column.field !== "sector"),
        rowData: table.engine.rows,
      });
    });
    expect((await snapshot()).state.sortModel).toEqual([]);
    expect(errors).toEqual([]);
  });
