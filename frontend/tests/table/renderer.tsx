import { createRef } from "react";
import { createRoot } from "react-dom/client";
import { Toaster } from "sonner";
import "../../src/index.css";
import { PerspectiveTable } from "../../src/lib/table/ReactTable";
import { registerTableThemeStore } from "../../src/lib/table/theme";
import type { ServerSideRowsParams, TableRef } from "../../src/lib/table/types";
registerTableThemeStore({
  getState: () => ({
    dark: { tableTheme: undefined },
    light: { tableTheme: undefined },
  }),
  subscribe: () => () => {},
});
const ref = createRef<TableRef>(),
  rows = Array.from({ length: 10000 }, (_, id) => ({
    id,
    symbol: `SYM${id}`,
    sector: ["Technology", "Finance", "Energy"][id % 3],
    price: id + 0.25,
    active: !!(id % 2),
  })),
  remote = new URL(location.href).searchParams.has("remote"),
  requests: any[] = [];
const datasource = {
  getRows(params: ServerSideRowsParams) {
    requests.push(structuredClone(params.request));
    if (new URL(location.href).searchParams.has("million")) {
      params.success({
        rowData: Array.from(
          { length: params.request.endRow - params.request.startRow },
          (_, offset) => {
            const id = params.request.startRow + offset;
            return {
              id,
              symbol: `SYM${id}`,
              sector: "Technology",
              price: id + 0.25,
              active: true,
            };
          },
        ),
        rowCount: 1000000,
      });
      return;
    }
    const request = params.request;
    if (request.pivotMode && request.pivotCols.length) {
      params.success({
        rowData: [
          { Technology_price: 10, Finance_price: 20, Energy_price: 30 },
        ],
        rowCount: 1,
        pivotResultFields: [
          "Technology_price",
          "Finance_price",
          "Energy_price",
        ],
      });
      return;
    }
    let data = rows;
    if (request.filterModel.price) {
      const filter = request.filterModel.price;
      data = data.filter((row) => row.price > filter.filter);
    }
    if (request.sortModel.length) {
      const sort = request.sortModel[0];
      data = [...data].sort((a, b) =>
        a[sort.colId] > b[sort.colId]
          ? sort.sort === "asc"
            ? 1
            : -1
          : sort.sort === "asc"
            ? -1
            : 1,
      );
    }
    for (const [index, key] of request.groupKeys.entries())
      data = data.filter(
        (row) => String(row[request.rowGroupCols[index].field]) === String(key),
      );
    const groupField = request.rowGroupCols[request.groupKeys.length]?.field;
    if (groupField)
      data = [...new Set(data.map((row) => row[groupField]))].map((value) => ({
        [groupField]: value,
        price: data
          .filter((row) => row[groupField] === value)
          .reduce((sum, row) => sum + row.price, 0),
      })) as any;
    setTimeout(
      () =>
        params.success({
          rowData: data.slice(request.startRow, request.endRow),
          rowCount: data.length,
        }),
      5,
    );
  },
};
const narrowPinned = new URL(location.href).searchParams.has("narrow-pinned");
if (narrowPinned) document.getElementById("root")!.style.width = "350px";
createRoot(document.getElementById("root")!).render(
  <>
    <PerspectiveTable
      ref={ref}
      initialState={
        narrowPinned
          ? { columnPinning: { leftColIds: ["symbol"], rightColIds: [] } }
          : undefined
      }
      rowData={remote ? undefined : rows}
      rowModelType={remote ? "serverSide" : "clientSide"}
      serverSideDatasource={remote ? datasource : undefined}
      columnDefs={[
        { field: "symbol", headerName: "Symbol", width: 180 },
        {
          field: "sector",
          headerName: "Sector",
          width: 200,
          enableRowGroup: true,
          enablePivot: true,
        },
        {
          field: "price",
          headerName: "Price",
          width: 180,
          filter: "agNumberColumnFilter",
          cellDataType: "number",
          enableValue: true,
          enablePivot: true,
        },
        {
          field: "active",
          headerName: "Active",
          width: 150,
          cellDataType: "boolean",
        },
      ]}
      defaultColDef={{
        filter: true,
        sortable: true,
        resizable: true,
        editable: true,
      }}
      rowHeight={32}
      headerHeight={32}
      cellSelection={true}
      sideBar={{ toolPanels: [{ id: "columns", labelDefault: "Columns" }] }}
      rowGroupPanelShow="always"
      onGridReady={() => {
        Object.assign(window, {
          table: ref.current!.api,
          requests,
          datasource,
        });
      }}
    />
    <Toaster />
  </>,
);
