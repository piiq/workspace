import { createTableChart } from "~/lib/charts/createChart";
import type { ChartRef } from "~/lib/charts/types";
import { mountColumnsPanel } from "./columns-panel";
import { getTableDefaults } from "./defaults";
import { DataEngine, initialState, type Condition, type State } from "./engine";
import {
  prepareTableExport,
  tableExportCsv,
  writeTableWorksheet,
} from "./export";
import { WorkspaceGrid } from "./grid";
import { formatCell, sourceRow } from "./grid-cells";
import { mountPagination } from "./grid-pagination";
import { inferColumns, type Column, type Row } from "./model";
import { RemoteDataEngine } from "./remote";
import { mountRowGroupPanel } from "./row-group-panel";
import type {
  CellRange,
  ColumnDefinition,
  ColumnState,
  RowNode,
  TableEvent,
  TableOptions,
  TableState,
  WorkspaceColumn,
  WorkspaceTableApi,
} from "./types";
import { download, menu, type MenuItem } from "./ui";
export const flattenDefinitions = (
  definitions: ColumnDefinition[],
  parents: string[] = [],
): ColumnDefinition[] =>
  definitions.flatMap((definition) =>
    definition.children
      ? flattenDefinitions(definition.children, [
          ...parents,
          definition.headerName ?? "",
        ])
      : [{ ...definition, __groupPath: parents }],
  );
export function resolveColumns(
  definitions: ColumnDefinition[],
  rows: Row[],
  defaults: ColumnDefinition = {},
): Column[] {
  const inferred = inferColumns(rows);
  return flattenDefinitions(
    definitions.length
      ? definitions
      : inferred.map((column) => ({
          field: column.field,
          headerName: column.label,
        })),
  ).map((definition) => {
    const def = { ...defaults, ...definition },
      field = def.colId ?? def.field!,
      base = inferred.find((column) => column.field === def.field),
      metadata =
        def.workspaceColumn ??
        (typeof def.cellRendererParams === "object"
          ? def.cellRendererParams?.widgetColDefs?.[field]
          : undefined),
      cellType = def.cellDataType || base?.cellDataType,
      type =
        cellType === "number"
          ? "float"
          : cellType === "boolean"
            ? "boolean"
            : cellType === "date" || cellType === "dateString"
              ? "date"
              : (base?.type ?? "string");
    return {
      ...base,
      ...metadata,
      ...def,
      field,
      label: def.headerName ?? metadata?.headerName ?? base?.label ?? field,
      type,
      width: def.width ?? 200,
      groupPath: def.__groupPath,
      cellDataType: cellType,
      filterType:
        def.filter === true || def.filter === "agSetColumnFilter"
          ? "set"
          : def.filter === "agNumberColumnFilter"
            ? "number"
            : def.filter === "agDateColumnFilter"
              ? "date"
              : def.filter === "agTextColumnFilter"
                ? "text"
                : undefined,
      enableRowGroup: def.enableRowGroup ?? false,
      enableValue: def.enableValue ?? false,
      enablePivot: def.enablePivot ?? false,
      chartDataType:
        def.chartDataType ??
        base?.chartDataType ??
        (cellType === "number" ? "series" : "category"),
      aggFunc: typeof def.aggFunc === "string" ? def.aggFunc : undefined,
    } as Column;
  });
}
const filterToConditions = (model: Record<string, any>): Condition[] =>
  Object.entries(model ?? {}).flatMap(([column, filter]) => {
    if (filter.filterType === "set")
      return [
        { column, operator: "in", value: "", values: filter.values ?? [] },
      ];
    const conditions =
      filter.conditions ??
      (filter.condition1
        ? [filter.condition1, filter.condition2].filter(Boolean)
        : [filter]);
    return conditions.map((condition: any) => ({
      column,
      operator:
        (
          {
            equals: "==",
            notEqual: "!=",
            lessThan: "<",
            lessThanOrEqual: "<=",
            greaterThan: ">",
            greaterThanOrEqual: ">=",
            inRange: "between",
            contains: "contains",
            notContains: "not contains",
            startsWith: "begins with",
            endsWith: "ends with",
            blank: "is null",
            notBlank: "is not null",
            true: "==",
            false: "==",
          } as Record<string, string>
        )[condition.type] ?? condition.type,
      value: String(
        condition.filter ??
          condition.dateFrom ??
          (["true", "false"].includes(condition.type) ? condition.type : ""),
      ),
      value2: condition.filterTo ?? condition.dateTo,
      join: filter.operator === "OR" ? "or" : "and",
    }));
  });
