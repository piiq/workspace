import { expect, it, vi } from "vitest";
import { initialState } from "~/lib/table/engine";
import { WorkspaceGrid } from "~/lib/table/grid";

it.each([
  "API",
  "Escape",
])("cancels the active drag when its selection is cleared by %s", (method) => {
  const columns = [
    { field: "symbol", label: "Symbol", type: "string" as const, width: 120 },
  ];
  const grid = new WorkspaceGrid(
    { columns, rows: [], total: 2 } as any,
    initialState(columns),
    {
      change: vi.fn(),
      context: vi.fn(),
      cell: vi.fn(),
      stats: vi.fn(),
      capabilities: { inheritTheme: true },
    },
  );
  grid.display = columns.map((column) => ({ ...column, key: column.field }));
  const canvas = grid.el.querySelector(".grid-canvas")!;
  canvas.innerHTML =
    '<div class="grid-row"><div role="gridcell" data-row="0" data-col="0">AAPL</div></div><div class="grid-row"><div role="gridcell" data-row="1" data-col="0">MSFT</div></div>';
  document.body.append(grid.el);
  const cells = canvas.querySelectorAll<HTMLElement>('[role="gridcell"]');
  const errors: string[] = [];
  const onError = (event: ErrorEvent) => {
    errors.push(event.message);
    event.preventDefault();
  };
  window.addEventListener("error", onError);
  try {
    cells[0].dispatchEvent(
      new MouseEvent("pointerdown", { bubbles: true, button: 0, buttons: 1 }),
    );
    expect(canvas.querySelectorAll(".range-selected")).toHaveLength(1);
    if (method === "Escape")
      grid.el.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    else grid.clearSelection();
    cells[1].dispatchEvent(
      new MouseEvent("pointerover", { bubbles: true, buttons: 1 }),
    );
    expect(errors).toEqual([]);
    expect(canvas.querySelectorAll(".range-selected")).toHaveLength(0);
    cells[1].dispatchEvent(
      new MouseEvent("pointerdown", { bubbles: true, button: 0, buttons: 1 }),
    );
    expect(cells[1].classList.contains("range-selected")).toBe(true);
  } finally {
    window.removeEventListener("error", onError);
    grid.dispose();
    grid.el.remove();
  }
});
