import type { TableOptions } from "./types";

let defaults: TableOptions = {
  rowHeight: 32,
  headerHeight: 32,
  rowBuffer: 10,
  paginationPageSize: 100,
  defaultColDef: {
    resizable: true,
    sortable: true,
    filter: true,
    minWidth: 50,
  },
};
export const setTableDefaults = (options: TableOptions) => {
  defaults = {
    ...defaults,
    ...options,
    defaultColDef: { ...defaults.defaultColDef, ...options.defaultColDef },
  };
};
export const getTableDefaults = () => defaults;
