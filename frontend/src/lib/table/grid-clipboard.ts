import type { State } from "./engine";
import { formatExportCell, sourceRow, transposeIndexLabel } from "./grid-cells";
import type { DisplayColumn, GridActions, GridCell, GridRange } from "./grid-model";
import { rangeColumns } from "./grid-selection";
import type { Row } from "./model";

export function prepareClipboardSelection(
  rows: Row[],
  columns: DisplayColumn[],
  selection: { ranges: GridRange[]; focusedCell?: GridCell },
  state: Pick<
    State,
    "group" | "aggregates" | "transpose" | "transposeSource" | "decimals"
  >,
  headers: boolean,
  groupHeaders: boolean,
  formatExport?: GridActions["formatExport"],
) {
  const blocks: string[] = [];
  const quote = (value: string) =>
    /[\t\n\r"]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value;
  const ranges = selection.ranges.length
    ? selection.ranges
    : [{ start: selection.focusedCell!, end: selection.focusedCell! }];
  const rowColumns = new Map<number, Set<number>>();
  for (const range of ranges)
    for (const row of Array.from(
      {
        length: Math.max(
          0,
          Math.min(rows.length - 1, Math.max(range.start.row, range.end.row)) -
            Math.min(range.start.row, range.end.row) +
            1,
        ),
      },
      (_, index) => Math.min(range.start.row, range.end.row) + index,
    )) {
      const selected = rowColumns.get(row) ?? new Set<number>();
      for (const index of rangeColumns(range)) selected.add(index);
      rowColumns.set(row, selected);
    }
  const signatures = [...rowColumns.values()].map((columns) =>
    JSON.stringify([...columns].sort((a, b) => a - b)),
  );
  const merge =
    ranges.length > 1 && signatures.every((value) => value === signatures[0]);
  const selections = merge
    ? [
        {
          rows: [...rowColumns.keys()].map((index) => rows[index]),
          columns: [...rowColumns.values()][0]
            ? [...[...rowColumns.values()][0]]
                .sort((a, b) => a - b)
                .map((index) => columns[index])
            : [],
        },
      ]
    : ranges.map((range) => ({
        rows: rows.slice(
          Math.min(range.start.row, range.end.row),
          Math.max(range.start.row, range.end.row) + 1,
        ),
        columns: rangeColumns(range).map((index) => columns[index]),
      }));
  for (const { rows: selectedRows, columns } of selections) {
    const lines = selectedRows.map((row) =>
      columns
        .map((column) => {
          const path = row.__ROW_PATH__ as unknown[] | undefined;
          const group = !!path && path.length <= state.group.length;
          if (column.key.startsWith("__ROW_PATH__"))
            return quote(
              group &&
                (column.groupLevel === undefined ||
                  column.groupLevel === path!.length - 1)
                ? String(path!.at(-1) ?? "")
                : "",
            );
          if (state.transpose && column.field === "Index")
            return quote(
              transposeIndexLabel(row[column.key], state.transposeSource?.columns),
            );
          const value =
            group && !state.aggregates[column.field] ? undefined : row[column.key];
          return quote(
            formatExport?.(value, column, sourceRow(row)) ??
              formatExportCell(value, column, state.decimals),
          );
        })
        .join("\t"),
    );
    if (headers) lines.unshift(columns.map((column) => quote(column.label)).join("\t"));
    if (groupHeaders) {
      const depth = Math.max(
        0,
        ...columns.map((column) => column.headerPath?.length ?? 0),
      );
      for (const level of Array.from(
        { length: depth },
        (_, index) => depth - index - 1,
      )) {
        let previous = "";
        lines.unshift(
          columns
            .map((column) => {
              const key = JSON.stringify(column.headerPath?.slice(0, level + 1) ?? []);
              const label = key === previous ? "" : (column.headerPath?.[level] ?? "");
              previous = key;
              return quote(label);
            })
            .join("\t"),
        );
      }
    }
    blocks.push(lines.join("\r\n"));
  }
  return { text: blocks.join("\n"), cells: rowColumns };
}

export function flashCopiedCells(
  canvas: HTMLElement,
  rowColumns: Map<number, Set<number>>,
  timers: Map<HTMLElement, ReturnType<typeof setTimeout>[]>,
) {
  for (const cell of canvas.querySelectorAll<HTMLElement>(".grid-cell"))
    if (rowColumns.get(Number(cell.dataset.row))?.has(Number(cell.dataset.col))) {
      for (const timer of timers.get(cell) ?? []) clearTimeout(timer);
      cell.classList.remove("table-cell-highlight-animation");
      cell.style.removeProperty("transition");
      cell.classList.add("table-cell-highlight");
      const fade = setTimeout(() => {
        cell.classList.remove("table-cell-highlight");
        cell.classList.add("table-cell-highlight-animation");
        cell.style.transition = "background-color 1000ms";
      }, 500);
      const end = setTimeout(() => {
        cell.classList.remove("table-cell-highlight-animation");
        cell.style.removeProperty("transition");
        timers.delete(cell);
      }, 1500);
      timers.set(cell, [fade, end]);
    }
}

export function parseClipboardText(text: string): string[][] {
  const chars = [...text];
  const records: string[][] = [[]];
  let value = "";
  let quoted = false;
  let escaped = false;
  for (const [index, char] of chars.entries()) {
    if (escaped) {
      escaped = false;
      continue;
    }
    if (char === '"') {
      if (quoted && chars[index + 1] === '"') {
        value += '"';
        escaped = true;
      } else quoted = !quoted;
      continue;
    }
    if (!quoted && char === "\t") {
      records.at(-1)!.push(value);
      value = "";
      continue;
    }
    if (!quoted && (char === "\n" || char === "\r")) {
      records.at(-1)!.push(value);
      records.push([]);
      value = "";
      if (char === "\r" && chars[index + 1] === "\n") escaped = true;
      continue;
    }
    value += char;
  }
  records.at(-1)!.push(value);
  if (records.length > 1 && records.at(-1)?.length === 1 && records.at(-1)?.[0] === "")
    records.pop();
  return records;
}
