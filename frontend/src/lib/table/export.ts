import type { Worksheet } from "exceljs";
import type { State } from "./engine";
import { formatExportCell, transposeIndexLabel } from "./grid-cells";
import type { Column, Row } from "./model";
import type { ColumnDefinition } from "./types";

export type ExportColumn = {
  key: string;
  field: string;
  label: string;
  width?: number;
  headerPath?: string[];
  groupLevel?: number;
};
export type TableExport = {
  fields: string[];
  headers: string[][];
  csvRows: unknown[][];
  excelRows: unknown[][];
  widths: number[];
  outlineLevels: number[];
  merges: { row: number; firstColumn: number; lastColumn: number }[];
};
type ExportState = Pick<
  State,
  | "group"
  | "pivot"
  | "pivotMode"
  | "aggregates"
  | "widths"
  | "decimals"
  | "transpose"
  | "transposeSource"
>;

export function prepareTableExport({
  rows,
  display,
  columns,
  state,
  format,
  definition,
  width,
}: {
  rows: Row[];
  display: ExportColumn[];
  columns: Column[];
  state: ExportState;
  format?: (value: unknown, field: string, row: Row) => unknown;
  definition?: (field: string) => ColumnDefinition | undefined;
  width?: (column: ExportColumn) => number | undefined;
}): TableExport {
  const baseColumns = display.map(
    (column) =>
      columns.find((base) => base.field === column.field) ??
      columns.find((base) => base.field === column.key.split("|").at(-1)),
  );
  const headerPaths = display.map((column, index) => {
    const base = baseColumns[index];
    const virtual = column.key.startsWith("__ROW_PATH__");
    const path = virtual
      ? []
      : (column.headerPath ??
        (column.key.includes("|")
          ? column.key.split("|").slice(0, -1)
          : (base?.groupPath ?? [])));
    const aggregate =
      (state.group.length || state.pivotMode) &&
      base &&
      state.aggregates[base.field];
    const leaf = aggregate
      ? `${aggregate}(${base.label})`
      : virtual
        ? column.label || "Group"
        : (base?.label ?? column.label);
    return [...path, leaf];
  });
  const levels = Math.max(
    1,
    ...headerPaths.map((path) => path.length),
    state.pivotMode ? state.pivot.length + 1 : 0,
  );
  const headers = Array.from({ length: levels }, (_, level) =>
    headerPaths.map((path, index) => {
      if (level === levels - 1) return path.at(-1)!;
      if (level >= path.length - 1) return "";
      const previous = headerPaths[index - 1];
      return previous &&
        level < previous.length - 1 &&
        JSON.stringify(previous.slice(0, level + 1)) ===
          JSON.stringify(path.slice(0, level + 1))
        ? ""
        : path[level];
    }),
  );
  const csvRows: unknown[][] = [],
    excelRows: unknown[][] = [],
    outlineLevels: number[] = [];
  for (const row of rows) {
    const path = row.__ROW_PATH__ as unknown[] | undefined;
    const group = !!path && path.length <= state.group.length;
    const source = (row.__source as Row | undefined) ?? row;
    const csv: unknown[] = [],
      excel: unknown[] = [];
    for (const [index, column] of display.entries()) {
      const base = baseColumns[index];
      const def =
        definition?.(column.key) ?? (base && definition?.(base.field));
      const virtual = column.key.startsWith("__ROW_PATH__");
      const emptyGroupCell =
        group && !virtual && !state.aggregates[base?.field ?? column.field];
      const raw = emptyGroupCell ? undefined : row[column.key];
      let formatted: unknown;
      if (state.transpose && column.key === "Index")
        formatted = transposeIndexLabel(raw, state.transposeSource?.columns);
      else if (virtual)
        formatted = group
          ? column.groupLevel === undefined
            ? ` -> ${path!.join(" -> ")}`
            : path!.length === column.groupLevel + 1
              ? String(path!.at(-1) ?? "")
              : ""
          : "";
      else if (def?.useValueFormatterForExport === false) formatted = raw;
      else
        formatted = format
          ? format(raw, column.key, source)
          : formatExportCell(
              raw,
              base ?? { type: typeof raw === "number" ? "float" : "string" },
              state.decimals,
            );
      csv.push(formatted);
      // Built-in numeric/boolean cells retain their spreadsheet types. An
      // explicit custom formatter can deliberately export formatted text.
      const customFormatter =
        typeof def?.valueFormatter === "function" && !def.workspaceColumn;
      const typed =
        (typeof raw === "number" && Number.isFinite(raw)) ||
        typeof raw === "boolean";
      const value = emptyGroupCell
        ? null
        : def?.useValueFormatterForExport === false
          ? raw
          : typed && !customFormatter
            ? raw
            : formatted;
      excel.push(value === "" || value === undefined ? null : value);
    }
    csvRows.push(csv);
    excelRows.push(excel);
    outlineLevels.push(Math.min(7, Math.max(0, (path?.length ?? 1) - 1)));
  }
  const merges: TableExport["merges"] = [];
  for (const level of Array.from({ length: levels - 1 }, (_, index) => index)) {
    let first = 0;
    while (first < display.length) {
      const path = headerPaths[first];
      let last = first + 1;
      if (level < path.length - 1)
        while (
          last < display.length &&
          level < headerPaths[last].length - 1 &&
          JSON.stringify(headerPaths[last].slice(0, level + 1)) ===
            JSON.stringify(path.slice(0, level + 1))
        )
          last++;
      if (last - first > 1)
        merges.push({
          row: level + 1,
          firstColumn: first + 1,
          lastColumn: last,
        });
      first = last;
    }
  }
  return {
    fields: display.map((column) => column.key),
    headers,
    csvRows,
    excelRows,
    outlineLevels,
    merges,
    widths: display.map((column) =>
      Math.ceil(
        (Math.max(
          75,
          width?.(column) ?? state.widths[column.key] ?? column.width ?? 150,
        ) -
          5) /
          7,
      ),
    ),
  };
}

export function tableExportCsv(data: TableExport, separator = ","): string {
  const quote = (value: unknown) =>
    `"${String(value ?? "").replaceAll('"', '""')}"`;
  return [...data.headers, ...data.csvRows]
    .map((row) => row.map(quote).join(separator))
    .join("\r\n");
}

export function writeTableWorksheet(sheet: Worksheet, data: TableExport): void {
  sheet.columns = data.fields.map((key, index) => ({
    key,
    width: data.widths[index],
  }));
  for (const header of data.headers) sheet.addRow(header);
  for (const [index, values] of data.excelRows.entries()) {
    const row = sheet.addRow(values);
    row.outlineLevel = data.outlineLevels[index];
  }
  for (const merge of data.merges)
    sheet.mergeCells(merge.row, merge.firstColumn, merge.row, merge.lastColumn);
}
