import type { ChartThemeOverrides } from "~/lib/charts/types";
import type {
  TableState,
  TableRef,
  CellClickedEvent,
  CellSelectionChangedEvent,
  ChartModel,
  ChartRef,
  ChartType,
  ColDef,
  ColumnPivotChangedEvent,
  ColumnPivotModeChangedEvent,
  ColumnRowGroupChangedEvent,
  ColumnValueChangedEvent,
  CreateRangeChartParams,
  GridReadyEvent,
  IServerSideGetRowsParams,
  ManagedGridOptions,
  NewColumnsLoadedEvent,
  StateUpdatedEvent,
  VirtualColumnsChangedEvent,
} from "~/lib/table/types";

import type { Dispatch, MutableRefObject, ReactNode, SetStateAction } from "react";
import type { WidgetColumnDefT } from "~/components/types";
import type { DispatchAction } from "~/hooks/useStateReducer";
import type { TableOptions, CustomCellRendererProps } from "~/lib/table/types";
import type { CreateChartDataProps } from "../Chart/hooks/useCreateChartData";

type ChartData = {
  rowData: any[];
  columnDefs: ColDef[];
  columns: string[];
};

export type ChartDataT = ChartData & {
  widgetId: string;
  transpose: any;
  period: ("annual" | "quarter" | "ttm") | any;
  chartType?: ChartType;
  chartModel?: Partial<ChartModel>;
  isReallyTransposed?: boolean;
};

export declare interface TableProps {
  children: ReactNode;
}

export type TableEvents =
  | NewColumnsLoadedEvent
  | GridReadyEvent
  | StateUpdatedEvent
  | VirtualColumnsChangedEvent
  | CellSelectionChangedEvent
  | IServerSideGetRowsParams
  | ColumnRowGroupChangedEvent
  | ColumnPivotChangedEvent
  | ColumnValueChangedEvent
  | ColumnPivotModeChangedEvent
  | CellClickedEvent;

export type { TableRef } from "~/lib/table/types";
export declare type GridStateT = Partial<ManagedGridOptions> & {
  gridReady?: boolean;
  needsUpdate?: boolean;
  resized?: { from?: number; to?: number };
  chartThemeOverrides?: ChartThemeOverrides;
  dataRevision?: number | null;
};

export declare type TableContextValue = {
  gridRef: MutableRefObject<TableRef>;
  chartRef: MutableRefObject<ChartRef>;
  chartViewElementRef: MutableRefObject<HTMLDivElement>;
  columnDefsRef: MutableRefObject<ColDef[]>;
  columnVisibility?: Record<string, boolean>;
  gridState?: GridStateT;
  getGridState: () => GridStateT;
  updateTable: (
    state: DispatchAction<GridStateT> | ((prev: GridStateT) => GridStateT),
  ) => void;
  setColumnVisibility?: Dispatch<SetStateAction<Record<string, boolean>>>;
  createChartData?: (props: CreateChartDataProps) => ChartDataT;
  createRangeChartParamsCbRef?: MutableRefObject<
    (params: CreateRangeChartParams) => CreateRangeChartParams
  >;
  handleChartViewToggleRef?: MutableRefObject<(chartView: boolean) => boolean>;
  flushColumnStateRef?: MutableRefObject<() => void>;
  isReallyTransposedRef?: MutableRefObject<boolean>;
};

export interface TableViewProps extends TableOptions {
  extraClassName?: string;
  hideHeader?: boolean;
}

export type SavedState = {
  aggregationModel: TableState["aggregation"]["aggregationModel"];
  orderedColIds: TableState["columnOrder"]["orderedColIds"];
  columnSizingModel: TableState["columnSizing"]["columnSizingModel"];
  hiddenColIds: TableState["columnVisibility"]["hiddenColIds"];
  leftColIds: TableState["columnPinning"]["leftColIds"];
  rightColIds: TableState["columnPinning"]["rightColIds"];
  groupColIds: TableState["rowGroup"]["groupColIds"];
  expandedRowGroupIds: TableState["rowGroupExpansion"]["expandedRowGroupIds"];
  openColumnGroupIds: TableState["columnGroup"]["openColumnGroupIds"];
  scroll: TableState["scroll"];
  sideBar: TableState["sideBar"];
};

export interface CellRendererProps extends CustomCellRendererProps {
  transpose?: boolean;
  widgetColDefs?: { [field: string]: WidgetColumnDefT };
  decimalPlacesToUse?: number;
}

export interface CellOnClickedProps extends CellRendererProps {
  actionType: WidgetColumnDefT["renderFnParams"]["actionType"];
  sendToAgent?: WidgetColumnDefT["renderFnParams"]["sendToAgent"];
  groupBy?: WidgetColumnDefT["renderFnParams"]["groupBy"];
}

export interface CellHoverCardProps extends CellRendererProps {
  hoverCard?: WidgetColumnDefT["renderFnParams"]["hoverCard"];
}

export type TriggerElementProps =
  | CellRendererProps
  | CellHoverCardProps
  | CellOnClickedProps;
