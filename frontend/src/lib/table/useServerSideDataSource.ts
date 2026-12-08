import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePluginWidgetLifecycle as useWidgetLifecycle } from "~/lib/plugins/widgetHooks";
import type {
  ServerSideContext,
  ServerSideDataSourceConfig,
  ServerSideResponse,
  UseServerSideDataSource,
} from "./server-types";
import {
  useServerSideContext,
  useServerSideRequest,
} from "./serverSideContext";
import type {
  ServerSideDatasource,
  ServerSideRequest,
  ServerSideRowsParams,
  TableEvent,
  TableOptions,
} from "./types";

type RequestState = {
  parameters: Record<string, any>;
  body: ServerSideContext["request"];
};

export function getQueryState(
  parameters: Record<string, any>,
  request: ServerSideContext["request"] = {},
  query?: string,
  disableCache = false,
): RequestState {
  const { query: _query, ...rest } = parameters ?? {};
  return {
    parameters: rest,
    body: query ? { ...request, query, disableCache } : request,
  };
}

function gridOptions(
  pivotMode: boolean,
  openedToolPanel?: string,
): TableOptions {
  return {
    statusBar: {
      statusPanels: [
        {
          statusPanel: "agAggregationComponent",
          statusPanelParams: {
            aggFuncs: ["count", "sum", "min", "max", "avg"],
          },
        },
      ],
    },
    sideBar: {
      toolPanels: [
        {
          id: "columns",
          labelDefault: "Columns",
          labelKey: "columns",
          iconKey: "columns",
          toolPanel: "agColumnsToolPanel",
        },
      ],
      defaultToolPanel: openedToolPanel ?? "",
    },
    pivotMode,
  };
}

