import { createServer } from "node:http";
import type { AddressInfo } from "node:net";

type RowRequest = {
  startRow?: number;
  endRow?: number;
  query?: string;
  sortModel?: { colId: string; sort: "asc" | "desc" }[];
};

export async function serveTableBackend() {
  const state = { price: 123, commentary: "" };
  const requests: { path: string; body?: RowRequest }[] = [];
  const rows = () => [
    { symbol: "AAPL", price: state.price },
    { symbol: "MSFT", price: 200 },
    { symbol: "NVDA", price: 300 },
  ];
  const table = {
    showAll: true,
    enableCharts: true,
    chartView: { enabled: false, chartType: "groupedColumn" },
    columnsDefs: [
      { field: "symbol", headerName: "Symbol", chartDataType: "category" },
      {
        field: "price",
        headerName: "Price",
        chartDataType: "series",
        cellDataType: "number",
      },
    ],
  };
  const server = createServer(async (request, response) => {
    const url = new URL(request.url!, "http://localhost");
    response.setHeader("Access-Control-Allow-Origin", "*");
    response.setHeader(
      "Access-Control-Allow-Headers",
      request.headers["access-control-request-headers"] ?? "Content-Type",
    );
    response.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    response.setHeader("Cache-Control", "no-store");
    if (request.method === "OPTIONS") {
      response.writeHead(204);
      response.end();
      return;
    }
    let body: RowRequest | undefined;
    if (request.method === "POST") {
      const chunks = [];
      for await (const chunk of request) chunks.push(chunk);
      body = JSON.parse(Buffer.concat(chunks).toString() || "{}");
    }
    requests.push({ path: url.pathname, body });
    response.setHeader("Content-Type", "application/json");
    const json = (data: unknown) => response.end(JSON.stringify(data));
    if (url.pathname === "/widgets.json")
      return json({
        community: {
          name: "Simple prices",
          description: "Local Simple prices",
          type: "table",
          endpoint: "prices",
          data: { table: { ...table, enableCharts: false } },
          gridData: { w: 20, h: 10 },
        },
        core: {
          name: "Core prices",
          description: "Local prices",
          type: "table",
          endpoint: "prices",
          data: { table },
          gridData: { w: 20, h: 10 },
        },
        server: {
          name: "Server prices",
          description: "Local server-side prices",
          type: "ssrm_table",
          endpoint: "server",
          data: { table },
          gridData: { w: 20, h: 10 },
        },
        sql: {
          name: "SQL prices",
          description: "Local SQL prices",
          type: "ssrm_advanced",
          endpoint: "sql",
          params: [
            {
              paramName: "query",
              type: "text",
              language: "sql",
              label: "Query",
              value: "SELECT symbol, price FROM prices",
            },
          ],
          data: { table },
          gridData: { w: 20, h: 12 },
        },
      });
    if (url.pathname === "/apps.json" || url.pathname === "/agents.json")
      return json({});
    if (url.pathname === "/prices") return json(rows());
    if (url.pathname === "/server" || url.pathname === "/sql") {
      const markdown = url.pathname === "/sql" && state.commentary;
      let data: Record<string, string | number>[] = markdown
        ? [{ commentary: state.commentary }]
        : rows();
      for (const sort of body?.sortModel ?? []) {
        data = data.toSorted((left, right) => {
          const a = left[sort.colId as keyof typeof left];
          const b = right[sort.colId as keyof typeof right];
          const order = a < b ? -1 : a > b ? 1 : 0;
          return sort.sort === "asc" ? order : -order;
        });
      }
      return json({
        rowCount: data.length,
        rowData: data.slice(body?.startRow ?? 0, body?.endRow ?? data.length),
        schema: markdown
          ? { commentary: "VARCHAR" }
          : { symbol: "VARCHAR", price: "DOUBLE" },
        timestamp: Date.now(),
        pivotFields: [],
      });
    }
    response.statusCode = 404;
    response.end();
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  return {
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    state,
    requests,
    close: () =>
      new Promise<void>((done, reject) =>
        server.close((error) => (error ? reject(error) : done())),
      ),
  };
}
