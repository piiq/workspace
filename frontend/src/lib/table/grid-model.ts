import type { Column, Row } from "./model";

export type GridCell = { row: number; col: number };
export type GridRange = { start: GridCell; end: GridCell; columns?: number[] };

export type DisplayColumn = Column & {
  key: string;
  headerPath?: string[];
  groupLevel?: number;
  pivotPath?: string[];
  totalDepth?: number;
  totalSourceKey?: string;
  formulaId?: string;
};
export type GridActions = {
  change: () => Promise<void>;
  context: (
    rows: Row[],
    cols: string[],
    x: number,
    y: number,
    cell?: { row: number; col: number },
  ) => void;
  cell: (row: Row, column: Column, params?: { value: unknown }) => void;
  stats: (text: string) => void;
  isEditable?: (row: Row, column: Column) => boolean;
  edit?: (row: Row, column: Column, value: unknown) => void | Promise<void>;
  formatCell?: (value: unknown, column: Column, row: Row) => string;
  formatExport?: (value: unknown, column: DisplayColumn, row: Row) => string;
  capabilities?: {
    suppressContextMenu?: boolean;
    suppressHeaderMenuButton?: boolean;
    suppressHeaderFilterButton?: boolean;
    suppressAutoSize?: boolean;
    editable?: boolean;
    inheritTheme?: boolean;
    suppressCellSelection?: boolean;
    columnMenuMode?: "legacy" | "new";
  };
};
