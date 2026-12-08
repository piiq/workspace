import type { ComponentType } from "react";
import type { Row } from "./model";
export type { Row };
export type BaseCellDataType =
  | "text"
  | "number"
  | "boolean"
  | "date"
  | "dateString"
  | "object";
export type FormulaToken = {
  type:
    | "column"
    | "number"
    | "operator"
    | "function"
    | "parenthesis"
    | "separator";
  headerName?: string;
  value: string;
};
export interface ColumnDefinition<T = any, V = any> {
  field?: string;
  colId?: string;
  headerName?: string;
  headerTooltip?: string;
  children?: ColumnDefinition<T, V>[];
  width?: number;
  minWidth?: number;
  maxWidth?: number;
  flex?: number;
  hide?: boolean;
  pinned?: "left" | "right" | null;
  sort?: "asc" | "desc" | null;
  sortIndex?: number;
  rowGroup?: boolean;
  rowGroupIndex?: number;
  pivot?: boolean;
  pivotIndex?: number;
  aggFunc?: string | ((params: any) => any);
  allowedAggFuncs?: string[];
  defaultAggFunc?: string;
  enableRowGroup?: boolean;
  enableValue?: boolean;
  enablePivot?: boolean;
  chartDataType?: "category" | "series" | "time" | "excluded";
  cellDataType?: BaseCellDataType | false;
  editable?: boolean | ((params: any) => boolean);
  filter?: boolean | string;
  filterParams?: Record<string, any>;
  sortable?: boolean;
  resizable?: boolean;
  suppressAutoSize?: boolean;
  suppressHeaderMenuButton?: boolean;
  suppressHeaderFilterButton?: boolean;
  cellRenderer?: ComponentType<any> | string | Function;
  cellRendererParams?:
    | Record<string, any>
    | ((params: any) => Record<string, any>);
  cellClass?: string | string[] | ((params: any) => string | string[]);
  valueGetter?: string | ((params: ValueParams<T, V>) => any);
  valueFormatter?: string | ((params: ValueParams<T, V>) => string);
  [key: string]: any;
}
export interface ValueParams<T = any, V = any> {
  value: V;
  data: T;
  colDef: ColumnDefinition<T, V>;
  column?: WorkspaceColumn;
  api: WorkspaceTableApi;
  node?: RowNode<T>;
  [key: string]: any;
}
export interface WorkspaceColumn {
  colId: string;
  getColId(): string;
  getColDef(): ColumnDefinition;
  getActualWidth(): number;
  isVisible(): boolean;
  getPinned(): "left" | "right" | null;
  getSort(): "asc" | "desc" | null;
  isSortAscending(): boolean;
  isSortDescending(): boolean;
  isFilterActive(): boolean;
  isRowGroupActive(): boolean;
  isPivotActive(): boolean;
  getAggFunc(): string | undefined;
  addEventListener(type: string, listener: (event: any) => void): void;
  removeEventListener(type: string, listener: (event: any) => void): void;
  [key: string]: any;
}
export interface RowNode<T = any> {
  id?: string;
  data?: T;
  aggData?: Record<string, any>;
  groupData?: Record<string, any>;
  rowIndex: number | null;
  level: number;
  group?: boolean;
  expanded?: boolean;
  key?: any;
  field?: string;
  parent?: RowNode;
  childrenAfterSort?: RowNode[];
  childrenAfterFilter?: RowNode[];
  rowGroupColumn?: WorkspaceColumn;
  setExpanded(expanded: boolean): void;
  [key: string]: any;
}
export interface CellRange {
  startRow?: { rowIndex: number; rowPinned?: string };
  endRow?: { rowIndex: number; rowPinned?: string };
  columns: WorkspaceColumn[];
  [key: string]: any;
}
export interface ColumnState {
  colId: string;
  width?: number;
  hide?: boolean;
  pinned?: "left" | "right" | null;
  sort?: "asc" | "desc" | null;
  sortIndex?: number;
  rowGroup?: boolean;
  rowGroupIndex?: number;
  pivot?: boolean;
  pivotIndex?: number;
  aggFunc?: string;
  flex?: number;
  [key: string]: any;
}
export interface TableState {
  version?: string;
  columnOrder?: { orderedColIds: string[] };
  columnSizing?: {
    columnSizingModel: { colId: string; width?: number; flex?: number }[];
  };
  columnVisibility?: { hiddenColIds: string[] };
  columnPinning?: { leftColIds: string[]; rightColIds: string[] };
  rowGroup?: { groupColIds: string[] };
  rowGroupExpansion?: { expandedRowGroupIds: string[] };
  columnGroup?: { openColumnGroupIds: string[] };
  aggregation?: { aggregationModel: { colId: string; aggFunc: string }[] };
  pivot?: { pivotMode: boolean; pivotColIds: string[] };
  sort?: { sortModel: { colId: string; sort: "asc" | "desc" }[] };
  filter?: { filterModel: Record<string, any> };
  pagination?: { pageSize: number; page?: number };
  sideBar?: { openToolPanel?: string; visible?: boolean };
  scroll?: { top: number; left: number };
  [key: string]: any;
}
export interface TableRef {
  api: WorkspaceTableApi;
}
export interface TableOptions<T = any> {
  rowData?: T[];
  columnDefs?: ColumnDefinition<T>[];
  defaultColDef?: ColumnDefinition<T>;
  initialState?: TableState;
  rowModelType?: "clientSide" | "serverSide";
  serverSideDatasource?: ServerSideDatasource;
  rowHeight?: number;
  headerHeight?: number;
  pagination?: boolean;
  paginationPageSize?: number;
  paginationPageSizeSelector?: number[] | boolean;
  theme?: any;
  loading?: boolean;
  className?: string;
  context?: any;
  [key: string]: any;
}
export interface WorkspaceTableApi<T = any> {
  whenReady(): Promise<void>;
  engine: any;
  grid: any;
  getData(options?: {
    filtered?: boolean;
    displayed?: boolean;
    raw?: boolean;
  }): Promise<Row[]>;
  getSelectionSnapshot(): Promise<{
    rows: Row[];
    rawRows: Row[];
    columns: ColumnDefinition[];
    ranges: CellRange[];
    projection?: any;
  }>;
  getChartProjection(range?: any, model?: any): Promise<any>;
  subscribe(listener: (event: any) => void): () => void;
  addEventListener(type: string, listener: (event: any) => void): void;
  removeEventListener(type: string, listener: (event: any) => void): void;
  isDestroyed(): boolean;
  getColumnDefs(): ColumnDefinition[];
  getColumn(key: string | WorkspaceColumn): WorkspaceColumn | undefined;
  getColumns(): WorkspaceColumn[];
  getAllGridColumns(): WorkspaceColumn[];
  getAllDisplayedColumns(): WorkspaceColumn[];
  getAllDisplayedVirtualColumns(): WorkspaceColumn[];
  getDisplayedRowCount(): number;
  getDisplayedRowAtIndex(index: number): RowNode | undefined;
  getRowNode(id: string): RowNode | undefined;
  getCellRanges(): CellRange[];
  getFilterModel(): Record<string, any>;
  getState(): TableState;
  getColumnState(): ColumnState[];
  updateGridOptions(options: Partial<TableOptions>): Promise<void>;
  setGridOption(key: string, value: any): void;
  getGridOption(key: string): any;
  [key: string]: any;
}
export interface TableEvent<T = any> {
  api: WorkspaceTableApi<T>;
  type?: string;
  data?: T;
  node?: RowNode<T>;
  column?: WorkspaceColumn;
  colDef?: ColumnDefinition<T>;
  value?: any;
  event?: Event;
  state?: TableState;
  sources?: string[];
  [key: string]: any;
}
export interface ServerSideRequest {
  startRow: number;
  endRow: number;
  rowGroupCols: { id: string; field: string; displayName?: string }[];
  valueCols: { id: string; field: string; aggFunc?: string }[];
  pivotCols: { id: string; field: string }[];
  pivotMode: boolean;
  groupKeys: string[];
  filterModel: Record<string, any>;
  sortModel: { colId: string; sort: "asc" | "desc" }[];
  query?: string;
  disableCache?: boolean;
}
export interface ServerSideRowsParams {
  api: WorkspaceTableApi;
  request: ServerSideRequest;
  parentNode?: RowNode;
  success(response: {
    rowData: Row[];
    rowCount?: number;
    pivotResultFields?: string[];
  }): void;
  fail(): void;
  [key: string]: any;
}
export interface ServerSideDatasource {
  getRows(params: ServerSideRowsParams): void | Promise<void>;
  destroy?(): void;
}
export type GridApi<T = any> = WorkspaceTableApi<T>;
export type ColDef<T = any, V = any> = ColumnDefinition<T, V>;
export type ColGroupDef<T = any> = ColumnDefinition<T>;
export type Column = WorkspaceColumn;
export type GridOptions<T = any> = TableOptions<T>;
export type ManagedGridOptions<T = any> = TableOptions<T>;
export type GridState = TableState;
export type AgGridReactProps<T = any> = TableOptions<T>;
export type AgGridReact<T = any> = TableRef;
export type IRowNode<T = any> = RowNode<T>;
export type RowDataTransaction<T = any> = {
  add?: T[];
  update?: T[];
  remove?: T[];
  addIndex?: number;
};
export type IServerSideGetRowsRequest = ServerSideRequest;
export type IServerSideGetRowsParams = ServerSideRowsParams;
export type IServerSideDatasource = ServerSideDatasource;
export type WithoutGridCommon<T> = T;
export type ICellRenderer = any;
export type BeanCollection = any;
export type FilterManager = any;
export type CustomCellRendererProps<T = any, V = any> = ValueParams<T, V>;
export type IHeaderParams<T = any> = TableEvent<T> & {
  displayName: string;
  setSort: (sort: "asc" | "desc" | null, multi?: boolean) => void;
  showColumnMenuAfterMouseClick?: (event: any) => void;
  setTooltip?: (value: string, show?: () => boolean) => void;
};
export type IToolPanelParams = TableEvent;
export type ToolPanelDef = Record<string, any>;
export type SideBarDef = Record<string, any>;
export type MenuItemDef = {
  name: string;
  action?: () => void;
  subMenu?: (MenuItemDef | string)[];
  disabled?: boolean;
  checked?: boolean;
  tooltip?: string;
  shortcut?: string;
  icon?: string;
  [key: string]: any;
};
export type DefaultMenuItem = string;
export type ChartType = import("~/lib/charts/types").ChartType;
export type ChartModel = import("~/lib/charts/types").ChartModel;
export type ChartRef = import("~/lib/charts/types").ChartRef;
export type CreateRangeChartParams = Record<string, any>;
export type ChartTypeExCombo = ChartType;
export type GridReadyEvent<T = any> = TableEvent<T>;
export type StateUpdatedEvent<T = any> = TableEvent<T>;
export type NewColumnsLoadedEvent<T = any> = TableEvent<T>;
export type VirtualColumnsChangedEvent<T = any> = TableEvent<T>;
export type CellSelectionChangedEvent<T = any> = TableEvent<T>;
export type CellClickedEvent<T = any> = TableEvent<T>;
export type CellValueChangedEvent<T = any> = TableEvent<T>;
export type ColumnRowGroupChangedEvent<T = any> = TableEvent<T>;
export type ColumnPivotChangedEvent<T = any> = TableEvent<T>;
export type ColumnPivotModeChangedEvent<T = any> = TableEvent<T>;
export type ColumnValueChangedEvent<T = any> = TableEvent<T>;
export type ModelUpdatedEvent<T = any> = TableEvent<T>;
export type RowGroupOpenedEvent<T = any> = TableEvent<T>;
export type PaginationChangedEvent<T = any> = TableEvent<T>;
export type ChartRangeSelectionChangedEvent<T = any> = TableEvent<T>;
export type FirstDataRenderedEvent<T = any> = TableEvent<T>;
export type GetContextMenuItemsParams<T = any> = TableEvent<T>;
export type GetMainMenuItemsParams<T = any> = TableEvent<T> & {
  column: WorkspaceColumn;
  defaultItems: (string | MenuItemDef)[];
};
export type GetRowIdParams<T = any> = {
  data: T;
  level?: number;
  parentKeys?: string[];
};

export type CustomNoRowsOverlayProps = TableEvent;
export type ColumnVisibleEvent = TableEvent;
export type FilterChangedEvent = TableEvent;
export type RowDataUpdatedEvent = TableEvent;

export type CellRangeParams = {
  rowStartIndex?: number;
  rowEndIndex?: number;
  columns?: (string | WorkspaceColumn)[];
  [key: string]: any;
};
export type ChartDestroyedEvent = TableEvent;
export type GridPreDestroyedEvent = TableEvent;
