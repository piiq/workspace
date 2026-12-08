import type { Column } from "./model";
export const columnAllowsValue = (column: Column) =>
  column.enableValue ??
  (column.cellDataType
    ? column.cellDataType === "number"
    : column.chartDataType === "category"
      ? false
      : /float|integer/.test(column.type));
export const columnAllowsGroup = (column: Column) =>
  column.enableRowGroup ??
  (column.chartDataType
    ? column.chartDataType === "category"
    : column.cellDataType === "object" || !/float|integer/.test(column.type));
export const columnAllowsPivot = (column: Column) =>
  column.enablePivot ??
  (columnAllowsGroup(column) || columnAllowsValue(column));