export const useServerSideDataSource: UseServerSideDataSource =
  function useServerSideDataSource(queryValue, config) {
    const context = useServerSideContext();
    const {
      parameters: storedParameters,
      request: storedRequest,
      disabled,
      pivotMode,
      pageSize,
      refreshQuery,
      isPreview,
      gridRef,
    } = context;
    const firstRequest = useRef(true);
    const disposed = useRef(false);
    const [lastUpdated, setLastUpdated] = useState(0);
    const pendingRefresh = useRef<{
      promise: Promise<void>;
      resolve: () => void;
      reject: (error: Error) => void;
      query?: string;
      refreshQuery?: number;
      disabled: boolean;
      refetchStarted?: boolean;
    } | null>(null);
    const finishRefresh = (error?: Error) => {
      const pending = pendingRefresh.current;
      if (!pending) return;
      pendingRefresh.current = null;
      if (error) pending.reject(error);
      else pending.resolve();
    };
    useEffect(() => {
      disposed.current = false;
      return () => {
        disposed.current = true;
        finishRefresh(new Error("The table widget was closed during refresh."));
      };
    }, []);
    useWidgetLifecycle({
      refresh: () => {
        if (pendingRefresh.current) return pendingRefresh.current.promise;
        let resolve: () => void;
        let reject: (error: Error) => void;
        const promise = new Promise<void>((onSuccess, onError) => {
          resolve = onSuccess;
          reject = onError;
        });
        pendingRefresh.current = {
          promise,
          resolve,
          reject,
          query,
          refreshQuery,
          disabled,
        };
        if (
          !context.advanced &&
          gridRef.current?.api &&
          !gridRef.current.api.isDestroyed()
        ) {
          firstRequest.current = false;
          gridRef.current.api.refreshServerSide({ purge: true });
        } else context.run();
        return promise;
      },
    });
    const firstRender = useRef(true);
    const currentRequest = useRef<ServerSideRequest | null>(null);
    const refreshQueryRef = useRef(refreshQuery);
    const { parameters, query, serializedQueryParameters } = useMemo(() => {
      if (!context.advanced)
        return {
          parameters: storedParameters,
          query: queryValue,
          serializedQueryParameters: "",
        };
      const { query: _query, ...rest } = storedParameters ?? {};
      const queryParameters: Record<string, any> = {};
      for (const parameter of context.queryParameters) {
        let value = storedParameters?.[parameter.paramName] ?? parameter.value;
        if (Array.isArray(value)) value = [...value].sort();
        queryParameters[parameter.paramName] = value;
        delete rest[parameter.paramName];
      }
      return {
        parameters: rest,
        query: context.resolveQuery(queryValue, queryParameters),
        serializedQueryParameters: JSON.stringify(queryParameters),
      };
    }, [
      context.advanced,
      storedParameters,
      context.queryParameters,
      queryValue,
    ]);
    const previousQuery = useRef({ queryValue, serializedQueryParameters });
    const [requestState, setRequestState] = useState(() =>
      getQueryState(parameters, storedRequest, query, disabled),
    );
    const rowsRequestBody = useMemo(
      () => ({ startRow: 0, endRow: 500, ...(query ? { query } : {}) }),
      [query],
    );
    const rows = useServerSideRequest({
      parameters: requestState.parameters,
      body: rowsRequestBody,
      enabled: !disabled && requestState.body?.query === query,
    });
    const initial = useServerSideRequest({
      ...requestState,
      enabled:
        !requestState.body?.disableCache && requestState.body?.query === query,
    });
    const loading = rows.isLoading || initial.isLoading;
    const tableData = useMemo(
      () =>
        rows.data?.rowData
          ? context.prepareData(rows.data.rowData)
          : { rowData: null, columnDefs: null },
      [rows.data, context.prepareData],
    );

    useEffect(() => {
      if (firstRender.current || !query) return;
      context.publishData(
        { request: storedRequest } as ServerSideRowsParams,
        false,
      );
      if (refreshQueryRef.current !== refreshQuery) {
        refreshQueryRef.current = refreshQuery;
        return;
      }
      const previous = previousQuery.current;
      previousQuery.current = { queryValue, serializedQueryParameters };
      if (
        previous.queryValue === queryValue &&
        previous.serializedQueryParameters !== serializedQueryParameters
      ) {
        firstRequest.current = true;
        return;
      }
      setRequestState(
        getQueryState(
          parameters,
          { startRow: 0, endRow: pageSize },
          query,
          pivotMode,
        ),
      );
    }, [query, refreshQuery]);

    useEffect(() => {
      if (loading || firstRender.current || !(storedRequest || query)) return;
      setRequestState(
        getQueryState(parameters, storedRequest, query, pivotMode),
      );
      queueMicrotask(() => {
        if (gridRef.current?.api && !gridRef.current.api.isDestroyed())
          gridRef.current.api.refreshServerSide({ purge: true });
      });
    }, [gridRef, refreshQuery, serializedQueryParameters]);

    useEffect(() => {
      if (!firstRequest.current && !initial.data?.rowData)
        firstRequest.current = true;
    }, [initial.data?.rowData]);

    useEffect(() => {
      if (firstRequest.current)
        context.publishData(
          { request: storedRequest } as ServerSideRowsParams,
          false,
        );
      if (gridRef.current?.api && !gridRef.current.api.isDestroyed())
        gridRef.current.api.refreshServerSide({ purge: true });
      if (isPreview) void rows.refetch();
    }, [parameters, gridRef, isPreview ? context.prepareData : null]);
    useEffect(() => {
      firstRender.current = false;
    }, []);

    useEffect(() => {
      const pending = pendingRefresh.current;
      if (
        !pending ||
        pending.refetchStarted ||
        gridRef.current?.api ||
        disabled
      )
        return;
      const runCommitted =
        pending.query !== query ||
        pending.refreshQuery !== refreshQuery ||
        pending.disabled !== disabled;
      if (!runCommitted || requestState.body?.query !== query) return;
      pending.refetchStarted = true;
      void rows
        .refetch()
        .then(async (result) => {
          if (disposed.current) return;
          if (result.error) throw result.error;
          if (result.data?.error || !result.data?.rowData)
            throw new Error(
              result.data?.error ?? "The server did not return table rows.",
            );
          await context.publishData(
            { request: requestState.body } as ServerSideRowsParams,
            true,
            context.prepareData(result.data.rowData).rowData,
          );
          setLastUpdated(Date.now());
          finishRefresh();
        })
        .catch((error) =>
          finishRefresh(
            error instanceof Error ? error : new Error(String(error)),
          ),
        );
    }, [query, refreshQuery, disabled, requestState]);

    const getRows = async (params: ServerSideRowsParams) => {
      context.beginExecution();
      let response: ServerSideResponse | null = null;
      let fetchedRequest: RequestState | undefined;
      const root = params.parentNode?.level === -1;
      const firstPage = root && (params.request.startRow ?? 0) === 0;
      const notifyComplete = (
        detail: Parameters<
          NonNullable<ServerSideDataSourceConfig["onRunComplete"]>
        >[0],
      ) => {
        if (firstPage) config?.onRunComplete?.(detail);
      };
      if (firstRequest.current && initial.data?.rowData && root)
        response = initial.data;
      else {
        fetchedRequest = getQueryState(parameters, params.request, query);
        response = await context.fetchRows(
          fetchedRequest.parameters,
          fetchedRequest.body,
        );
      }
      if (disposed.current || params.api.isDestroyed()) {
        finishRefresh(new Error("The table widget was closed during refresh."));
        return;
      }
      if (root && fetchedRequest) context.setRequest(fetchedRequest.body);
      currentRequest.current = params.request;
      firstRequest.current = false;
      if (response?.error) {
        config?.onError?.(response.error);
        if (!config?.suppressDefaultErrorToast)
          context.reportError(response.error);
      }
      if (response?.error || !response?.rowData) {
        notifyComplete({
          requestSucceeded: false,
          hasData: false,
          rowCount: 0,
        });
        params.fail();
        if (firstPage)
          finishRefresh(
            new Error(response?.error ?? "Failed to fetch table rows."),
          );
        return;
      }
      notifyComplete({
        requestSucceeded: true,
        hasData: response.rowData.length > 0,
        rowCount: response.rowData.length,
        rowData: response.rowData,
      });
      params.success({ ...response, pivotResultFields: response.pivotFields });
      await new Promise<void>((resolve) =>
        queueMicrotask(() => setTimeout(resolve)),
      );
      if (disposed.current || params.api.isDestroyed()) {
        finishRefresh(new Error("The table widget was closed during refresh."));
        return;
      }
      await context.publishData(params, true);
      if (firstPage) {
        setLastUpdated(Date.now());
        finishRefresh();
      }
    };
    const getRowsRef = useRef(getRows);
    getRowsRef.current = getRows;
    const Datasource = useMemo(
      (): ServerSideDatasource => ({
        getRows: (params) => {
          void getRowsRef.current(params).catch((error) => {
            if (!params.api.isDestroyed()) params.fail();
            if (
              params.parentNode?.level === -1 &&
              (params.request.startRow ?? 0) === 0
            )
              finishRefresh(
                error instanceof Error ? error : new Error(String(error)),
              );
          });
        },
      }),
      [],
    );
    const onRowGroupOpened = useCallback(
      (event: TableEvent) => {
        context.publishData(
          {
            api: event.api,
            request: currentRequest.current,
          } as ServerSideRowsParams,
          false,
        );
      },
      [context.publishData],
    );
    const options = useMemo(
      () => gridOptions(pivotMode, context.openedToolPanel),
      [pivotMode, context.openedToolPanel],
    );
    return {
      Datasource,
      tableData,
      gridOptions: options,
      isLoading: loading,
      error: rows.error,
      dataUpdatedAt: Math.max(rows.dataUpdatedAt, lastUpdated),
      onRowGroupOpened,
    };
  };
