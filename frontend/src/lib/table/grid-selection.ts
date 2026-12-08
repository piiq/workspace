import type { State } from "./engine";
import { formatWorkspaceStatistic } from "./grid-aggregation";
import type { DisplayColumn, GridCell, GridRange } from "./grid-model";
import type { Row } from "./model";

export const rangeColumns = (range: GridRange) =>
  range.columns ??
  Array.from(
    { length: Math.abs(range.start.col - range.end.col) + 1 },
    (_, index) => Math.min(range.start.col, range.end.col) + index,
  );

export const isCellSelected = (ranges: GridRange[], row: number, col: number) =>
  ranges.some(
    (range) =>
      row >= Math.min(range.start.row, range.end.row) &&
      row <= Math.max(range.start.row, range.end.row) &&
      rangeColumns(range).includes(col),
  );

export function subtractRange(ranges: GridRange[]): GridRange[] {
  const cut = ranges.at(-1);
  if (!cut) return ranges;
  const top = Math.min(cut.start.row, cut.end.row);
  const bottom = Math.max(cut.start.row, cut.end.row);
  const removed = new Set(rangeColumns(cut));
  const next: GridRange[] = [];
  for (const range of ranges.slice(0, -1)) {
    const first = Math.min(range.start.row, range.end.row);
    const last = Math.max(range.start.row, range.end.row);
    const columns = rangeColumns(range);
    const remaining = columns.filter((column) => !removed.has(column));
    if (remaining.length === columns.length || last < top || bottom < first) {
      next.push(range);
      continue;
    }
    if (first < top)
      next.push({
        start: { row: first, col: cut.start.col },
        end: { row: top - 1, col: columns.at(-1)! },
        columns: [...columns],
      });
    if (remaining.length)
      next.push({
        start: {
          row: Math.max(top, first),
          col: remaining.includes(cut.start.col) ? cut.start.col : remaining[0],
        },
        end: { row: Math.min(bottom, last), col: remaining.at(-1)! },
        columns: remaining,
      });
    if (bottom < last)
      next.push({
        start: { row: bottom + 1, col: cut.start.col },
        end: { row: last, col: columns.at(-1)! },
        columns: [...columns],
      });
  }
  return next;
}

export function paintGridSelection(
  canvas: HTMLElement,
  ranges: GridRange[],
  selectedRowKey: string | undefined,
  focusedCell: GridCell | undefined,
) {
  for (const row of canvas.querySelectorAll<HTMLElement>(".grid-row")) {
    const selected = row.dataset.selectionKey === selectedRowKey;
    row.classList.toggle("row-selected", selected);
    row.setAttribute("aria-selected", String(selected));
  }
  for (const el of canvas.querySelectorAll<HTMLElement>('[role="gridcell"]')) {
    const row = Number(el.dataset.row);
    const col = Number(el.dataset.col);
    const selected = isCellSelected(ranges, row, col);
    el.classList.toggle("range-selected", selected);
    el.setAttribute("aria-selected", String(selected));
    const count = ranges.filter(
      (range) =>
        row >= Math.min(range.start.row, range.end.row) &&
        row <= Math.max(range.start.row, range.end.row) &&
        rangeColumns(range).includes(col),
    ).length;
    el.dataset.rangeCount = String(Math.min(4, count));
    el.classList.toggle(
      "range-single-cell",
      count === 1 &&
        ranges.length === 1 &&
        ranges[0].start.row === ranges[0].end.row &&
        ranges[0].start.col === ranges[0].end.col,
    );
    const range = ranges.at(-1);
    const focus = focusedCell ?? range?.end;
    el.classList.toggle(
      "cell-focused",
      !!focus && row === focus.row && col === focus.col,
    );
    const borders = new Set<string>();
    for (const selection of ranges) {
      const top = Math.min(selection.start.row, selection.end.row);
      const bottom = Math.max(selection.start.row, selection.end.row);
      const columns = rangeColumns(selection);
      if (row < top || row > bottom || !columns.includes(col)) continue;
      if (row === top) borders.add("top");
      if (row === bottom) borders.add("bottom");
      if (!columns.includes(col - 1)) borders.add("left");
      if (!columns.includes(col + 1)) borders.add("right");
    }
    el.style.removeProperty("box-shadow");
    for (const side of ["top", "right", "bottom", "left"])
      el.classList.toggle(`range-${side}`, borders.has(side));
  }
}

export function selectionStatistics(
  rows: Row[],
  columns: DisplayColumn[],
  ranges: GridRange[],
  state: Pick<State, "group" | "aggregates">,
): string {
  let count = 0;
  let numericCount = 0;
  let sum = 0;
  let min: number | null = null;
  let max: number | null = null;
  for (const [rowIndex, row] of rows.entries()) {
    if (!row) continue;
    for (const [colIndex, column] of columns.entries()) {
      if (!isCellSelected(ranges, rowIndex, colIndex)) continue;
      const path = row.__ROW_PATH__ as unknown[] | undefined;
      let value = column.key.startsWith("__ROW_PATH__")
        ? path &&
          path.length <= state.group.length &&
          (column.groupLevel === undefined || column.groupLevel === path.length - 1)
          ? String(path.at(-1) ?? "")
          : null
        : path && path.length <= state.group.length && !state.aggregates[column.field]
          ? null
          : row[column.key];
      if (value == null || value === "") continue;
      count++;
      if (typeof value === "object" && "value" in value)
        value = (value as { value: unknown }).value;
      if (value === "") continue;
      if (typeof value === "string") value = Number(value);
      if (typeof value !== "number" || Number.isNaN(value)) continue;
      numericCount++;
      sum += value;
      if (min === null || value < min) min = value;
      if (max === null || value > max) max = value;
    }
  }
  if (count <= 1) {
    return "";
  }
  if (numericCount <= 1) {
    return `Count: ${formatWorkspaceStatistic(count)}`;
  }
  return `Average: ${formatWorkspaceStatistic(sum / numericCount)}   Count: ${formatWorkspaceStatistic(count)}   Min: ${formatWorkspaceStatistic(min!)}   Max: ${formatWorkspaceStatistic(max!)}   Sum: ${formatWorkspaceStatistic(sum)}`;
}
