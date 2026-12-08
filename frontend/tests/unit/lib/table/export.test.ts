import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import {
  prepareTableExport,
  tableExportCsv,
  writeTableWorksheet,
} from "~/lib/table/export";
import type { Column } from "~/lib/table/model";

const state = {
  group: [] as string[],
  pivot: [] as string[],
  pivotMode: false,
  aggregates: {} as Record<string, string>,
  widths: {} as Record<string, number>,
  decimals: 2,
  transpose: false,
};
const column = (field: string, label = field): Column => ({
  field,
  label,
  type: "float",
  width: 150,
});

describe("Workspace table exports", () => {
  it("exports pivot bands, merged header cells, group labels and Excel outline levels", async () => {
    const data = prepareTableExport({
      columns: [column("sales", "Sales"), column("cost", "Cost")],
      display: [
        {
          key: "__ROW_PATH__0",
          field: "sector",
          label: "Sector",
          groupLevel: 0,
        },
        { key: "__ROW_PATH__1", field: "desk", label: "Desk", groupLevel: 1 },
        {
          key: "2024|sales",
          field: "sales",
          label: "Sales",
          headerPath: ["2024"],
        },
        {
          key: "2024|cost",
          field: "cost",
          label: "Cost",
          headerPath: ["2024"],
        },
        {
          key: "2025|sales",
          field: "sales",
          label: "Sales",
          headerPath: ["2025"],
        },
        {
          key: "2025|cost",
          field: "cost",
          label: "Cost",
          headerPath: ["2025"],
        },
      ],
      rows: [
        {
          __ROW_PATH__: ["Technology"],
          "2024|sales": 20,
          "2024|cost": 8,
          "2025|sales": 30,
          "2025|cost": 12,
        },
        {
          __ROW_PATH__: ["Technology", "Alpha"],
          "2024|sales": 20,
          "2024|cost": 8,
          "2025|sales": 30,
          "2025|cost": 12,
        },
        {
          __ROW_PATH__: ["Technology", "Alpha", 0],
          "2024|sales": 20,
          "2024|cost": 8,
          "2025|sales": 30,
          "2025|cost": 12,
        },
      ],
      state: {
        ...state,
        group: ["sector", "desk"],
        pivot: ["year"],
        pivotMode: true,
        aggregates: { sales: "sum", cost: "sum" },
        widths: { "2024|sales": 110 },
      },
    });
    expect(data.headers).toEqual([
      ["", "", "2024", "", "2025", ""],
      ["Sector", "Desk", "sum(Sales)", "sum(Cost)", "sum(Sales)", "sum(Cost)"],
    ]);
    expect(data.csvRows.map((row) => row.slice(0, 2))).toEqual([
      ["Technology", ""],
      ["", "Alpha"],
      ["", ""],
    ]);
    const book = new ExcelJS.Workbook(),
      sheet = book.addWorksheet("Table");
    writeTableWorksheet(sheet, data);
    const saved = new ExcelJS.Workbook();
    await saved.xlsx.load(await book.xlsx.writeBuffer());
    const result = saved.worksheets[0];
    expect(result.model.merges).toEqual(["C1:D1", "E1:F1"]);
    expect(result.getRow(3).values).toEqual([, "Technology", , 20, 8, 30, 12]);
    expect([
      result.getRow(3).outlineLevel,
      result.getRow(4).outlineLevel,
      result.getRow(5).outlineLevel,
    ]).toEqual([0, 1, 2]);
    expect(result.getColumn(3).width).toBe(15);
  });

  it("honors custom formatters and raw-export overrides while retaining typed spreadsheet values", () => {
    const columns = [
      column("price"),
      column("raw"),
      column("formula_double"),
      column("builtIn"),
      { ...column("active"), type: "boolean" as const },
    ];
    const data = prepareTableExport({
      columns,
      display: columns.map((column) => ({ key: column.field, ...column })),
      rows: [
        { price: 2, raw: 3, formula_double: 4, builtIn: 5, active: false },
      ],
      state,
      definition: (field) =>
        field === "price" || field === "raw"
          ? {
              field,
              valueFormatter: () => "formatted",
              useValueFormatterForExport: field !== "raw",
            }
          : field === "builtIn"
            ? { field, valueFormatter: () => "5.00", workspaceColumn: {} }
            : undefined,
      format: (value, field) =>
        field === "price" || field === "raw"
          ? `USD ${Number(value).toFixed(2)}`
          : String(value),
    });
    expect(data.csvRows).toEqual([["USD 2.00", 3, "4", "5", "false"]]);
    expect(data.excelRows).toEqual([["USD 2.00", 3, 4, 5, false]]);
  });

  it("keeps duplicate leaf labels and escapes quotes with the selected CSV separator", () => {
    const columns = [column("first", "Value"), column("second", "Value")];
    const data = prepareTableExport({
      columns,
      display: columns.map((column) => ({ key: column.field, ...column })),
      rows: [{ first: 'He said "yes"', second: "A;B" }],
      state,
    });
    expect(tableExportCsv(data, ";")).toBe(
      '"Value";"Value"\r\n"He said ""yes""";"A;B"',
    );
  });
});
