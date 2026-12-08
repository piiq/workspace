import type { MutableRefObject } from "react";
import type {
  ColumnDefinition,
  ServerSideDatasource,
  ServerSideRequest,
  ServerSideRowsParams,
  TableEvent,
  TableOptions,
  TableRef,
} from "./types";

export type ServerSideResponse = {
  rowData: Record<string, any>[];
  rowCount: number;
  schema?: Record<string, string>;
  timestamp?: number;
  pivotFields?: string[];
  error?: string;
};

export type ServerSideRunComplete = {
  requestSucceeded: boolean;
  hasData: boolean;
  rowCount: number;
  rowData?: Record<string, any>[];
};

export type ServerSideDataSourceConfig = {
  suppressDefaultErrorToast?: boolean;
  onError?: (message: string) => void;
  onRunComplete?: (detail: ServerSideRunComplete) => void;
};

export type ServerSideTableData = {
  Datasource: ServerSideDatasource;
  tableData: { rowData: Record<string, any>[]; columnDefs: ColumnDefinition[] };
  gridOptions: TableOptions;
  isLoading: boolean;
  error: Error | null;
  dataUpdatedAt: number;
  onRowGroupOpened: (event: TableEvent) => void;
};

export type UseServerSideDataSource = (
  query?: string,
  config?: ServerSideDataSourceConfig,
) => ServerSideTableData;

export type ServerSideContext = {
  advanced: boolean;
  parameters: Record<string, any>;
  queryParameters: { paramName: string; value?: unknown }[];
  request?: Partial<ServerSideRequest>;
  disabled: boolean;
  pivotMode: boolean;
  pageSize: number;
  openedToolPanel?: string;
  refreshQuery?: number;
  isPreview: boolean;
  gridRef: MutableRefObject<TableRef | null>;
  prepareData: (
    rows: Record<string, any>[],
  ) => ServerSideTableData["tableData"];
  resolveQuery: (query: string, parameters: Record<string, any>) => string;
  setRequest: (request: ServerSideContext["request"]) => void;
  fetchRows: (
    parameters: Record<string, any>,
    request: ServerSideContext["request"],
  ) => Promise<ServerSideResponse | null>;
  beginExecution: () => void;
  run: () => void;
  publishData: (
    params: ServerSideRowsParams,
    captureExecutedParams: boolean,
    rows?: Record<string, any>[],
  ) => Promise<void>;
  reportError: (message: string) => void;
};

export type ServerSideRequestOptions = {
  parameters: Record<string, any>;
  body: ServerSideContext["request"];
  enabled: boolean;
};
