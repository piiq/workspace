import type { GridCell } from "./grid-model";

export function navigateGridCell(
  current: GridCell,
  key: string,
  shift: boolean,
  modifier: boolean,
  bounds: {
    firstRow: number;
    lastRow: number;
    columnCount: number;
    page: number;
    hasSelection: boolean;
  },
): { cell: GridCell; exit?: "header" | "outside" } {
  const { firstRow, lastRow, columnCount, page, hasSelection } = bounds;
  const end = { ...current };
  if (key === "ArrowDown") end.row = modifier ? lastRow : end.row + 1;
  if (key === "ArrowUp") end.row = modifier ? firstRow : end.row - 1;
  if (key === "ArrowRight") end.col = modifier ? columnCount - 1 : end.col + 1;
  if (key === "ArrowLeft") end.col = modifier ? 0 : end.col - 1;
  if (key === "Home") {
    end.col = 0;
    if (modifier) end.row = firstRow;
  }
  if (key === "End") {
    end.col = columnCount - 1;
    if (modifier) end.row = lastRow;
  }
  if (key === "PageDown") end.row += page;
  if (key === "PageUp") end.row -= page;
  if (key === "Enter") end.row += shift ? -1 : 1;
  if (key === "Tab") {
    if (!hasSelection) end.col = 0;
    else end.col += shift ? -1 : 1;
    if (end.col >= columnCount) {
      end.col = 0;
      end.row++;
    }
    if (end.col < 0) {
      end.col = columnCount - 1;
      end.row--;
    }
    if (end.row < firstRow) {
      return { cell: end, exit: "header" };
    }
    if (end.row > lastRow) {
      return { cell: end, exit: "outside" };
    }
  }
  end.row = Math.max(firstRow, Math.min(lastRow, end.row));
  end.col = Math.max(0, Math.min(columnCount - 1, end.col));
  return { cell: end };
}

export function focusOutsideGrid(root: HTMLElement) {
  const scope = root.getRootNode() as Document | ShadowRoot;
  const candidates = [
    ...scope.querySelectorAll<HTMLElement>(
      "button,a[href],input,select,textarea,[tabindex]",
    ),
  ].filter(
    (element) =>
      element.tabIndex >= 0 &&
      !element.matches(":disabled") &&
      element.getClientRects().length &&
      !root.contains(element),
  );
  const next = candidates.find(
    (element) =>
      !!(root.compareDocumentPosition(element) & Node.DOCUMENT_POSITION_FOLLOWING),
  );
  if (next) next.focus();
  else {
    const guard = document.createElement("span");
    guard.tabIndex = -1;
    root.after(guard);
    guard.focus();
    setTimeout(() => guard.remove(), 0);
  }
}