export class WorkspaceTableController implements WorkspaceTableApi {
  engine: DataEngine;
  grid: WorkspaceGrid;
  state: State;
  options: TableOptions;
  definitions: ColumnDefinition[];
  columns = new Map<string, WorkspaceColumn>();
  listeners = new Map<string, Set<(event: any) => void>>();
  subscribers = new Set<(event: any) => void>();
  destroyed = false;
  ready: Promise<void>;
  rows: Row[] = [];
  charts = new Map<string, ChartRef>();
  private queued = Promise.resolve();
  private latestWork: Promise<void> = Promise.resolve();
  private nodes: RowNode[] = [];
  private allNodes: RowNode[] = [];
  private sourceNodes = new Map<string, RowNode>();
  private paginationControl?: ReturnType<typeof mountPagination>;
  private panel = document.createElement("aside");
  private tools = document.createElement("div");
  private columnPanel = document.createElement("div");
  private customPanel = document.createElement("div");
  private groupPanel = document.createElement("div");
  private footer = document.createElement("div");
  private statistics = document.createElement("div");
  private totalRows = document.createElement("div");
  private emptyOverlay = document.createElement("div");
  private pagination = document.createElement("div");
  private lastState = "";
  private chromeSignatures = {
    tools: "",
    columns: "",
    groups: "",
    pagination: "",
  };
  private onPortalPanel?: (
    component: any,
    props: any,
    host: HTMLElement,
  ) => void;
  constructor(
    readonly element: HTMLElement,
    options: TableOptions,
    onPortalPanel?: (component: any, props: any, host: HTMLElement) => void,
  ) {
    this.options = {
      ...getTableDefaults(),
      ...options,
      defaultColDef: {
        ...getTableDefaults().defaultColDef,
        ...options.defaultColDef,
      },
    };
    this.onPortalPanel = onPortalPanel;
    this.definitions = options.columnDefs ?? [];
    const columns = resolveColumns(
      this.definitions,
      options.rowData ?? [],
      this.options.defaultColDef,
    );
    this.engine =
      options.rowModelType === "serverSide"
        ? new RemoteDataEngine(columns)
        : new DataEngine(options.rowData ?? [], columns);
    this.state = initialState(
      columns,
      (options.sideBar?.toolPanels ?? []).some(
        (panel: any) => panel === "columns" || panel?.id === "columns",
      ),
    );
    this.syncFormulas();
    this.state.pagination = !!options.pagination;
    this.state.pageSize = options.paginationPageSize ?? 100;
    this.state.panel = options.sideBar?.defaultToolPanel ?? "";
    this.state.pivotMode = !!options.pivotMode;
    this.state.group = columns
      .filter((column) => column.rowGroup)
      .sort((a, b) => (a.rowGroupIndex ?? 0) - (b.rowGroupIndex ?? 0))
      .map((column) => column.field);
    this.state.pivot = columns
      .filter((column) => column.pivot)
      .map((column) => column.field);
    this.state.order = columns.map((column) => column.field);
    this.state.sort = columns
      .filter((column) => column.sort)
      .map((column) => [column.field, column.sort]);
    this.grid = new WorkspaceGrid(this.engine, this.state, {
      change: () => this.change(),
      context: (rows, cols, x, y, cell) =>
        this.contextMenu(rows, cols, x, y, cell),
      cell: (row, col, params) =>
        this.emit("cellClicked", {
          data: row,
          column: this.getColumn(col.field),
          colDef: this.getColumnDef(col.field),
          value: params?.value ?? row[col.field],
        }),
      stats: (text) => {
        this.statistics.textContent = text;
        this.emit("cellSelectionChanged", { started: false, finished: true });
      },
      isEditable: (row, column) => {
        const definition = this.getColumnDef(column.field),
          editable = definition?.editable;
        return typeof editable === "function"
          ? !!editable({
              value: row[column.field],
              data: row,
              colDef: definition,
              column: this.getColumn(column.field),
              api: this,
            })
          : editable === true;
      },
      edit: async (row, column, value) => {
        const oldValue = row[column.field];
        row[column.field] = value;
        await this.engine.update(this.engine.rows);
        this.emit("cellValueChanged", {
          data: row,
          colDef: this.getColumnDef(column.field),
          column: this.getColumn(column.field),
          oldValue,
          value,
        });
      },
      formatCell: (value, column, row) =>
        formatCell(value, column, this.state.decimals, row),
      formatExport: (value, column, row) =>
        this.getColumnDef(column.key ?? column.field)
          ?.useValueFormatterForExport === false
          ? String(value ?? "")
          : this.format(value, column.key ?? column.field, row),
      capabilities: {
        inheritTheme: true,
        editable:
          !!options.defaultColDef?.editable ||
          flattenDefinitions(this.definitions).some(
            (column) => !!column.editable,
          ),
        suppressContextMenu: options.suppressContextMenu,
        suppressCellSelection: !options.cellSelection,
        suppressHeaderMenuButton:
          !!options.defaultColDef?.suppressHeaderMenuButton,
        suppressHeaderFilterButton:
          !!options.defaultColDef?.suppressHeaderFilterButton,
        suppressAutoSize: !!options.defaultColDef?.suppressAutoSize,
        columnMenuMode: options.columnMenu ?? "legacy",
      },
    });
    this.grid.el.classList.add("table-root");
    this.emptyOverlay.className = "table-react-overlay";
    this.emptyOverlay.hidden = true;
    this.grid.el.append(this.emptyOverlay);
    this.tools.className = "table-sidebar-buttons";
    this.panel.className = "table-sidebar-panel";
    this.customPanel.className = "table-custom-panel";
    this.columnPanel.className = "table-columns-panel";
    this.panel.append(this.columnPanel, this.customPanel);
    this.groupPanel.className = "table-row-groups";
    this.footer.className = "table-footer";
    this.statistics.className = "table-statistics";
    this.pagination.className = "table-pager";
    this.totalRows.className = "table-total-rows";
    this.footer.append(this.totalRows, this.statistics, this.pagination);
    this.element.classList.add("perspective-table", "grid-frame");
    this.element.append(
      this.groupPanel,
      this.grid.el,
      this.panel,
      this.tools,
      this.footer,
    );
    this.refreshColumns();
    if (options.initialState) this.applyState(options.initialState);
    this.panel.hidden = !this.state.panel;
    const sidebar = this.options.sideBar;
    this.tools.hidden = !(
      Array.isArray(sidebar) ? sidebar : (sidebar?.toolPanels ?? [])
    ).length;
    this.ready = this.initialize();
    this.latestWork = this.ready;
    void this.ready.catch(() => {});
  }
  private async initialize() {
    try {
      await this.engine.initialize();
      if (this.destroyed) return;
      if (this.engine instanceof RemoteDataEngine) {
        this.engine.api = this;
        this.engine.blockSize = this.options.cacheBlockSize ?? 100;
        this.engine.getRowWindow = () => this.grid.getRenderedRowRange();
      }
      this.emit("gridReady");
      if (this.engine instanceof RemoteDataEngine) {
        this.engine.setDatasource(this.options.serverSideDatasource);
        if (!this.engine.datasource) {
          throw new Error("The table datasource is not configured.");
        }
      }
      await this.refresh();
      if (this.destroyed) return;
      this.emit("firstDataRendered");
    } catch (error) {
      this.grid.error(error);
      this.emit("dataError", { error });
      throw error;
    }
  }
  private syncFormulas() {
    this.state.formulas = flattenDefinitions(this.definitions)
      .filter(
        (definition) =>
          String(definition.field).startsWith("formula_") &&
          definition.valueGetter,
      )
      .map((definition) => ({
        id: definition.field!.slice(8),
        name: definition.field!,
        expression:
          definition.formulaExpression ??
          String(definition.valueGetter)
            .replace(/^try\s*\{\s*return\s*/, "")
            .replace(/\}\s*catch.*$/, "")
            .replace(
              /getValue\(("(?:[^"\\]|\\.)*"|'[^']*')\)/g,
              (_match, value) => `[${value.slice(1, -1)}]`,
            )
            .trim(),
        tokens: definition.formulaTokens,
      }));
  }
  private groupId(path: unknown[]) {
    return `row-group-${path.map((value, index) => `${this.state.group[index]}-${value == null || value === "" ? "null" : value}`).join("-")}`;
  }
  private groupPath(id: string) {
    if (id.startsWith("[")) return id;
    let remaining = id.replace(/^row-group-/, ""),
      path: unknown[] = [];
    for (const [index, field] of this.state.group.entries()) {
      if (!remaining.startsWith(`${field}-`)) break;
      remaining = remaining.slice(field.length + 1);
      const next = this.state.group[index + 1],
        boundary = next ? remaining.indexOf(`-${next}-`) : -1,
        key = boundary < 0 ? remaining : remaining.slice(0, boundary),
        type = this.engine.columns.find(
          (column) => column.field === field,
        )?.type;
      path.push(
        key === "null"
          ? type === "string"
            ? ""
            : type === "date"
              ? "-"
              : null
          : type === "boolean"
            ? key === "true"
            : type === "float" || type === "integer"
              ? key === ""
                ? null
                : Number(key)
              : key,
      );
      if (boundary < 0) break;
      remaining = remaining.slice(boundary + 1);
    }
    return JSON.stringify(path);
  }
  private publicColumnId(field: string) {
    if (field.startsWith("__pivot_hidden__:"))
      field = field.slice("__pivot_hidden__:".length);
    if (field.startsWith("__ROW_PATH__"))
      return this.options.groupDisplayType === "multipleColumns" ||
        this.engine.server
        ? `ag-Grid-AutoColumn-${field.split("|")[1] ?? this.state.group[0]}`
        : "ag-Grid-AutoColumn";
    if (this.state.pivotMode) {
      const column = this.grid.display.find((column) => column.key === field);
      if (column?.pivotPath?.length)
        return this.engine.chartFieldId(
          this.state,
          column.field,
          column.pivotPath,
        );
    }
    return this.engine.sourceKey(field);
  }
  private internalColumnId(field: string) {
    if (field === "ag-Grid-AutoColumn") return "__ROW_PATH__";
    if (field.startsWith("ag-Grid-AutoColumn-"))
      return `__ROW_PATH__|${field.slice("ag-Grid-AutoColumn-".length)}`;
    return (
      this.grid.display.find(
        (column) => this.publicColumnId(column.key) === field,
      )?.key ?? this.engine.displayKey(field)
    );
  }
  private refreshColumns() {
    for (const column of [
      ...this.engine.columns,
      ...this.grid.display.map((column) => ({ ...column, field: column.key })),
    ]) {
      const field = column.field;
      if (this.columns.has(field)) continue;
      const listeners = new Map<string, Set<(event: any) => void>>(),
        api = this;
      this.columns.set(field, {
        colId: this.publicColumnId(field),
        getColId: () => this.publicColumnId(field),
        getColDef: () => api.getColumnDef(field) ?? { field },
        getActualWidth: () =>
          api.state.widths[field] ??
          api.state.widths[api.publicColumnId(field)] ??
          api.grid.display.find((column) => column.key === field)?.width ??
          api.engine.columns.find((column) => column.field === field)?.width ??
          200,
        isVisible: () =>
          ![field, api.publicColumnId(field), `__pivot_hidden__:${field}`].some(
            (key) => api.state.hidden.includes(key),
          ),
        getPinned: () =>
          api.state.pinned[field] ??
          api.state.pinned[api.publicColumnId(field)] ??
          null,
        getSort: () =>
          api.state.sort.find(([key]) => key === field)?.[1] ?? null,
        isSortAscending: () =>
          api.state.sort.some(([key, sort]) => key === field && sort === "asc"),
        isSortDescending: () =>
          api.state.sort.some(
            ([key, sort]) => key === field && sort === "desc",
          ),
        isFilterActive: () =>
          api.state.filters.some((filter) => filter.column === field),
        isRowGroupActive: () => api.state.group.includes(field),
        isPivotActive: () => api.state.pivot.includes(field),
        getAggFunc: () => api.state.aggregates[field],
        addEventListener: (type, listener) => {
          const set = listeners.get(type) ?? new Set();
          set.add(listener);
          listeners.set(type, set);
        },
        removeEventListener: (type, listener) =>
          listeners.get(type)?.delete(listener),
        __listeners: listeners,
      });
    }
  }
  private emit(type: string, extra: Record<string, any> = {}) {
    if (this.destroyed && type !== "gridPreDestroyed") return;
    const event: TableEvent = { api: this, type, ...extra };
    for (const listener of this.listeners.get(type) ?? []) listener(event);
    for (const listener of this.subscribers) listener(event);
    const callback = this.options[`on${type[0].toUpperCase() + type.slice(1)}`];
    callback?.(event);
    for (const column of this.columns.values())
      for (const listener of column.__listeners?.get(type) ?? [])
        listener({ ...event, column });
  }
  async whenReady() {
    while (true) {
      const work = this.latestWork;
      await work;
      if (work === this.latestWork) return;
    }
  }
  subscribe(listener: (event: any) => void) {
    this.subscribers.add(listener);
    return () => this.subscribers.delete(listener);
  }
  addEventListener(type: string, listener: (event: any) => void) {
    const set = this.listeners.get(type) ?? new Set();
    set.add(listener);
    this.listeners.set(type, set);
  }
  removeEventListener(type: string, listener: (event: any) => void) {
    this.listeners.get(type)?.delete(listener);
  }
  async change() {
    return this.enqueue(() => this.refresh());
  }
  private enqueue(task: () => Promise<void>) {
    const next = this.queued.then(() => {
      if (!this.destroyed) return task();
    });
    this.latestWork = next;
    this.queued = next.catch((error) => {
      this.grid.error(error);
      this.emit("dataError", { error });
    });
    return next;
  }
  private async refresh() {
    if (this.destroyed) return;
    this.grid.rowHeight =
      this.options.rowHeight ?? this.measure("--table-row-height", 32);
    this.grid.headerHeight =
      this.options.headerHeight ?? this.measure("--table-header-height", 32);
    await this.grid.render();
    if (this.destroyed) return;
    this.rows = await this.engine.visibleData(this.state);
    if (this.destroyed) return;
    this.nodes = this.rows.map((row, index) => this.node(row, index));
    const sourcePositions = new Map<Row, number | null>();
    if (!(this.engine instanceof RemoteDataEngine))
      for (const node of this.nodes)
        if (!node.group) sourcePositions.set(node.data, node.rowIndex);
    if (this.state.group.length || this.state.pivotMode) {
      const hierarchy = await this.engine.chartSelectionNodes(
          this.state,
          this.options.rowModelType === "serverSide",
        ),
        displayed = new Map<number, RowNode>();
      if (this.destroyed) return;
      for (const source of hierarchy) {
        const base =
            source.rowIndex == null ? undefined : this.nodes[source.rowIndex],
          node = source as unknown as RowNode,
          path = source.path ?? [];
        node.id =
          base?.id ??
          (source.group
            ? `row-group-${path.map((value, index) => `${this.state.group[index]}-${value == null || value === "" ? "null" : value}`).join("-")}`
            : String(source.rowIndex));
        if (source.field) node.rowGroupColumn = this.getColumn(source.field);
        node.setExpanded =
          base?.setExpanded ??
          ((expanded) => {
            const key = JSON.stringify(path);
            this.state.expandedGroups = this.state.expandedGroups.filter(
              (value) => value !== key,
            );
            if (expanded) this.state.expandedGroups.push(key);
            void this.change();
          });
        if (source.rowIndex != null) displayed.set(source.rowIndex, node);
      }
      this.allNodes = hierarchy as unknown as RowNode[];
      this.nodes = this.nodes.map(
        (node, index) => displayed.get(index) ?? node,
      );
    } else this.allNodes = this.nodes;

    this.sourceNodes.clear();
    if (!(this.engine instanceof RemoteDataEngine)) {
      for (const [index, row] of this.engine.rows.entries()) {
        const position = sourcePositions.get(row),
          node = position == null ? this.node(row, index) : this.nodes[position];
        if (position == null) {
          node.rowIndex = null;
          node.displayed = false;
        } else {
          node.id = this.sourceRowId(row, index);
        }
        this.sourceNodes.set(node.id!, node);
      }
    }

    this.renderChrome();
    if (!this.engine.total && this.options.noRowsOverlayComponent)
      this.showNoRowsOverlay();
    else this.emptyOverlay.hidden = true;
    if (this.options.loading) this.grid.loading();
    const state = this.getState(),
      signature = JSON.stringify(state),
      previous = this.lastState
        ? (JSON.parse(this.lastState) as TableState)
        : undefined;
    this.lastState = signature;
    const sources: string[] = [];
    const mappings: [keyof TableState, string][] = [
      ["filter", "filterChanged"],
      ["sort", "sortChanged"],
      ["rowGroup", "columnRowGroupChanged"],
      ["aggregation", "columnValueChanged"],
      ["columnVisibility", "columnVisible"],
      ["columnPinning", "columnPinned"],
      ["columnSizing", "columnResized"],
      ["columnOrder", "columnMoved"],
      ["sideBar", "toolPanelVisibleChanged"],
      ["rowGroupExpansion", "rowGroupOpened"],
    ];
    if (previous) {
      for (const [field, event] of mappings)
        if (JSON.stringify(previous[field]) !== JSON.stringify(state[field])) {
          sources.push(String(field));
          const changedGroup =
            event === "rowGroupOpened"
              ? [
                  ...(previous.rowGroupExpansion?.expandedRowGroupIds ?? []),
                  ...(state.rowGroupExpansion?.expandedRowGroupIds ?? []),
                ].find(
                  (id) =>
                    (
                      previous.rowGroupExpansion?.expandedRowGroupIds ?? []
                    ).includes(id) !==
                    (
                      state.rowGroupExpansion?.expandedRowGroupIds ?? []
                    ).includes(id),
                )
              : undefined;
          this.emit(event, {
            finished: true,
            ...(changedGroup
              ? {
                  node: this.getRowNode(changedGroup),
                  expanded: (
                    state.rowGroupExpansion?.expandedRowGroupIds ?? []
                  ).includes(changedGroup),
                }
              : {}),
          });
        }
      if (previous.pivot?.pivotMode !== state.pivot?.pivotMode) {
        sources.push("pivot");
        this.emit("columnPivotModeChanged");
      }
      if (
        JSON.stringify(previous.pivot?.pivotColIds) !==
        JSON.stringify(state.pivot?.pivotColIds)
      ) {
        if (!sources.includes("pivot")) sources.push("pivot");
        this.emit("columnPivotChanged");
      }
    }
    this.emit("modelUpdated");
    this.emit("virtualColumnsChanged");
    if (!previous || signature !== JSON.stringify(previous))
      this.emit("stateUpdated", {
        state,
        sources: previous ? sources : ["gridInitializing"],
      });
  }

