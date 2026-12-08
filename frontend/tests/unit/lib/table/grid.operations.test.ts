import { describe, expect, it } from "vitest";
import { initialState } from "~/lib/table/engine";
import {
  parseClipboardText,
  prepareClipboardSelection,
} from "~/lib/table/grid-clipboard";
import type { DisplayColumn } from "~/lib/table/grid-model";
import { navigateGridCell } from "~/lib/table/grid-navigation";
import { allocateFlexWidths, setColumnGroupWidths } from "~/lib/table/grid-sizing";

const columns: DisplayColumn[] = [
  {
    field: "symbol",
    key: "symbol",
    label: "Symbol",
    type: "string",
    width: 100,
    headerPath: ["Quote"],
  },
  {
    field: "price",
    key: "price",
    label: "Price",
    type: "float",
    width: 100,
    headerPath: ["Quote"],
  },
];

describe("table clipboard selections", () => {
  it("merges adjacent equal-width ranges and preserves group headers and quoted text", () => {
    const result = prepareClipboardSelection(
      [
        { symbol: 'A"BC', price: 1.25 },
        { symbol: "line\nbreak", price: null },
      ],
      columns,
      {
        ranges: [
          { start: { row: 0, col: 0 }, end: { row: 0, col: 1 } },
          { start: { row: 1, col: 0 }, end: { row: 1, col: 1 } },
        ],
      },
      initialState(columns),
      true,
      true,
      (value) => String(value ?? ""),
    );
    expect(result.text).toBe(
      'Quote\t\r\nSymbol\tPrice\r\n"A""BC"\t1.25\r\n"line\nbreak"\t',
    );
    expect([...result.cells.entries()]).toEqual([
      [0, new Set([0, 1])],
      [1, new Set([0, 1])],
    ]);
    expect(parseClipboardText(result.text)).toEqual([
      ["Quote", ""],
      ["Symbol", "Price"],
      ['A"BC', "1.25"],
      ["line\nbreak", ""],
    ]);
  });

  it("copies the focused cell when no range exists", () => {
    const result = prepareClipboardSelection(
      [{ symbol: "AAPL", price: 123 }],
      columns,
      { ranges: [], focusedCell: { row: 0, col: 0 } },
      initialState(columns),
      false,
      false,
    );
    expect(result.text).toBe("AAPL");
    expect([...result.cells.entries()]).toEqual([[0, new Set([0])]]);
  });
});

describe("table column sizing", () => {
  const constrained = [
    { ...columns[0], flex: 1, minWidth: 80, maxWidth: 300 },
    { ...columns[1], flex: 1, minWidth: 50, maxWidth: 120 },
  ];

  it("redistributes group width after a child reaches its maximum", () => {
    const widths: Record<string, number> = {};
    setColumnGroupWidths(constrained, [100, 100], 300, widths);
    expect(widths).toEqual({ symbol: 180, price: 120 });
  });

  it("redistributes flexible column space after a child reaches its maximum", () => {
    expect([...allocateFlexWidths(constrained, 300)]).toEqual([
      ["price", 120],
      ["symbol", 180],
    ]);
  });
});

describe("table cell keyboard navigation", () => {
  const bounds = {
    firstRow: 0,
    lastRow: 2,
    columnCount: 2,
    page: 1,
    hasSelection: true,
  };

  it("wraps Tab to the next row", () => {
    expect(navigateGridCell({ row: 0, col: 1 }, "Tab", false, false, bounds)).toEqual({
      cell: { row: 1, col: 0 },
    });
  });

  it("returns focus to the header when Shift+Tab crosses the first row", () => {
    expect(navigateGridCell({ row: 0, col: 0 }, "Tab", true, false, bounds)).toEqual({
      cell: { row: -1, col: 1 },
      exit: "header",
    });
  });

  it("leaves the table when Tab crosses the last row", () => {
    expect(navigateGridCell({ row: 2, col: 1 }, "Tab", false, false, bounds)).toEqual({
      cell: { row: 3, col: 0 },
      exit: "outside",
    });
  });
});
