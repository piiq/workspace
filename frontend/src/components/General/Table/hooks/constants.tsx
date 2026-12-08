import type { TableState } from "~/lib/table/types";
export const ignoreSources = [
  "rangeSelection",
  "cellSelection",
  "focusedCell",
  "scroll",
] as (keyof TableState | "gridInitializing" | "api")[];