  private measure(variable: string, fallback: number) {
    const probe = document.createElement("div");
    probe.style.cssText = `position:absolute;visibility:hidden;height:var(${variable},${fallback}px)`;
    this.element.append(probe);
    const value = probe.getBoundingClientRect().height;
    probe.remove();
    return value || fallback;
  }
  private renderChrome() {
    const sidebar = this.options.sideBar,
      panels = Array.isArray(sidebar) ? sidebar : (sidebar?.toolPanels ?? []);
    const toolsSignature = JSON.stringify(
      panels.map((panel: any) =>
        typeof panel === "string"
          ? panel
          : [panel.id, panel.labelDefault, panel.iconKey],
      ),
    );
    if (this.chromeSignatures.tools !== toolsSignature) {
      this.chromeSignatures.tools = toolsSignature;
      this.tools.replaceChildren();
      for (const item of panels) {
        const panel =
            typeof item === "string" ? { id: item, labelDefault: item } : item,
          button = document.createElement("button");
        button.dataset.panel = panel.id;
        button.textContent = panel.labelDefault ?? panel.id;
        button.setAttribute("aria-label", button.textContent);
        button.className = this.state.panel === panel.id ? "active" : "";
        button.onclick = () =>
          this.state.panel === panel.id
            ? this.closeToolPanel()
            : this.openToolPanel(panel.id);
        this.tools.append(button);
      }
    }
    for (const button of this.tools.querySelectorAll<HTMLButtonElement>(
      "button",
    ))
      button.classList.toggle(
        "active",
        button.dataset.panel === this.state.panel,
      );
    this.panel.hidden = !this.state.panel;
    this.tools.hidden = !panels.length;
    this.columnPanel.hidden = this.state.panel !== "columns";
    this.customPanel.hidden =
      !this.state.panel || this.state.panel === "columns";
    const columnsSignature = JSON.stringify([
      this.engine.columns,
      this.state.order,
      this.state.hidden,
      this.state.group,
      this.state.pivot,
      this.state.pivotMode,
      this.state.sort,
      this.state.aggregates,
      this.state.formulas,
    ]);
    if (
      this.state.panel === "columns" &&
      this.chromeSignatures.columns !== columnsSignature
    ) {
      this.chromeSignatures.columns = columnsSignature;
      mountColumnsPanel(this.columnPanel, this.engine, this.state, {
        changed: () => this.change(),
      });
    } else if (this.state.panel && this.state.panel !== "columns") {
      const definition = panels.find(
        (panel: any) => panel.id === this.state.panel,
      );
      if (definition?.toolPanel && this.onPortalPanel)
        this.onPortalPanel(
          definition.toolPanel,
          { api: this, context: this.options.context },
          this.customPanel,
        );
    }
    this.groupPanel.hidden =
      this.options.rowGroupPanelShow !== "always" &&
      !(
        this.options.rowGroupPanelShow === "onlyWhenGrouping" &&
        this.state.group.length
      );
    const groupSignature = JSON.stringify([
      this.state.group,
      this.state.sort,
      this.engine.columns.map((column) => [column.field, column.label]),
    ]);
    if (
      !this.groupPanel.hidden &&
      this.chromeSignatures.groups !== groupSignature
    ) {
      this.chromeSignatures.groups = groupSignature;
      mountRowGroupPanel(this.groupPanel, this.engine, this.state, {
        changed: () => this.change(),
      });
    }
    const panelsList = this.options.statusBar?.statusPanels ?? [];
    this.totalRows.hidden = !panelsList.some((panel: any) =>
      String(panel.statusPanel).includes("TotalRowCount"),
    );
    const totalLabel = `Total Rows: ${this.engine.rawTotal.toLocaleString("en-US")}`;
    if (this.totalRows.textContent !== totalLabel)
      this.totalRows.textContent = totalLabel;
    this.statistics.hidden = !panelsList.some((panel: any) =>
      String(panel.statusPanel).includes("Aggregation"),
    );
    this.pagination.hidden = !this.state.pagination;
    if (!this.state.pagination && this.paginationControl) {
      this.paginationControl.dispose();
      this.paginationControl = undefined;
      this.chromeSignatures.pagination = "";
    }
    this.footer.hidden =
      this.statistics.hidden && this.pagination.hidden && this.totalRows.hidden;
    const paginationSignature = JSON.stringify([
      this.grid.page,
      this.engine.total,
      this.state.pageSize,
      this.options.paginationPageSizeSelector,
    ]);
    if (
      this.state.pagination &&
      this.chromeSignatures.pagination !== paginationSignature
    ) {
      this.chromeSignatures.pagination = paginationSignature;
      this.paginationControl = mountPagination(
        this.pagination,
        {
          page: this.grid.page,
          total: this.engine.total,
          pageSize: this.state.pageSize,
          options: Array.isArray(this.options.paginationPageSizeSelector)
            ? this.options.paginationPageSizeSelector
            : [100, 200, 500, 1000],
        },
        {
          page: (page) => {
            this.grid.page = page;
            void this.change().then(() =>
              this.emit("paginationChanged", {
                newPage: true,
                newPageSize: false,
              }),
            );
          },
          pageSize: (size) => {
            this.state.pageSize = size;
            this.grid.page = 0;
            void this.change().then(() =>
              this.emit("paginationChanged", {
                newPage: true,
                newPageSize: true,
              }),
            );
          },
        },
      );
    }
  }
  private sourceRowId(row: Row, index: number, path?: unknown[]): string {
    return String(
      this.options.getRowId?.({
        data: sourceRow(row),
        level: path?.length ?? 0,
        parentKeys: path,
      }) ?? index,
    );
  }
  private node(row: Row, index: number): RowNode {
    const path = row.__ROW_PATH__ as unknown[] | undefined,
      group = !!path && path.length <= this.state.group.length;
    return {
      id:
        this.engine instanceof RemoteDataEngine
          ? String(row.__tableNodeId ?? index)
          : group
            ? this.groupId(path!)
            : this.sourceRowId(row, index, path),
      data:
        group && !(this.engine instanceof RemoteDataEngine)
          ? undefined
          : sourceRow(row),
      aggData: group ? row : undefined,
      groupData: group
        ? Object.fromEntries(
            this.grid.display
              .filter((column) => column.key.startsWith("__ROW_PATH__"))
              .map((column) => [
                column.key,
                path?.[column.groupLevel ?? path!.length - 1],
              ]),
          )
        : undefined,
      displayed: true,
      rowIndex: index,
      rowGroupColumn: group
        ? this.getColumn(this.state.group[path!.length - 1])
        : undefined,
      groupValue: group ? path!.at(-1) : undefined,
      parent: {
        rowIndex: null,
        level: -1,
        group: true,
        setExpanded: () => {
          this.state.expandedGroups = [];
          void this.change();
        },
      },
      level: group ? path!.length - 1 : Math.max(0, this.state.group.length),
      group,
      key: group ? path!.at(-1) : undefined,
      field: group ? this.state.group[path!.length - 1] : undefined,
      expanded:
        group && this.state.expandedGroups.includes(JSON.stringify(path)),
      setExpanded: (expanded) => {
        void this.engine
          .toggleGroup(this.state, index, expanded)
          .then(() => this.change());
      },
    };
  }
  private format(value: unknown, field: string, row?: Row) {
    const def = this.getColumnDef(field),
      formatter = def?.valueFormatter;
    if (typeof formatter === "function")
      return String(
        formatter({
          value,
          data: row,
          colDef: def,
          api: this,
          column: this.getColumn(field),
        }) ?? "",
      );
    return String(value ?? "");
  }
  getColumnDefs() {
    return this.definitions;
  }
  getColumnDef(key: string | WorkspaceColumn): ColumnDefinition | undefined {
    const field = this.internalColumnId(
        typeof key === "string" ? key : key.getColId(),
      ),
      definition = flattenDefinitions(this.definitions).find(
        (definition) => (definition.colId ?? definition.field) === field,
      );
    if (definition) return { ...this.options.defaultColDef, ...definition };
    const column = this.grid.display.find((column) => column.key === field);
    return column
      ? {
          ...column,
          headerName: column.label,
          field: this.publicColumnId(field),
          colId: this.publicColumnId(field),
        }
      : undefined;
  }
  getColumn(key: string | WorkspaceColumn) {
    if (typeof key !== "string") return key;
    key = this.internalColumnId(key);
    if (!this.columns.has(key)) {
      const display = this.grid.display.find((column) => column.key === key);
      if (display) this.refreshColumns();
    }
    return this.columns.get(key);
  }
  getColumns() {
    return this.engine.columns
      .map((column) => this.getColumn(column.field)!)
      .filter(Boolean);
  }
  getAllGridColumns() {
    return this.getColumns();
  }
  getAllDisplayedColumns() {
    return this.grid.display
      .map((column) => this.getColumn(column.key)!)
      .filter(Boolean);
  }
  getAllDisplayedVirtualColumns() {
    return this.getAllDisplayedColumns();
  }
  getDisplayNameForColumn(column: WorkspaceColumn) {
    return column.getColDef().headerName ?? column.getColId();
  }
  getRowGroupColumns() {
    return this.state.group.map((field) => this.getColumn(field)!);
  }
  getValueColumns() {
    return Object.keys(this.state.aggregates).map(
      (field) => this.getColumn(field)!,
    );
  }
  getPivotColumns() {
    return this.state.pivot.map((field) => this.getColumn(field)!);
  }
  getDisplayedRowCount() {
    return this.engine.total;
  }
  getDisplayedRowAtIndex(index: number) {
    if (this.engine instanceof RemoteDataEngine) {
      return this.engine
        .cachedNodes(this.state)
        .find((node) => node.rowIndex === index);
    }
    return this.nodes[index];
  }
  getRowNode(id: string) {
    const source = this.sourceNodes.get(id);
    if (source) return source;
    const nodes =
      this.engine instanceof RemoteDataEngine
        ? this.engine.cachedNodes(this.state)
        : this.nodes;
    return nodes.find((node) => node.id === id);
  }
  forEachNode(callback: (node: RowNode, index: number) => void) {
    if (this.engine instanceof RemoteDataEngine) {
      this.engine.cachedNodes(this.state).forEach(callback);
    } else this.allNodes.forEach(callback);
  }
  forEachNodeAfterFilterAndSort(
    callback: (node: RowNode, index: number) => void,
  ) {
    if (this.engine instanceof RemoteDataEngine) {
      this.engine.cachedNodes(this.state).forEach(callback);
    } else this.allNodes.forEach(callback);
  }
  getCellValue({ rowNode, colKey, useFormatter = false }: any) {
    const key = this.internalColumnId(
        typeof colKey === "string" ? colKey : colKey.getColId(),
      ),
      row =
        (this.engine instanceof RemoteDataEngine
          ? this.engine.rowAt(rowNode.rowIndex, this.state)
          : this.rows[rowNode.rowIndex]) ?? rowNode.data,
      value = key.startsWith("__ROW_PATH__")
        ? (row?.__ROW_PATH__ as unknown[])?.[
            key.includes("|")
              ? this.state.group.indexOf(key.split("|")[1])
              : (row?.__ROW_PATH__ as unknown[])?.length - 1
          ]
        : row?.[key];
    return useFormatter ? this.format(value, key, rowNode.data) : value;
  }
  getGridOption(key: string) {
    if (key === "pivotMode") return this.state.pivotMode;
    return this.options[key];
  }
  setGridOption(key: string, value: any) {
    this.updateGridOptions({ [key]: value });
  }
  private applyDefinitionChanges(
    previous: ColumnDefinition[],
    next: ColumnDefinition[],
  ) {
    const old = new Map(
        flattenDefinitions(previous).map((column) => [
          column.colId ?? column.field,
          column,
        ]),
      ),
      definitions = flattenDefinitions(next),
      valid = new Set(
        definitions.map((column) => column.colId ?? column.field),
      ),
      pivot = [...this.state.pivot];
    this.state.group = this.state.group.filter((field) => valid.has(field));
    this.state.pivot = this.state.pivot.filter((field) => valid.has(field));
    this.state.filters = this.state.filters.filter((filter) =>
      valid.has(filter.column),
    );
    this.state.aggregates = Object.fromEntries(
      Object.entries(this.state.aggregates).filter(([field]) =>
        valid.has(field),
      ),
    );
    for (const definition of definitions) {
      const field = definition.colId ?? definition.field!,
        before = old.get(field),
        changed = (key: string) =>
          definition[key] !== undefined &&
          JSON.stringify(definition[key]) !== JSON.stringify(before?.[key]);
      for (const [attribute, role] of [
        ["rowGroup", "group"],
        ["pivot", "pivot"],
      ] as const)
        if (changed(attribute) || changed(`${attribute}Index`)) {
          this.state[role] = this.state[role].filter(
            (value) => value !== field,
          );
          if (definition[attribute] || definition[`${attribute}Index`] >= 0) {
            const index = definition[`${attribute}Index`];
            this.state[role].splice(
              index == null ? this.state[role].length : index,
              0,
              field,
            );
          }
        }
      if (changed("aggFunc")) {
        delete this.state.aggregates[field];
        if (
          typeof definition.aggFunc === "string" &&
          definition.aggFunc !== "none"
        )
          this.state.aggregates[field] = definition.aggFunc;
      }
      if (changed("hide")) {
        this.state.hidden = this.state.hidden.filter(
          (value) => value !== field,
        );
        if (definition.hide) this.state.hidden.push(field);
      }
      if (changed("pinned")) {
        delete this.state.pinned[field];
        if (definition.pinned) this.state.pinned[field] = definition.pinned;
      }
      if (changed("width") && definition.width != null)
        this.state.widths[field] = definition.width;
      if (changed("sort")) {
        this.state.sort = this.state.sort.filter(([key]) => key !== field);
        if (definition.sort) this.state.sort.push([field, definition.sort]);
      }
    }
    const samePivot =
      this.state.pivotMode &&
      pivot.length > 0 &&
      pivot.length === this.state.pivot.length &&
      pivot.every((field, index) => field === this.state.pivot[index]);
    this.state.sort = this.state.sort.filter(([field]) => {
      if (valid.has(field)) return true;
      const measure = field.split("|").at(-1)!;
      return (
        samePivot &&
        field.includes("|") &&
        valid.has(measure) &&
        !!this.state.aggregates[measure]
      );
    });
  }
  updateGridOptions(options: Partial<TableOptions>) {
    this.options = { ...this.options, ...options };
    return this.enqueue(async () => {
      if (options.columnDefs) {
        this.applyDefinitionChanges(this.definitions, options.columnDefs);
        this.definitions = options.columnDefs;
        this.engine.columns = resolveColumns(
          this.definitions,
          options.rowData ?? this.engine.rows,
          this.options.defaultColDef,
        );
        this.state.order = [
          ...this.state.order.filter((field) =>
            this.engine.columns.some((column) => column.field === field),
          ),
          ...this.engine.columns
            .map((column) => column.field)
            .filter((field) => !this.state.order.includes(field)),
        ];
        this.syncFormulas();
        this.refreshColumns();
      }
      this.grid.actions.capabilities!.editable =
        !!this.options.defaultColDef?.editable ||
        flattenDefinitions(this.definitions).some(
          (column) => !!column.editable,
        );
      if (options.rowData && !(this.engine instanceof RemoteDataEngine))
        await this.engine.replace(options.rowData, this.engine.columns);
      if (
        options.serverSideDatasource &&
        this.engine instanceof RemoteDataEngine
      )
        this.engine.setDatasource(options.serverSideDatasource);
      if (options.pivotMode !== undefined)
        this.state.pivotMode = options.pivotMode;
      if (options.pagination !== undefined)
        this.state.pagination = options.pagination;
      if (options.paginationPageSize)
        this.state.pageSize = options.paginationPageSize;
      if (options.cacheBlockSize && this.engine instanceof RemoteDataEngine)
        this.engine.blockSize = options.cacheBlockSize;
      if (options.initialState) this.applyState(options.initialState);
      await this.refresh();
      if (options.columnDefs) this.emit("newColumnsLoaded");
      if (options.rowData) this.emit("rowDataUpdated");
    });
  }
  getColumnState(): ColumnState[] {
    return [
      ...new Set([
        ...this.state.order,
        ...this.grid.display
          .filter((column) => column.key.startsWith("__ROW_PATH__"))
          .map((column) => column.key),
      ]),
    ].map((field) => ({
      colId: this.publicColumnId(field),
      width:
        this.state.widths[field] ??
        this.engine.columns.find((column) => column.field === field)?.width,
      hide: this.state.hidden.includes(field),
      pinned: this.state.pinned[field] ?? null,
      sort: this.state.sort.find(([key]) => key === field)?.[1] ?? null,
      sortIndex: this.state.sort.findIndex(([key]) => key === field),
      rowGroup: this.state.group.includes(field),
      rowGroupIndex: this.state.group.indexOf(field),
      pivot: this.state.pivot.includes(field),
      pivotIndex: this.state.pivot.indexOf(field),
      aggFunc: this.state.aggregates[field] ?? null,
    }));
  }
  applyColumnState({ state = [], defaultState = {}, applyOrder = false }: any) {
    state = state.map((column: any) => ({
      ...column,
      colId: this.internalColumnId(column.colId),
    }));
    for (const column of [
      ...this.engine.columns,
      ...state
        .filter((item: any) => item.colId.startsWith("__ROW_PATH__"))
        .map((item: any) => ({ field: item.colId })),
    ]) {
      const saved =
          state.find((item: any) => item.colId === column.field) ??
          defaultState,
        field = column.field;
      if (saved.width != null) this.state.widths[field] = saved.width;
      if (saved.hide !== undefined)
        this.state.hidden = saved.hide
          ? [...new Set([...this.state.hidden, field])]
          : this.state.hidden.filter((key) => key !== field);
      if (saved.pinned !== undefined) {
        delete this.state.pinned[field];
        if (saved.pinned) this.state.pinned[field] = saved.pinned;
      }
      if (saved.aggFunc !== undefined) {
        delete this.state.aggregates[field];
        if (saved.aggFunc && saved.aggFunc !== "none")
          this.state.aggregates[field] = saved.aggFunc;
      }
    }
    for (const [key, target, index] of [
      ["rowGroup", "group", "rowGroupIndex"],
      ["pivot", "pivot", "pivotIndex"],
    ] as const)
      if (
        state.some(
          (saved: any) =>
            saved[key] !== undefined || saved[index] !== undefined,
        ) ||
        defaultState[key] !== undefined
      )
        (this.state[target] as string[]) = state
          .filter((saved: any) => saved[key] || saved[index] >= 0)
          .sort((a: any, b: any) => (a[index] ?? 0) - (b[index] ?? 0))
          .map((saved: any) => saved.colId);
    if (
      state.some((saved: any) => saved.sort !== undefined) ||
      defaultState.sort !== undefined
    )
      this.state.sort = state
        .filter((saved: any) => saved.sort)
        .sort((a: any, b: any) => (a.sortIndex ?? 0) - (b.sortIndex ?? 0))
        .map((saved: any) => [saved.colId, saved.sort]);
    if (applyOrder)
      this.state.order = [
        ...state.map((saved: any) => saved.colId),
        ...this.state.order.filter(
          (field) => !state.some((saved: any) => saved.colId === field),
        ),
      ];
    void this.change();
    return true;
  }
  private applyState(saved: TableState) {
    if (saved.columnOrder)
      this.state.order = saved.columnOrder.orderedColIds.map((id) =>
        this.internalColumnId(id),
      );
    if (saved.columnVisibility)
      this.state.hidden = saved.columnVisibility.hiddenColIds;
    if (saved.columnSizing)
      for (const item of saved.columnSizing.columnSizingModel)
        if (item.width)
          this.state.widths[this.internalColumnId(item.colId)] = item.width;
    if (saved.columnPinning)
      this.state.pinned = {
        ...Object.fromEntries(
          saved.columnPinning.leftColIds.map((id) => [
            this.internalColumnId(id),
            "left",
          ]),
        ),
        ...Object.fromEntries(
          saved.columnPinning.rightColIds.map((id) => [
            this.internalColumnId(id),
            "right",
          ]),
        ),
      } as State["pinned"];
    if (saved.rowGroup) this.state.group = saved.rowGroup.groupColIds;
    if (saved.rowGroupExpansion) {
      if (this.engine instanceof RemoteDataEngine) {
        this.engine.restoreExpansionIds(
          saved.rowGroupExpansion.expandedRowGroupIds,
        );
        this.state.expandedGroups = [];
      } else
        this.state.expandedGroups =
          saved.rowGroupExpansion.expandedRowGroupIds.map((id) =>
            this.groupPath(id),
          );
    }
    if (saved.aggregation)
      this.state.aggregates = Object.fromEntries(
        saved.aggregation.aggregationModel
          .filter((item) => item.aggFunc !== "none")
          .map((item) => [item.colId, item.aggFunc]),
      );
    if (saved.pivot) {
      this.state.pivotMode = saved.pivot.pivotMode;
      this.state.pivot = saved.pivot.pivotColIds;
    }
    if (saved.sort)
      this.state.sort = saved.sort.sortModel.map((item) => [
        item.colId,
        item.sort,
      ]);
    if (saved.filter)
      this.state.filters = filterToConditions(saved.filter.filterModel);
    if (saved.pagination) {
      this.state.pageSize = saved.pagination.pageSize;
      this.grid.page = saved.pagination.page ?? 0;
    }
    if (saved.sideBar) this.state.panel = saved.sideBar.openToolPanel ?? "";
  }
  getState(): TableState {
    return {
      version: "perspective-1",
      columnOrder: {
        orderedColIds: this.state.order.map((id) => this.publicColumnId(id)),
      },
      columnSizing: {
        columnSizingModel: this.getColumnState().map(({ colId, width }) => ({
          colId,
          width,
        })),
      },
      columnVisibility: {
        hiddenColIds: this.state.hidden.map((id) => this.publicColumnId(id)),
      },
      columnPinning: {
        leftColIds: Object.keys(this.state.pinned)
          .filter((field) => this.state.pinned[field] === "left")
          .map((id) => this.publicColumnId(id)),
        rightColIds: Object.keys(this.state.pinned)
          .filter((field) => this.state.pinned[field] === "right")
          .map((id) => this.publicColumnId(id)),
      },
      rowGroup: { groupColIds: this.state.group },
      rowGroupExpansion: {
        expandedRowGroupIds:
          this.engine instanceof RemoteDataEngine
            ? this.engine.expandedNodeIds(this.state)
            : this.state.expandedGroups.map((path) =>
                this.groupId(JSON.parse(path)),
              ),
      },
      aggregation: {
        aggregationModel: Object.entries(this.state.aggregates).map(
          ([colId, aggFunc]) => ({ colId, aggFunc }),
        ),
      },
      pivot: { pivotMode: this.state.pivotMode, pivotColIds: this.state.pivot },
      sort: {
        sortModel: this.state.sort.map(([colId, sort]) => ({ colId, sort })),
      },
      filter: { filterModel: this.getFilterModel() },
      pagination: { page: this.grid.page, pageSize: this.state.pageSize },
      sideBar: {
        openToolPanel: this.state.panel,
        visible: !!this.options.sideBar,
      },
    };
  }
  getFilterModel() {
    return this.engine.request(this.state, 0, 1).filterModel;
  }
  setFilterModel(model: Record<string, any>) {
    this.state.filters = filterToConditions(model);
    void this.change();
  }
  async setColumnFilterModel(field: string, model: any) {
    this.state.filters = this.state.filters.filter(
      (filter) => filter.column !== field,
    );
    if (model)
      this.state.filters.push(...filterToConditions({ [field]: model }));
  }
  onFilterChanged() {
    void this.change();
  }
  isPivotMode() {
    return this.state.pivotMode;
  }
  setRowGroupColumns(fields: string[]) {
    this.state.group = fields;
    void this.change();
  }
  setColumnsVisible(fields: string[], visible: boolean) {
    fields = fields.map((field) => {
      const key = this.internalColumnId(field);
      return this.state.pivotMode &&
        key.includes("|") &&
        !key.startsWith("__ROW_PATH__")
        ? `__pivot_hidden__:${key}`
        : key;
    });
    this.state.hidden = this.state.hidden.filter(
      (field) => !fields.includes(field),
    );
    if (!visible) this.state.hidden.push(...fields);
    void this.change();
  }
  setColumnWidths(items: { key: string; newWidth: number }[]) {
    for (const item of items)
      this.state.widths[
        this.internalColumnId(
          typeof item.key === "string"
            ? item.key
            : (item.key as WorkspaceColumn).getColId(),
        )
      ] = item.newWidth;
    void this.change();
  }
  resetColumnState() {
    void this.grid.resetColumns();
  }
  resetColumnGroupState() {
    this.state.pivotExpandedGroups = [];
    void this.change();
  }
  getColumnGroupState() {
    return this.state.pivotExpandedGroups.map((groupId) => ({
      groupId,
      open: true,
    }));
  }
  setColumnGroupState(groups: { groupId: string; open: boolean }[]) {
    this.state.pivotExpandedGroups = groups
      .filter((group) => group.open)
      .map((group) => group.groupId);
    void this.change();
  }
  autoSizeAllColumns() {
    this.grid.autosize();
    void this.change();
  }
  autoSizeColumns(fields: string[]) {
    for (const field of fields)
      this.grid.autosize(this.internalColumnId(field));
    void this.change();
  }
  sizeColumnsToFit() {
    const columns = this.grid.display,
      total = columns.reduce(
        (total, column) =>
          total + (this.state.widths[column.key] ?? column.width),
        0,
      ),
      available = this.grid.el.clientWidth;
    for (const column of columns)
      this.state.widths[column.key] = Math.max(
        column.minWidth ?? 50,
        ((this.state.widths[column.key] ?? column.width) * available) / total,
      );
    void this.change();
  }
  openToolPanel(id: string) {
    this.state.panel = id;
    void this.change();
  }
  closeToolPanel() {
    this.state.panel = "";
    void this.change();
  }
  getOpenedToolPanel() {
    return this.state.panel;
  }
  async ensureIndexVisible(
    index: number,
    position: "top" | "bottom" | "middle" | "auto" = "auto",
  ) {
    await this.whenReady();
    await this.grid.ensureIndexVisible(index, position);
  }
  paginationGetPageSize() {
    return this.state.pageSize;
  }
  paginationGetCurrentPage() {
    return this.grid.page;
  }
  paginationGetRowCount() {
    return this.engine.total;
  }
  paginationGetTotalPages() {
    return Math.ceil(this.engine.total / this.state.pageSize);
  }
  paginationGoToPage(page: number) {
    this.grid.page = page;
    void this.change();
  }
  getCellRanges(): CellRange[] {
    return this.grid.ranges.map((range) => ({
      startRow: { rowIndex: range.start.row },
      endRow: { rowIndex: range.end.row },
      columns: (
        range.columns ??
        Array.from(
          { length: Math.abs(range.end.col - range.start.col) + 1 },
          (_, index) => Math.min(range.start.col, range.end.col) + index,
        )
      )
        .map((index) => this.getColumn(this.grid.display[index]?.key))
        .filter(Boolean),
    }));
  }
  addCellRange(range: any) {
    const indices = (range.columns ?? [])
      .map((field: any) =>
        this.grid.display.findIndex(
          (column) =>
            column.key ===
            this.internalColumnId(
              typeof field === "string" ? field : field.getColId(),
            ),
        ),
      )
      .filter((index: number) => index >= 0);
    if (!indices.length) return;
    this.grid.ranges.push({
      start: { row: range.rowStartIndex ?? 0, col: Math.min(...indices) },
      end: {
        row: range.rowEndIndex ?? this.engine.total - 1,
        col: Math.max(...indices),
      },
      columns: indices,
    });
    void this.grid.renderBody();
  }
  clearCellSelection() {
    this.grid.clearSelection();
  }
  async getData(
    options: { filtered?: boolean; displayed?: boolean; raw?: boolean } = {},
  ) {
    await this.whenReady();
    return options.raw
      ? this.engine.rawData(this.state)
      : options.displayed
        ? this.engine.visibleData(this.state)
        : this.engine.export(this.state);
  }
  async getSelectionSnapshot() {
    const selection = await this.grid.selectedData(),
      raw = await this.grid.selectedSourceData(
        this.options.rowModelType === "serverSide",
      );
    return {
      rows: selection.rows,
      rawRows: raw.rows as Row[],
      columns: selection.columns.map((field) => ({
        ...this.getColumnDef(field),
        field,
        cellDataType: this.getColumnDef(field)?.cellDataType || undefined,
      })),
      ranges: this.getCellRanges() as any,
      projection: await this.getChartProjection(),
    };
  }
  async getChartProjection(range?: any, model?: any) {
    await this.whenReady();
    const rangeColumns = [
        ...new Set<string>(
          (range?.columns ?? []).map((field: any) =>
            typeof field === "string" ? field : field.getColId(),
          ),
        ),
      ],
      selected = rangeColumns.map((field: string) => ({
        field,
        definition: this.getColumnDef(field),
      })),
      category =
        selected.find(({ field }: any) =>
          field.startsWith("ag-Grid-AutoColumn"),
        )?.field ??
        selected.find(
          ({ field, definition }: any) =>
            definition?.chartDataType === "category" ||
            definition?.chartDataType === "time" ||
            definition?.cellDataType === "text" ||
            definition?.cellDataType === "date" ||
            definition?.cellDataType === "dateString",
        )?.field,
      series = selected
        .filter(
          ({ definition }: any) =>
            definition?.chartDataType === "series" ||
            (definition?.cellDataType === "number" &&
              definition?.chartDataType !== "category"),
        )
        .map(({ field }: any) => field);
    const state = {
      ...this.state,
      aggregates: { ...this.state.aggregates },
      chartCategory:
        model?.category ??
        model?.categories?.[0] ??
        (rangeColumns.length
          ? (category ?? "AG-GRID-DEFAULT-CATEGORY")
          : this.state.chartCategory),
      chartCategories: model?.categories ?? this.state.chartCategories,
      chartSeries: [
        ...new Set<string>(
          model?.series ??
            (rangeColumns.length ? series : this.state.chartSeries),
        ),
      ],
      chartCategoryExplicit: !!(
        model?.category ||
        model?.categories ||
        rangeColumns.length
      ),
      chartSeriesExplicit: !!model?.series || !!rangeColumns.length,
      chartType: model?.chartType ?? this.state.chartType,
      chartOptions: {
        ...this.state.chartOptions,
        aggregation: model?.aggFunc ?? "none",
      },
    };
    if (model?.aggFunc && model.aggFunc !== "none")
      for (const field of state.chartSeries)
        state.aggregates[field] = model.aggFunc;
    const bounds = range
      ? {
          startRow:
            (typeof range.startRow === "number"
              ? range.startRow
              : range.startRow?.rowIndex) ??
            range.rowStartIndex ??
            0,
          endRow:
            (typeof range.endRow === "number"
              ? range.endRow
              : range.endRow?.rowIndex) ??
            range.rowEndIndex ??
            this.engine.total - 1,
        }
      : undefined;
    const projection = await this.engine.chartProjection(
      state,
      this.grid.display,
      bounds,
    );
    return {
      ...(projection ?? {
        data: await this.engine.chartData(
          state,
          bounds
            ? this.rows.slice(bounds.startRow, bounds.endRow + 1)
            : undefined,
        ),
        category: state.chartCategory,
        series: state.chartSeries,
        columns: this.engine.columns,
      }),
      pivotChart: this.state.pivotMode,
    };
  }
  applyTransactionAsync(transaction: any, callback?: Function) {
    void this.enqueue(async () => {
      const rows = [...this.engine.rows],
        id = (row: Row) =>
          this.options.getRowId?.({ data: row }) ?? row.id ?? row;
      for (const row of transaction.remove ?? []) {
        const index = rows.findIndex((candidate) => id(candidate) === id(row));
        if (index >= 0) rows.splice(index, 1);
      }
      for (const row of transaction.update ?? []) {
        const index = rows.findIndex((candidate) => id(candidate) === id(row));
        if (index >= 0) rows[index] = row;
      }
      rows.splice(
        transaction.addIndex ?? rows.length,
        0,
        ...(transaction.add ?? []),
      );
      if (transaction.add?.length || transaction.remove?.length)
        await this.engine.replace(rows, this.engine.columns);
      else await this.engine.update(rows);
      await this.refresh();
      this.emit("rowDataUpdated");
      callback?.({
        add: transaction.add,
        update: transaction.update,
        remove: transaction.remove,
      });
    });
  }
  flushAsyncTransactions() {
    return this.latestWork;
  }
  flushServerSideAsyncTransactions() {
    return this.latestWork;
  }
  refreshServerSide(options?: { purge?: boolean }) {
    if (!(this.engine instanceof RemoteDataEngine))
      throw new Error("Remote refresh requires a server-side datasource.");
    if (options?.purge !== false) this.engine.refresh();
    void this.change();
  }
  createRangeChart(options: any) {
    const chart = createTableChart(this, {
      ...options,
      onModelChange: (model: any) => {
        options.onModelChange?.(model);
        this.emit("chartOptionsChanged", {
          chartId: model.chartId,
          chartType: model.chartType,
          model,
          chartOptions: model.chartOptions ?? model.options ?? {},
        });
      },
    });
    this.charts.set(chart.chartId, chart);
    const destroy = chart.destroyChart.bind(chart);
    chart.destroyChart = () => {
      if (!this.charts.delete(chart.chartId)) return;
      destroy();
      this.emit("chartDestroyed", { chartId: chart.chartId });
    };
    this.options.createChartContainer?.(chart);
    this.emit("chartCreated", { chartId: chart.chartId });
    return chart;
  }
  updateChart(options: any) {
    const chart = this.charts.get(options.chartId);
    if (!chart) throw new Error(`Unknown chart: ${options.chartId}`);
    chart.update(options);
  }
  getChartModels() {
    return [...this.charts.values()].map((chart) => chart.getModel());
  }
  openChartToolPanel({ chartId }: any) {
    this.charts.get(chartId)?.openSettings(true);
  }
  closeChartToolPanel({ chartId }: any) {
    this.charts.get(chartId)?.openSettings(false);
  }
  downloadChart({ chartId, fileFormat = "png", fileName }: any) {
    return this.charts.get(chartId)?.export(fileFormat, fileName);
  }
  showNoRowsOverlay() {
    if (this.options.noRowsOverlayComponent && this.onPortalPanel) {
      this.grid.hideOverlay();
      this.emptyOverlay.hidden = false;
      this.emptyOverlay.style.top = `${this.grid.el.querySelector(".grid-header")?.clientHeight ?? this.grid.headerHeight}px`;
      this.onPortalPanel(
        this.options.noRowsOverlayComponent,
        { api: this, context: this.options.context },
        this.emptyOverlay,
      );
    } else this.grid.showNoRows();
  }
  hideOverlay() {
    this.emptyOverlay.hidden = true;
    this.grid.hideOverlay();
  }
  showLoadingOverlay() {
    this.emptyOverlay.hidden = true;
    this.grid.loading();
  }
  isDestroyed() {
    return this.destroyed;
  }
  private async exportRows() {
    await this.whenReady();
    const rows = await this.grid.projectRows(
      await this.engine.export(this.state),
    );
    return prepareTableExport({
      rows,
      display: this.grid.display,
      columns: this.engine.columns,
      state: this.state,
      format: (value, key, row) => this.format(value, key, row),
      definition: (key) => this.getColumnDef(key),
      width: (column) => {
        const index = this.grid.display.findIndex(
          (display) => display.key === column.key,
        );
        return this.grid.el
          .querySelector<HTMLElement>(
            `.grid-header-cell[data-display-index="${index}"]`,
          )
          ?.getBoundingClientRect().width;
      },
    });
  }
  async getDataAsCsv(options: any = {}) {
    return tableExportCsv(await this.exportRows(), options.columnSeparator);
  }
  async exportDataAsCsv(options: any = {}) {
    download(
      `${options.suppressCsvBom ? "" : "\uFEFF"}${await this.getDataAsCsv(options)}`,
      options.fileName ?? "export.csv",
      "text/csv",
    );
  }
  async exportDataAsExcel(options: any = {}) {
    const { default: ExcelJS } = await import("exceljs"),
      book = new ExcelJS.Workbook(),
      sheet = book.addWorksheet(options.sheetName ?? "Sheet1"),
      data = await this.exportRows();
    writeTableWorksheet(sheet, data);
    const bytes = await book.xlsx.writeBuffer();
    download(
      bytes as any,
      options.fileName ?? "export.xlsx",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    );
  }
  showContextMenu({ x, y, rowNode, column }: any) {
    this.contextMenu(
      [],
      column ? [column.getColId()] : [],
      x,
      y,
      rowNode
        ? {
            row: rowNode.rowIndex,
            col: this.grid.display.findIndex(
              (col) =>
                col.key === this.internalColumnId(column?.getColId() ?? ""),
            ),
          }
        : undefined,
    );
  }
  private contextMenu(
    rows: Row[],
    fields: string[],
    x: number,
    y: number,
    cell?: { row: number; col: number },
  ) {
    const node = cell ? this.getDisplayedRowAtIndex(cell.row) : undefined,
      column = cell
        ? this.getColumn(this.grid.display[cell.col]?.key)
        : undefined,
      params = {
        api: this,
        node,
        column,
        value: cell
          ? this.getCellValue({ rowNode: node, colKey: column })
          : undefined,
        defaultItems: [
          "copy",
          "copyWithHeaders",
          "separator",
          "chartRange",
          "export",
        ],
      };
    const entries =
      this.options.getContextMenuItems?.(params) ?? params.defaultItems;
    const convert = (entry: any): MenuItem => {
      if (entry === "separator") return "separator";
      if (typeof entry === "object")
        return {
          label: entry.name,
          action: entry.action,
          disabled: entry.disabled,
          checked: entry.checked,
          tooltip: entry.tooltip,
          shortcut: entry.shortcut,
          children: entry.subMenu?.map(convert),
        };
      if (entry === "autoSizeAll")
        return {
          label: "Autosize All Columns",
          action: () => this.autoSizeAllColumns(),
        };
      if (entry === "expandAll" || entry === "contractAll")
        return {
          label:
            entry === "expandAll"
              ? "Expand All Row Groups"
              : "Collapse All Row Groups",
          action: () =>
            this.engine
              .setDepth(
                this.state,
                entry === "expandAll" ? this.state.group.length : 0,
              )
              .then(() => this.change()),
        };
      if (
        entry === "copy" ||
        entry === "copyWithHeaders" ||
        entry === "copyWithGroupHeaders"
      )
        return {
          label:
            entry === "copy"
              ? "Copy"
              : entry === "copyWithGroupHeaders"
                ? "Copy with Group Headers"
                : "Copy with Headers",
          shortcut: "Ctrl+C",
          action: () =>
            this.grid.copy(entry !== "copy", entry === "copyWithGroupHeaders"),
        };
      if (entry === "export")
        return {
          label: "Export",
          children: [
            { label: "CSV Export", action: () => this.exportDataAsCsv() },
            { label: "Excel Export", action: () => this.exportDataAsExcel() },
          ],
        };
      if (entry === "chartRange" || entry === "pivotChart")
        return {
          label: entry === "pivotChart" ? "Pivot Chart" : "Chart Range",
          children: [
            "groupedColumn",
            "stackedColumn",
            "normalizedColumn",
            "groupedBar",
            "line",
            "area",
            "scatter",
            "bubble",
            "pie",
            "donut",
            "heatmap",
            "waterfall",
            "boxPlot",
            "treemap",
            "sunburst",
          ].map((chartType) => ({
            label: chartType,
            action: () =>
              this.createRangeChart({
                chartType,
                cellRange: {
                  columns: fields,
                  rowStartIndex: this.grid.ranges.at(-1)?.start.row,
                  rowEndIndex: this.grid.ranges.at(-1)?.end.row,
                },
              }),
          })),
        };
      throw new Error(`Unsupported context action: ${entry}`);
    };
    menu(entries.map(convert), x, y, { source: this.grid.el });
  }
  destroy() {
    if (this.destroyed) return;
    this.emit("gridPreDestroyed", { state: this.getState() });
    this.destroyed = true;
    this.paginationControl?.dispose();
    this.sourceNodes.clear();
    for (const chart of this.charts.values()) chart.destroyChart();
    this.grid.dispose();
    void this.engine.dispose();
    this.element.replaceChildren();
    this.listeners.clear();
    this.subscribers.clear();
  }
}
