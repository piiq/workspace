import { describe, expect, it, vi } from "vitest";
import { initialState } from "~/lib/table/engine";
import { WorkspaceGrid } from "~/lib/table/grid";
import type { Column, Row } from "~/lib/table/model";
import { RemoteDataEngine } from "~/lib/table/remote";

describe("remote table selection statistics", () => {
  it("counts cached cells across unloaded row blocks", async () => {
    const column: Column = {
      field: "price",
      label: "Price",
      type: "float",
      width: 100,
    };
    const engine = new RemoteDataEngine([column]);
    const rows: Row[] = new Array(1000);
    rows[0] = { price: 10 };
    rows[999] = { price: 30 };
    vi.spyOn(engine, "visibleData").mockResolvedValue(rows);
    const stats = vi.fn();
    const grid = new WorkspaceGrid(engine, initialState([column]), {
      change: async () => {},
      cell: () => {},
      context: () => {},
      stats,
      capabilities: { inheritTheme: true },
    });
    grid.display = [{ ...column, key: "price" }];
    grid.ranges = [{ start: { row: 0, col: 0 }, end: { row: 999, col: 0 } }];
    try {
      await grid.statistics();
      expect(stats).toHaveBeenLastCalledWith(
        "Average: 20   Count: 2   Min: 10   Max: 30   Sum: 40",
      );
    } finally {
      grid.dispose();
    }
  });
});
