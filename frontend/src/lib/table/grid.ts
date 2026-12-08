import type { DataEngine, State } from "./engine";
import { formatWorkspaceStatistic } from "./grid-aggregation";
import {
  cellColor,
  cellTitle,
  formatCell,
  formatExportCell,
  sourceRow,
  sourceValue,
  transposeIndexLabel,
} from "./grid-cells";
import { mountGridCheckbox } from "./grid-checkbox";
import { bindGridDrag, type GridDragPoint } from "./grid-drag";
import { gridIcon } from "./grid-icons";
import { type ColumnPopup, columnPopup } from "./grid-menus";
import { mountSparkline } from "./grid-sparklines";
import { menuTooltip } from "./grid-tooltip";
import "./grid.css";
import type { Column, Row } from "./model";
import { observeSavedTableTheme } from "./theme";
import { escapeHtml, icon, toast } from "./ui";

const canvasLimits = new WeakMap<Document, number>();
function maximumCanvasHeight(document: Document) {
  let height = canvasLimits.get(document);
  if (height) return height;
  const probe = document.createElement("div");
  probe.style.cssText =
    "position:fixed;left:-100px;top:0;width:1px;height:1000000000px;min-height:0;max-height:none;padding:0;border:0;visibility:hidden;pointer-events:none";
  document.body.append(probe);
  height = Math.floor(probe.getBoundingClientRect().height) || 16000000;
  probe.remove();
  canvasLimits.set(document, height);
  return height;
}
type Cell = { row: number; col: number };
type Range = { start: Cell; end: Cell; columns?: number[] };
const rangeColumns = (range: Range) =>
  range.columns ??
  Array.from(
    { length: Math.abs(range.start.col - range.end.col) + 1 },
    (_, index) => Math.min(range.start.col, range.end.col) + index,
  );
type SourceCellHandle = {
  update: (column: Column, row: Row, columns: Column[], decimals: number) => void;
  dispose: () => void;
};
type RenderedCell = {
  element: HTMLDivElement;
  signature: string;
  kind: string;
  generation: number;
  dispose?: () => void;
  refresh?: () => void;
  source?: SourceCellHandle;
  sparkline?: ReturnType<typeof mountSparkline>;
  checkbox?: ReturnType<typeof mountGridCheckbox>;
  changeTimer?: ReturnType<typeof setTimeout>;
};
type RenderedRow = {
  element: HTMLDivElement;
  cells: Map<string, RenderedCell>;
  signature: string;
  version: number;
  data?: Row;
};
type DisplayColumn = Column & {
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

export class WorkspaceGrid {
  readonly el = document.createElement("div");
  private head = document.createElement("div");
  private body = document.createElement("div");
  private canvas = document.createElement("div");
  private busy = document.createElement("div");
  display: DisplayColumn[] = [];
  ranges: Range[] = [];
  rows: Row[] = [];
  start = 0;
  page = 0;
  rowHeight = 32;
  headerHeight = 32;
  private dragging = false;
  private subtractingRange = false;
  private renderVersion = 0;
  private bodyGeneration = 0;
  private headerLoading = false;
  private disposed = false;
  private headerSignature = "";
  private statisticsKey = "";
  private statisticsTask?: Promise<void>;
  private statisticsRows?: { key: string; rows: Promise<Row[]> };
  private bodyCacheKey = "";
  private bodyCache = new Map<number, Row>();
  private bodyLoad?: Promise<void>;
  private renderedRows = new Map<string, RenderedRow>();
  private rowIndexes = new WeakMap<Row, number>();
  private rowIndexRevision = -1;
  private dragColumns: string[] = [];
  private secondaryKeys: string[] = [];
  private secondaryPaths = new Map<string, string[]>();
  private scrollFrame?: number;
  private scrollRow = 0;
  private previousScrollTop = 0;
  private resize: ResizeObserver;
  private popup?: ColumnPopup;
  private pointerController = new AbortController();
  private headerResizeMultiplier = 1;
  private sortTimer?: ReturnType<typeof setTimeout>;
  private headerTooltips = new AbortController();
  private removeTheme = () => {};
  private selectedRowKey?: string;
  private focusedCell?: Cell;
  private selectionAnchor?: Cell;
  private selectionMoved = false;
  private lastValues = new Map<string, number>();
  private groupCounts = new Map<string, number>();

  private flexWidths = new Map<string, number>();
  private copyFlashTimers = new Map<HTMLElement, ReturnType<typeof setTimeout>[]>();

  constructor(
    readonly engine: DataEngine,
    readonly state: State,
    readonly actions: GridActions,
  ) {
    this.el.className = "workspace-grid workspace-table-theme";
    this.el.setAttribute("role", "grid");
    this.el.tabIndex = 0;
    if (!this.actions.capabilities?.inheritTheme)
      this.removeTheme = observeSavedTableTheme(this.el);
    this.el.setAttribute("aria-label", "Data table");
    this.el.setAttribute("aria-multiselectable", "true");
    this.head.className = "grid-header";
    this.head.setAttribute("role", "row");
    this.body.className = "grid-scroll";
    this.canvas.className = "grid-canvas";
    this.busy.className = "grid-overlay";
    this.busy.textContent = "Loading...";
    this.busy.setAttribute("role", "status");
    this.body.append(this.canvas);
    this.el.append(this.head, this.body, this.busy);
    this.body.addEventListener("scroll", () => {
      this.head.scrollLeft = this.body.scrollLeft;
      const top = this.body.scrollTop;
      if (top === this.previousScrollTop) return;
      this.previousScrollTop = top;
      const row = Math.floor(this.logicalScrollTop() / this.rowHeight);
      if (row === this.scrollRow && !this.stretchOffset()) return;
      this.scrollRow = row;
      this.scheduleBody();
    });
    this.el.addEventListener("pointerdown", (event) => this.pointerDown(event));
    this.el.addEventListener("pointerover", (event) => this.pointerOver(event));
    document.addEventListener(
      "pointerup",
      () => {
        if (this.dragging) {
          this.dragging = false;
          if (this.subtractingRange) {
            this.subtractLastRange();
            this.subtractingRange = false;
            this.paintSelection();
          }
          void this.statistics();
        }
      },
      { signal: this.pointerController.signal },
    );
    document.addEventListener("pointercancel", () => (this.dragging = false), {
      signal: this.pointerController.signal,
    });
    this.el.addEventListener("dblclick", (event) => {
      const cell = this.locate(event.target);
      if (cell && this.actions.capabilities?.editable) {
        this.beginEdit(cell);
        return;
      }
      if (cell && !this.actions.capabilities?.suppressCellSelection) {
        this.ranges = [
          {
            start: { row: cell.row, col: 0 },
            end: { row: cell.row, col: this.display.length - 1 },
          },
        ];
        this.paintSelection();
        void this.statistics();
        if (
          this.display[cell.col]?.key.startsWith("__ROW_PATH__") &&
          !(event.target as Element).closest(".group-toggle")
        )
          (
            this.canvas.querySelector(
              `.grid-cell[data-row="${cell.row}"][data-col="${cell.col}"] .group-toggle`,
            ) as HTMLButtonElement | null
          )?.click();
      }
    });
    this.el.addEventListener("click", (event) => {
      const cell = this.locate(event.target);
      if (cell && !this.selectionMoved) {
        this.selectRow(cell.row, event.ctrlKey || event.metaKey);
        this.ranges = [];
        this.paintSelection();
        void this.statistics();
      }
    });
    this.el.addEventListener("keydown", (event) => this.keydown(event));
    document.addEventListener("keyup", () => (this.headerResizeMultiplier = 1), {
      signal: this.pointerController.signal,
    });
    const bodyFocus = () => {
      const active = (this.el.getRootNode() as Document | ShadowRoot).activeElement;
      this.el.classList.toggle(
        "grid-body-focused",
        active === this.el || (!!active && this.canvas.contains(active)),
      );
    };
    this.el.addEventListener("focusin", bodyFocus);
    this.el.addEventListener("focusout", () => queueMicrotask(bodyFocus));
    document.addEventListener(
      "openbb-grid-drag-visibility",
      (event) => {
        if ((event as CustomEvent<State>).detail === this.state)
          void this.render().catch((error) => this.error(error));
      },
      { signal: this.pointerController.signal },
    );
    this.el.addEventListener("contextmenu", (event) => {
      const cell = this.locate(event.target);
      if (
        event.ctrlKey ||
        event.metaKey ||
        this.actions.capabilities?.suppressContextMenu ||
        (!cell && !(event.target as Element).closest(".grid-scroll"))
      )
        return;
      event.preventDefault();
      if (cell && this.actions.capabilities?.suppressCellSelection) {
        this.focusedCell = cell;
        this.el.focus({ preventScroll: true });
        this.paintSelection();
      }
      if (
        cell &&
        !this.selected(cell.row, cell.col) &&
        !this.actions.capabilities?.suppressCellSelection
      ) {
        this.ranges = [{ start: cell, end: cell }];
        this.paintSelection();
      }
      void this.selectedData().then(({ rows, columns }) =>
        this.actions.context(rows, columns, event.clientX, event.clientY, cell),
      );
    });
    this.resize = new ResizeObserver(() => {
      if (this.engine.view) {
        if (this.fitPinnedViewport()) {
          void this.actions.change();
          return;
        }
        this.calculateFlexWidths();
        if (this.head.firstElementChild) this.layoutWidths();
        void this.renderBody().catch((error) => this.error(error));
      }
    });
    this.resize.observe(this.body);
  }

  loading() {
    this.busy.hidden = false;
    this.busy.textContent = "Loading...";
  }
  showNoRows() {
    this.busy.hidden = false;
    this.busy.textContent = "No rows to display";
  }
  hideOverlay() {
    this.busy.hidden = true;
  }
  error(error: unknown) {
    this.busy.hidden = false;
    this.busy.textContent = error instanceof Error ? error.message : String(error);
    this.el.dataset.error = "true";
  }

  async render(reset = false) {
    const version = ++this.renderVersion;
    this.bodyGeneration++;
    this.headerLoading = true;
    const previousColumns = this.display;
    if (reset) {
      this.body.scrollTop = 0;
      this.page = 0;
      this.selectedRowKey = undefined;
      this.focusedCell = undefined;
      this.clearSelection();
    }
    if (!this.renderedRows.size) {
      this.busy.hidden = false;
      this.busy.textContent = "Loading...";
    }
    delete this.el.dataset.error;
    const { paths } = await this.engine.describe(this.state);
    if (this.state.pivotMode) {
      const keys = new Map(
        paths.map((path) => [
          this.engine.chartFieldId(
            this.state,
            path.split("|").at(-1)!,
            path.split("|").slice(0, -1),
          ),
          path,
        ]),
      );
      this.state.sort = this.state.sort.map(([field, direction]) => [
        keys.get(field) ?? field,
        direction,
      ]);
      this.state.secondaryOrder = this.state.secondaryOrder?.map(
        (field) => keys.get(field) ?? field,
      );
    }

    if (this.disposed || version !== this.renderVersion) return;
    let columns = paths
      .filter(
        (path) =>
          path !== "__ROW_PATH__" &&
          (this.state.pivotMode
            ? !this.state.hidden.includes(`__pivot_hidden__:${path}`)
            : !this.state.hidden.includes(path.split("|").at(-1)!)),
      )
      .map((key) => {
        const field = key.split("|").at(-1)!;
        const col = this.engine.columns.find((c) => c.field === field) ?? {
          field,
          label: field,
          type: "float" as const,
          width: 150,
        };
        const label =
          this.state.transpose && /^\d{4}-\d{2}-\d{2}$/.test(col.label)
            ? col.label.slice(0, 4)
            : col.label;
        if (col.field.toLowerCase() === "index") {
          col.minWidth = 120;
          col.maxWidth = 500;
        }
        const pivotPath = this.state.pivotMode
          ? key.split("|").slice(0, -1)
          : undefined;
        return {
          ...col,
          key,
          pivotPath,
          exportRaw:
            col.exportRaw ||
            this.state.formulas.some((formula) => formula.name === field),
          formulaId: this.state.formulas.find((formula) => formula.name === field)?.id,
          headerPath: pivotPath
            ? pivotPath.map((value, index) =>
                value === "null" &&
                this.engine.columns.find(
                  (column) => column.field === this.state.pivot[index],
                )?.type !== "string"
                  ? ""
                  : value,
              )
            : col.groupPath,
          label: this.state.aggregates[field]
            ? `${this.state.aggregates[field]}(${label})`
            : label,
        } as DisplayColumn;
      });
    this.secondaryKeys = [];
    this.secondaryPaths.clear();
    if (this.state.pivotMode) {
      const fields = Object.keys(this.state.aggregates).filter((field) =>
        columns.some((column) => column.field === field),
      );
      const seen = new Set<string>();
      const ordered = [...columns].sort((a, b) => {
        if (this.engine.server) return 0;
        for (const [index, value] of (a.headerPath ?? []).entries()) {
          const other = b.headerPath?.[index] ?? "";
          if (value !== other) return value < other ? -1 : 1;
        }
        return fields.indexOf(a.field) - fields.indexOf(b.field);
      });
      for (const column of ordered) {
        const path = column.pivotPath ?? [];
        for (const depth of path.keys()) {
          if (!depth || this.engine.server) continue;
          const prefix = path.slice(0, depth);
          const id = JSON.stringify(prefix);
          if (seen.has(id)) continue;
          seen.add(id);
          for (const field of fields) {
            const key = `__pivot_total_${id}|${field}`;
            this.secondaryKeys.push(key);
            this.secondaryPaths.set(key, prefix);
          }
        }
        this.secondaryKeys.push(column.key);
        this.secondaryPaths.set(column.key, path);
      }
    }
    if (this.state.pivotMode && this.state.pivot.length > 1 && !this.engine.server) {
      const projected: DisplayColumn[] = [];
      const seen = new Set<string>();
      for (const column of columns) {
        const path = column.pivotPath ?? [];
        let depth = 0;
        for (const level of path.keys())
          if (
            level < path.length - 1 &&
            !this.state.pivotExpandedGroups.includes(
              JSON.stringify(path.slice(0, level + 1)),
            )
          ) {
            depth = level + 1;
            break;
          }
        if (!depth) {
          projected.push(column);
          continue;
        }
        const prefix = path.slice(0, depth);
        const key = `__pivot_total_${JSON.stringify(prefix)}|${column.field}`;
        if (seen.has(key)) continue;
        seen.add(key);
        projected.push({
          ...column,
          key,
          pivotPath: prefix,
          headerPath: prefix.map((value, index) =>
            value === "null" &&
            this.engine.columns.find(
              (column) => column.field === this.state.pivot[index],
            )?.type !== "string"
              ? ""
              : value,
          ),
          totalDepth: depth,
          totalSourceKey: [...prefix, column.field].join("|"),
        });
      }
      columns = projected;
    }
    if (this.state.pivotMode && this.state.pivot.length && !this.engine.server) {
      const fields = Object.keys(this.state.aggregates);
      columns.sort((a, b) => {
        for (const [index, value] of (a.headerPath ?? []).entries()) {
          const other = b.headerPath?.[index] ?? "";
          if (value !== other) return value < other ? -1 : 1;
        }
        return fields.indexOf(a.field) - fields.indexOf(b.field);
      });
    }
    if (this.state.group.length) {
      const grouped: DisplayColumn[] = this.engine.server
        ? this.state.group.map((field, groupLevel) => ({
            key: `__ROW_PATH__|${field}`,
            field: `__ROW_PATH__${groupLevel}`,
            label: this.engine.columns.find((c) => c.field === field)?.label ?? field,
            type: "string",
            width: 200,
            groupLevel,
          }))
        : [
            {
              key: "__ROW_PATH__",
              field: "__ROW_PATH__",
              label: "Group",
              type: "string",
              width: 200,
            },
          ];
      columns.unshift(...grouped);
      this.groupCounts.clear();
      for (const row of await this.engine.rawData(this.state)) {
        const path: unknown[] = [];
        for (const field of this.state.group) {
          const definition = this.engine.columns.find(
            (column) => column.field === field,
          );
          const type = definition?.type;
          const value = sourceValue(row[field], definition ?? {});
          path.push(
            type === "string"
              ? value == null || value === ""
                ? ""
                : typeof value === "object"
                  ? JSON.stringify(value)
                  : String(value)
              : type === "date"
                ? value == null
                  ? "-"
                  : value instanceof Date
                    ? value.toISOString().slice(0, 10)
                    : typeof value === "number"
                      ? new Date(value).toISOString().slice(0, 10)
                      : String(value).slice(0, 10)
                : value,
          );
          const key = JSON.stringify(path);
          this.groupCounts.set(key, (this.groupCounts.get(key) ?? 0) + 1);
        }
      }
    }
    const order = this.state.pivotMode
      ? this.state.secondaryOrder
      : this.state.order.some((key) => key.startsWith("__ROW_PATH__"))
        ? this.state.order
        : undefined;
    if (order) {
      const positions = new Map(order.map((key, index) => [key, index]));
      columns.sort(
        (a, b) =>
          (positions.get(a.key) ?? Number.POSITIVE_INFINITY) -
          (positions.get(b.key) ?? Number.POSITIVE_INFINITY),
      );
    }
    this.display = [
      ...columns.filter((c) => this.pinSide(c) === "left"),
      ...columns.filter((c) => !this.pinSide(c)),
      ...columns.filter((c) => this.pinSide(c) === "right"),
    ];
    this.calculateFlexWidths();
    if (this.fitPinnedViewport()) {
      this.display = [
        ...this.display.filter((column) => this.pinSide(column) === "left"),
        ...this.display.filter((column) => !this.pinSide(column)),
        ...this.display.filter((column) => this.pinSide(column) === "right"),
      ];
      this.calculateFlexWidths();
      queueMicrotask(() => void this.actions.change());
    }
    if (
      !reset &&
      previousColumns.length &&
      previousColumns.some((column, index) => column.key !== this.display[index]?.key)
    ) {
      const identity = (column: DisplayColumn) =>
        column.formulaId ? `formula_${column.formulaId}` : column.key;
      const positions = new Map(
        this.display.map((column, index) => [identity(column), index]),
      );
      const mapped = (index: number) =>
        previousColumns[index]
          ? positions.get(identity(previousColumns[index]))
          : undefined;
      this.ranges = this.ranges.flatMap((range) => {
        const columns = rangeColumns(range)
          .map(mapped)
          .filter((index): index is number => index !== undefined)
          .sort((a, b) => a - b);
        if (!columns.length) return [];
        return [
          {
            start: {
              row: range.start.row,
              col: mapped(range.start.col) ?? columns[0],
            },
            end: {
              row: range.end.row,
              col: mapped(range.end.col) ?? columns.at(-1)!,
            },
            columns,
          },
        ];
      });
      if (this.focusedCell) {
        const col = mapped(this.focusedCell.col);
        this.focusedCell = col === undefined ? undefined : { ...this.focusedCell, col };
      }
      if (this.selectionAnchor) {
        const col = mapped(this.selectionAnchor.col);
        this.selectionAnchor =
          col === undefined ? undefined : { ...this.selectionAnchor, col };
      }
    }
    this.el.setAttribute("aria-rowcount", String(this.engine.total));
    this.el.setAttribute("aria-colcount", String(this.display.length));
    const headerSignature = JSON.stringify([
      this.display,
      this.state.sort,
      this.state.filters,
      this.headerHeight,
      this.state.pinned,
      this.state.widths,
      this.state.pivotExpandedGroups,
    ]);
    if (this.headerSignature !== headerSignature) {
      this.renderHeader();
      this.headerSignature = headerSignature;
    } else this.layoutWidths();
    this.headerLoading = false;
    await this.renderBody();
    if (this.disposed || version !== this.renderVersion) return;
    this.el.dataset.ready = "true";
    this.busy.hidden = this.engine.total > 0;
  }

  private startHeaderDrag(event: DragEvent, keys: string[]) {
    this.dragColumns = keys;
    const fields = [
      ...new Set(
        keys.map(
          (key) =>
            this.display.find((column) => column.key === key)?.field ??
            key.split("|").at(-1)!,
        ),
      ),
    ];
    event.dataTransfer?.setData("text/plain", fields[0]);
    event.dataTransfer?.setData("application/x-openbb-columns", JSON.stringify(fields));
  }
  private bindHeaderPointerDrag(handle: HTMLElement, keys: string[], label: string) {
    const fields = [
      ...new Set(
        keys.map(
          (key) =>
            this.display.find((column) => column.key === key)?.field ??
            key.split("|").at(-1)!,
        ),
      ),
    ];
    const scope =
      this.el.closest<HTMLElement>(".grid-frame") ?? this.el.parentElement ?? this.el;
    const startingPin = this.state.pinned[keys[0]];
    let outside = false;
    let initialHidden: string[] = [];
    let scroll: ReturnType<typeof setInterval> | undefined;
    let point: GridDragPoint | undefined;
    let failedScroll = 0;
    let scrollTicks = 0;
    let scrollDirection = 0;
    let edge: "left" | "right" | undefined;
    const clearHighlight = () => {
      for (const header of this.head.querySelectorAll(
        ".table-header-highlight-before,.table-header-highlight-after",
      ))
        header.classList.remove(
          "table-header-highlight-before",
          "table-header-highlight-after",
        );
    };
    const targetAt = (x: number) =>
      [...this.head.querySelectorAll<HTMLElement>(".grid-header-cell")].find(
        (header) => {
          const box = header.getBoundingClientRect();
          return (
            x >= box.left &&
            x < box.right &&
            box.right > this.head.getBoundingClientRect().left &&
            box.left < this.head.getBoundingClientRect().right
          );
        },
      );
    const updateHidden = (hide: boolean) => {
      const hiddenKeys = keys
        .filter((key) => !key.startsWith("__ROW_PATH__"))
        .map((key) => (this.state.pivotMode ? `__pivot_hidden__:${key}` : key));
      this.state.hidden = this.state.hidden.filter((key) => !hiddenKeys.includes(key));
      this.state.hidden.push(
        ...(hide
          ? hiddenKeys
          : initialHidden.filter((key) => hiddenKeys.includes(key))),
      );
      void this.actions.change();
    };
    bindGridDrag(handle, {
      scope,
      label,
      fields,
      zone: "header",
      start: () => {
        initialHidden = [...this.state.hidden];
        this.dragColumns = keys;
        scroll = setInterval(() => {
          if (!point || outside || !this.el.contains(point.target)) return;
          const hovered = targetAt(point.event.clientX);
          const hoveredColumn = hovered
            ? this.display[Number(hovered.dataset.displayIndex)]
            : undefined;
          if (hoveredColumn && this.pinSide(hoveredColumn)) {
            failedScroll = 0;
            edge = undefined;
            return;
          }
          const bounds = this.body.getBoundingClientRect();
          const left = this.display
            .filter((column) => this.pinSide(column) === "left")
            .reduce((sum, column) => sum + this.width(column), 0);
          const right = this.display
            .filter((column) => this.pinSide(column) === "right")
            .reduce((sum, column) => sum + this.width(column), 0);
          const direction =
            point.event.clientX < bounds.left + left + 50
              ? -1
              : point.event.clientX > bounds.right - right - 50
                ? 1
                : 0;
          if (!direction) {
            failedScroll = 0;
            scrollTicks = 0;
            scrollDirection = 0;
            edge = undefined;
            point.setIcon?.("move");
            return;
          }
          if (direction !== scrollDirection) {
            scrollDirection = direction;
            scrollTicks = 0;
            failedScroll = 0;
            edge = undefined;
          }
          scrollTicks++;
          const before = this.body.scrollLeft;
          this.body.scrollLeft += direction * Math.min(100, 10 + scrollTicks * 5);
          if (before === this.body.scrollLeft) {
            failedScroll++;
            if (failedScroll > 7) edge = direction < 0 ? "left" : "right";
          } else failedScroll = 0;
          point.setIcon?.(
            failedScroll > 8 ? "pinned" : direction < 0 ? "left" : "right",
            failedScroll <= 8,
          );
        }, 100);
      },
      move: (next) => {
        point = next;
        const isOutside = !this.el.contains(next.target) && !next.accepted;
        if (isOutside !== outside) {
          outside = isOutside;
          updateHidden(outside);
        }
        clearHighlight();
        if (outside) return "hide";
        const zone = next.target?.closest<HTMLElement>(".native-column-drop-section");
        if (zone)
          return zone.dataset.zone === "value"
            ? "aggregate"
            : zone.dataset.zone === "pivot"
              ? "pivot"
              : "group";
        if (next.target?.closest(".native-row-group-panel")) return "group";
        if (this.el.contains(next.target)) {
          const target = targetAt(next.event.clientX);
          if (target) {
            const column = this.display[Number(target.dataset.displayIndex)];
            if (!keys.includes(column.key))
              target.classList.add(
                next.event.clientX <
                  target.getBoundingClientRect().left +
                    target.getBoundingClientRect().width / 2
                  ? "table-header-highlight-before"
                  : "table-header-highlight-after",
              );
            const targetPin = this.pinSide(column);
            if (targetPin) return targetPin !== startingPin ? "pinned" : "move";
          }
          const bounds = this.body.getBoundingClientRect();
          const direction =
            next.event.clientX < bounds.left + 50
              ? "left"
              : next.event.clientX > bounds.right - 50
                ? "right"
                : undefined;
          if (direction)
            return {
              icon: failedScroll > 8 ? "pinned" : direction,
              shake: failedScroll <= 8,
            };
          return edge ? "pinned" : "move";
        }
        return next.accepted ? "move" : "notAllowed";
      },
      drop: (next) => {
        if (!this.el.contains(next.target)) return false;
        const target = targetAt(next.event.clientX);
        if (!target) return true;
        const column = this.display[Number(target.dataset.displayIndex)];
        const pin = edge ?? this.pinSide(column);
        if (keys.includes(column.key)) {
          for (const key of keys)
            if (pin) this.state.pinned[key] = pin;
            else delete this.state.pinned[key];
          void this.actions.change();
          return true;
        }
        const groupTarget = handle.classList.contains("grid-header-group-cell")
          ? [
              ...this.head.querySelectorAll<HTMLElement>(
                ".grid-header-group-cell[role=columnheader]",
              ),
            ].find(
              (group) =>
                group.dataset.level === handle.dataset.level &&
                next.event.clientX >= group.getBoundingClientRect().left &&
                next.event.clientX < group.getBoundingClientRect().right,
            )
          : undefined;
        const targetKeys = groupTarget
          ? this.headerGroupKeys(
              Number(groupTarget.dataset.start),
              Number(groupTarget.dataset.end),
              Number(groupTarget.dataset.level),
            )
          : [column.key];
        const targetBounds = (groupTarget ?? target).getBoundingClientRect();
        const after = next.event.clientX >= targetBounds.left + targetBounds.width / 2;
        const order = this.state.pivotMode
          ? (this.state.secondaryOrder ?? [
              ...this.display
                .filter((col) => col.key.startsWith("__ROW_PATH__"))
                .map((col) => col.key),
              ...this.secondaryKeys,
            ])
          : this.state.order;
        const remaining = order.filter((key) => !keys.includes(key));
        const indices = targetKeys
          .map((key) => remaining.indexOf(key))
          .filter((index) => index >= 0);
        const index = indices.length
          ? after
            ? Math.max(...indices) + 1
            : Math.min(...indices)
          : remaining.length;
        this.moveHeaders(keys, column.key, pin, index);
        return true;
      },
      end: () => {
        clearInterval(scroll);
        clearHighlight();
        this.dragColumns = [];
      },
    });
  }
  private headerGroupKeys(start: number, end: number, level: number) {
    const columns = this.display.slice(start, end);
    if (this.state.pivotMode) {
      const prefix = columns[0].pivotPath?.slice(0, level + 1);
      if (prefix)
        return this.secondaryKeys.filter((key) =>
          prefix.every((part, index) => this.secondaryPaths.get(key)?.[index] === part),
        );
    }
    return columns.map((column) => column.key);
  }
  private moveHeaders(
    keys: string[],
    target: string,
    pin: "left" | "right" | undefined,
    insertion?: number,
  ) {
    if (!keys.length || keys.includes(target)) return;
    let order: string[];
    if (this.state.pivotMode) {
      const initial = [
        ...this.display
          .filter((column) => column.key.startsWith("__ROW_PATH__"))
          .map((column) => column.key),
        ...this.secondaryKeys,
      ];
      order = this.state.secondaryOrder ??= initial;
      for (const key of initial) if (!order.includes(key)) order.push(key);
    } else {
      const missingGroups = this.display
        .filter(
          (column) =>
            column.key.startsWith("__ROW_PATH__") &&
            !this.state.order.includes(column.key),
        )
        .map((column) => column.key);
      this.state.order.unshift(...missingGroups);
      order = this.state.order;
    }
    for (const key of [...keys, target]) if (!order.includes(key)) order.push(key);
    const targetIndex = insertion ?? order.indexOf(target);
    const moving = new Set(keys);
    const ordered = order.filter((key) => moving.has(key));
    const remaining = order.filter((key) => !moving.has(key));
    remaining.splice(targetIndex, 0, ...ordered);
    order.splice(0, order.length, ...remaining);
    for (const key of keys)
      if (pin) this.state.pinned[key] = pin;
      else delete this.state.pinned[key];
    return this.actions.change();
  }

  private width(col: DisplayColumn) {
    return (
      this.state.widths[col.key] ??
      this.state.widths[
        this.engine.chartFieldId(this.state, col.field, col.pivotPath)
      ] ??
      this.state.widths[col.field] ??
      (this.pinSide(col) ? this.state.flexPinnedWidths?.[col.key] : undefined) ??
      this.flexWidths.get(col.key) ??
      col.width
    );
  }
  private calculateFlexWidths() {
    this.state.flexPinnedWidths ??= {};
    for (const column of this.display)
      if (column.flex) {
        if (this.pinSide(column) && this.flexWidths.has(column.key))
          this.state.flexPinnedWidths[column.key] = this.flexWidths.get(column.key)!;
        if (!this.pinSide(column)) delete this.state.flexPinnedWidths[column.key];
      }
    this.flexWidths.clear();
    const flexible = this.display.filter(
      (column) =>
        column.flex &&
        this.state.widths[column.key] === undefined &&
        this.state.widths[column.field] === undefined &&
        !this.pinSide(column),
    );
    if (!flexible.length) return;
    let remaining = Math.max(
      0,
      this.body.clientWidth -
        this.display
          .filter((column) => !flexible.includes(column))
          .reduce((total, column) => total + this.width(column), 0),
    );
    let pending = [...flexible];
    while (pending.length) {
      const weight = pending.reduce((total, column) => total + column.flex!, 0);
      const constrained = pending.filter((column) => {
        const width = (remaining * column.flex!) / weight;
        return (
          width < (column.minWidth ?? 50) ||
          width > (column.maxWidth ?? Number.POSITIVE_INFINITY)
        );
      });
      if (!constrained.length) {
        let used = 0;
        let consumedWeight = 0;
        for (const column of pending) {
          consumedWeight += column.flex!;
          const next = Math.round((remaining * consumedWeight) / weight);
          const width = next - used;
          this.flexWidths.set(column.key, width);
          used = next;
        }
        break;
      }
      for (const column of constrained) {
        const width = Math.max(
          column.minWidth ?? 50,
          Math.min(
            column.maxWidth ?? Number.POSITIVE_INFINITY,
            (remaining * column.flex!) / weight,
          ),
        );
        this.flexWidths.set(column.key, width);
        remaining = Math.max(0, remaining - width);
      }
      pending = pending.filter((column) => !constrained.includes(column));
    }
  }
  private fitPinnedViewport() {
    const viewport = this.body.clientWidth;
    if (viewport <= 50) return false;
    const left = this.display.filter((column) => this.pinSide(column) === "left");
    const right = this.display.filter((column) => this.pinSide(column) === "right");
    let excess =
      [...left, ...right].reduce((sum, column) => sum + this.width(column), 0) -
      (viewport - 50);
    let index = 0;
    let changed = false;
    while (excess > 0 && (index < left.length || index < right.length)) {
      for (const column of [right[index], left[index]])
        if (column && excess > 0) {
          excess -= this.width(column);
          delete this.state.pinned[column.key];
          if (!this.state.pivotMode) delete this.state.pinned[column.field];
          changed = true;
        }
      index++;
    }
    return changed;
  }
  private setGroupWidths(columns: DisplayColumn[], initial: number[], target: number) {
    const weights = new Map(
      columns.map((column, index) => [column.key, initial[index]]),
    );
    let pending = [...columns];
    let remaining = target;
    while (pending.length) {
      const total = pending.reduce((sum, column) => sum + weights.get(column.key)!, 0);
      const constrained = pending.filter((column) => {
        const width = (remaining * weights.get(column.key)!) / total;
        return (
          width < (column.minWidth ?? 50) ||
          width > (column.maxWidth ?? Number.POSITIVE_INFINITY)
        );
      });
      if (!constrained.length) {
        let used = 0;
        let weight = 0;
        for (const column of pending) {
          weight += weights.get(column.key)!;
          const next = Math.round((remaining * weight) / total);
          this.state.widths[column.key] = next - used;
          used = next;
        }
        break;
      }
      for (const column of constrained) {
        const width = Math.max(
          column.minWidth ?? 50,
          Math.min(
            column.maxWidth ?? Number.POSITIVE_INFINITY,
            (remaining * weights.get(column.key)!) / total,
          ),
        );
        this.state.widths[column.key] = width;
        remaining -= width;
      }
      pending = pending.filter((column) => !constrained.includes(column));
    }
  }
  private totalWidth() {
    return this.display.reduce((sum, col) => sum + this.width(col), 0);
  }
  private layoutWidths() {
    const width = `${this.totalWidth()}px`;
    this.head.querySelector<HTMLElement>(".grid-header-inner")!.style.width = width;
    this.canvas.style.width = width;
    for (const [index, column] of this.display.entries()) {
      const header = this.head.querySelector<HTMLElement>(
        `[data-display-index="${index}"]`,
      );
      if (header) {
        header.classList.toggle("native-pinned", !!this.pinSide(column));
        const height = header.style.height;
        header.style.cssText = `width:${this.width(column)}px;${this.pinStyle(column)}`;
        header.style.height = height;
      }
      for (const cell of this.canvas.querySelectorAll<HTMLElement>(
        `[data-col="${index}"]`,
      )) {
        cell.classList.toggle("native-pinned", !!this.pinSide(column));
        const padding = cell.style.paddingLeft;
        cell.style.cssText = `width:${this.width(column)}px;${this.pinStyle(column)}`;
        if (padding) cell.style.paddingLeft = padding;
      }
    }
    for (const group of this.head.querySelectorAll<HTMLElement>(
      ".grid-header-group-cell",
    )) {
      const start = Number(group.dataset.start);
      const end = Number(group.dataset.end);
      group.classList.toggle("native-pinned", !!this.pinSide(this.display[start]));
      group.style.width = `${this.display.slice(start, end).reduce((sum, col) => sum + this.width(col), 0)}px`;
    }
  }
  private pinSide(col: DisplayColumn) {
    return (
      this.state.pinned[col.key] ??
      this.state.pinned[
        this.engine.chartFieldId(this.state, col.field, col.pivotPath)
      ] ??
      (!this.state.pivotMode ? this.state.pinned[col.field] : undefined)
    );
  }
  private pinStyle(col: DisplayColumn) {
    const side = this.pinSide(col);
    if (!side) return "";
    const items = side === "left" ? this.display : [...this.display].reverse();
    let offset = 0;
    for (const c of items) {
      if (c.key === col.key) break;
      if (this.pinSide(c) === side) offset += this.width(c);
    }
    return `position:sticky;${side}:${offset}px;z-index:3;`;
  }

  renderHeader() {
    this.headerTooltips.abort();
    this.headerTooltips = new AbortController();
    this.head.replaceChildren();
    const headerHeight =
      this.state.period.toLowerCase() === "quarter" && this.state.transpose
        ? 22
        : this.headerHeight;
    this.head.style.setProperty("--grid-header-row-height", `${headerHeight}px`);
    this.head.style.setProperty("--grid-width", `${this.totalWidth()}px`);
    const inner = document.createElement("div");
    inner.className = "grid-header-inner";
    inner.style.width = `${this.totalWidth()}px`;
    const depth = Math.max(
      0,
      ...this.display.map((col) => col.headerPath?.length ?? 0),
      this.state.pivotMode && this.display.some((col) => col.headerPath?.length)
        ? this.state.pivot.length
        : 0,
    );
    this.head.style.height = `${(depth + 1) * headerHeight + 1}px`;
    inner.style.height = `${(depth + 1) * headerHeight}px`;
    for (const level of Array.from({ length: depth }, (_, index) => index)) {
      const row = document.createElement("div");
      row.className = "grid-header-group-row";
      row.style.top = `${level * headerHeight}px`;
      row.style.height = `${headerHeight}px`;
      row.setAttribute("role", "row");
      for (const [start, col] of this.display.entries()) {
        const path = col.headerPath ?? [];
        const previous = this.display[start - 1];
        if (
          path[level] !== undefined &&
          previous &&
          previous.headerPath?.slice(0, level + 1).join("\u0000") ===
            path.slice(0, level + 1).join("\u0000") &&
          this.pinSide(previous) === this.pinSide(col)
        )
          continue;
        let end = start + 1;
        if (path[level] !== undefined)
          while (
            end < this.display.length &&
            this.display[end].headerPath?.slice(0, level + 1).join("\u0000") ===
              path.slice(0, level + 1).join("\u0000") &&
            this.pinSide(this.display[end]) === this.pinSide(col)
          )
            end++;
        const group = document.createElement("div");
        group.className = `grid-header-group-cell ${this.pinSide(col) ? "native-pinned" : ""} ${path[level] === undefined ? "grid-header-group-padding" : ""}`;
        group.dataset.level = String(level);
        group.dataset.groupKey = JSON.stringify(
          (col.pivotPath ?? path).slice(0, level + 1),
        );
        group.tabIndex = -1;
        group.dataset.start = String(start);
        group.dataset.end = String(end);
        group.style.cssText = `height:${headerHeight}px;width:${this.display.slice(start, end).reduce((sum, col) => sum + this.width(col), 0)}px;${this.pinStyle(col)}`;
        if (path[level] !== undefined) {
          group.setAttribute("role", "columnheader");
          group.setAttribute("aria-label", path[level]);
          group.textContent = path[level];
          group.draggable = true;
          this.bindHeaderPointerDrag(
            group,
            this.headerGroupKeys(start, end, level),
            path[level],
          );
          group.ondragstart = (event) => {
            event.stopPropagation();
            this.startHeaderDrag(event, this.headerGroupKeys(start, end, level));
          };
          group.ondragend = () => (this.dragColumns = []);
          group.ondragover = (event) => {
            if (this.dragColumns.length) event.preventDefault();
          };
          group.ondrop = (event) => {
            event.preventDefault();
            event.stopPropagation();
            this.moveHeaders(
              this.dragColumns,
              this.headerGroupKeys(start, end, level)[0],
              this.pinSide(col),
            );
          };
          if (
            this.state.pivotMode &&
            level < this.state.pivot.length - 1 &&
            !this.engine.server
          ) {
            const prefix = (col.pivotPath ?? path).slice(0, level + 1);
            const key = JSON.stringify(prefix);
            const expanded = this.state.pivotExpandedGroups.includes(key);
            const toggle = document.createElement("button");
            group.setAttribute("aria-expanded", String(expanded));
            toggle.type = "button";
            toggle.className = "pivot-group-toggle";
            toggle.setAttribute(
              "aria-label",
              `${expanded ? "Collapse" : "Expand"} ${prefix.join(" / ")}`,
            );
            toggle.innerHTML = gridIcon(expanded ? "expanded" : "contracted");
            toggle.onclick = () => {
              this.state.pivotExpandedGroups = expanded
                ? this.state.pivotExpandedGroups.filter((value) => value !== key)
                : [...this.state.pivotExpandedGroups, key];
              void this.actions.change();
            };
            group.append(toggle);
          }
          const handle = document.createElement("span");
          handle.className = "column-resize";
          group.append(handle);
          handle.onpointerdown = (event) => {
            event.preventDefault();
            const startX = event.clientX;
            const cols = this.display.slice(start, end);
            const widths = cols.map((c) => this.width(c));
            const total = widths.reduce((sum, width) => sum + width, 0);
            let adjacent: DisplayColumn[] = [];
            if (event.shiftKey && end < this.display.length) {
              const next = this.display[end];
              const prefix = next.headerPath?.slice(0, level + 1).join("\u0000");
              let nextEnd = end + 1;
              while (
                nextEnd < this.display.length &&
                prefix !== undefined &&
                this.display[nextEnd].headerPath?.slice(0, level + 1).join("\u0000") ===
                  prefix &&
                this.pinSide(this.display[nextEnd]) === this.pinSide(next)
              )
                nextEnd++;
              if (this.pinSide(next) === this.pinSide(col))
                adjacent = this.display.slice(end, nextEnd);
            }
            const adjacentWidths = adjacent.map((column) => this.width(column));
            const adjacentTotal = adjacentWidths.reduce((sum, width) => sum + width, 0);
            const min = (columns: DisplayColumn[]) =>
              columns.reduce((sum, column) => sum + (column.minWidth ?? 50), 0);
            const max = (columns: DisplayColumn[]) =>
              columns.reduce(
                (sum, column) => sum + (column.maxWidth ?? Number.POSITIVE_INFINITY),
                0,
              );
            handle.setPointerCapture(event.pointerId);
            handle.onpointermove = (move) => {
              const delta = Math.max(
                min(cols) - total,
                adjacent.length
                  ? adjacentTotal - max(adjacent)
                  : Number.NEGATIVE_INFINITY,
                Math.min(
                  max(cols) - total,
                  adjacent.length
                    ? adjacentTotal - min(adjacent)
                    : Number.POSITIVE_INFINITY,
                  (move.clientX - startX) * (this.pinSide(col) === "right" ? -1 : 1),
                ),
              );
              this.setGroupWidths(cols, widths, total + delta);
              if (adjacent.length)
                this.setGroupWidths(adjacent, adjacentWidths, adjacentTotal - delta);
              this.calculateFlexWidths();
              this.layoutWidths();
            };
            handle.onpointerup = () => {
              handle.onpointermove = null;
              void this.actions.change();
            };
          };
        }
        row.append(group);
      }
      inner.append(row);
    }
    for (const [displayIndex, col] of this.display.entries()) {
      const sortKey =
        this.state.pivotMode && !col.key.startsWith("__ROW_PATH__")
          ? col.key
          : col.field;
      const sort = this.state.sort.find(
        (s) =>
          s[0] ===
          (col.key.startsWith("__ROW_PATH__")
            ? this.state.group[col.groupLevel ?? 0]
            : sortKey),
      );
      const numeric =
        col.align === "right" ||
        (col.align === undefined && /float|integer/.test(col.type));
      const cell = document.createElement("div");
      cell.className = `grid-header-cell ${this.pinSide(col) ? "native-pinned" : ""} ${numeric ? "numeric" : ""}`;
      cell.setAttribute("role", "columnheader");
      cell.tabIndex = -1;
      cell.setAttribute("aria-label", col.label);
      cell.setAttribute(
        "aria-sort",
        sort ? (sort[1] === "asc" ? "ascending" : "descending") : "none",
      );
      cell.style.cssText = `width:${this.width(col)}px;height:${(depth + 1 - (col.headerPath?.length ?? 0)) * headerHeight}px;${this.pinStyle(col)}`;
      cell.draggable = true;
      cell.dataset.column = col.field;
      cell.dataset.displayIndex = String(displayIndex);
      const arrows =
        col.sortable === false
          ? ""
          : `<span class="sort-indicators ${sort ? "active" : ""}">${(["asc", "desc"] as const).map((direction) => `<button type="button" tabindex="-1" class="grid-sort-direction ${direction} ${sort?.[1] === direction ? "active" : ""}" aria-label="Sort ${escapeHtml(col.label)} ${direction === "asc" ? "ascending" : "descending"}" data-direction="${direction}">${icon("mdi-triangle-down")}</button>`).join("")}</span>`;
      const label = `<div class="column-label">${escapeHtml(col.label)}</div>`;
      const menu = this.actions.capabilities?.suppressHeaderMenuButton
        ? ""
        : `<button type="button" tabindex="-1" class="column-menu ${this.state.filters.some((f) => f.column === col.field) ? "filtered" : ""}" aria-label="${escapeHtml(col.label)} column menu">${icon("hamburger-icon")}</button>`;
      cell.innerHTML = `${numeric ? menu : ""}<div class="header-label-wrap">${numeric ? arrows + label : label + arrows}</div>${!numeric ? menu : ""}<span class="column-resize" aria-hidden="true"></span>`;
      for (const arrow of cell.querySelectorAll<HTMLButtonElement>("[data-direction]"))
        arrow.onclick = (event) => {
          event.stopPropagation();
          this.requestSort(
            sortKey,
            event.shiftKey,
            arrow.dataset.direction as "asc" | "desc",
          );
        };
      let clickTimer: ReturnType<typeof setTimeout> | undefined;
      cell.addEventListener("click", (event) => {
        if ((event.target as Element).closest("button,.column-resize")) return;
        if (clickTimer === undefined) {
          clickTimer = setTimeout(() => {
            clickTimer = undefined;
            this.requestSort(sortKey, event.shiftKey);
          }, 200);
          return;
        }
        clearTimeout(clickTimer);
        clickTimer = undefined;
        const index = this.display.findIndex((c) => c.key === col.key);
        const last = this.ranges.at(-1);
        const startCol =
          event.shiftKey && last ? Math.max(last.start.col, last.end.col) : index;
        if (this.actions.capabilities?.suppressCellSelection) return;
        if (this.engine.total * (Math.abs(index - startCol) + 1) > 500000) {
          this.ranges = [];
          this.paintSelection();
          void this.statistics();
          void import("./grid-source-cells").then((module) =>
            module.showSelectionLimit(
              this.engine.total * (Math.abs(index - startCol) + 1),
            ),
          );
          return;
        }
        this.ranges =
          !event.shiftKey &&
          this.ranges.some((range) => rangeColumns(range).includes(index))
            ? []
            : [
                {
                  start: { row: 0, col: startCol },
                  end: { row: this.engine.total - 1, col: index },
                },
              ];
        this.paintSelection();
        void this.statistics();
      });
      menuTooltip(
        cell,
        col.headerTooltip ?? col.label,
        this.el.closest<HTMLElement>(".grid-frame") ?? this.el,
        this.headerTooltips.signal,
        {
          location: "header",
          shouldShow: () =>
            !!col.headerTooltip ||
            (() => {
              const label = cell.querySelector<HTMLElement>(".column-label")!;
              return label.scrollWidth > label.clientWidth;
            })(),
        },
      );
      cell.addEventListener("contextmenu", (event) => {
        if (this.actions.capabilities?.suppressHeaderMenuButton) return;
        event.preventDefault();
        this.columnMenu(col, event.clientX, event.clientY);
      });
      cell.querySelector(".column-menu")?.addEventListener("pointerdown", (event) => {
        event.preventDefault();
        cell.focus({ preventScroll: true });
      });
      cell.querySelector(".column-menu")?.addEventListener("click", (event) => {
        event.stopPropagation();
        this.columnMenu(
          col,
          (event as MouseEvent).clientX,
          (event as MouseEvent).clientY,
        );
      });
      this.bindHeaderPointerDrag(cell, [col.key], col.label);
      cell.addEventListener("dragstart", (event) =>
        this.startHeaderDrag(event, [col.key]),
      );
      cell.addEventListener("dragend", () => (this.dragColumns = []));
      cell.addEventListener("dragover", (event) => {
        if (this.dragColumns.length) event.preventDefault();
      });
      cell.addEventListener("drop", (event) => {
        if (!this.dragColumns.length) return;
        event.preventDefault();
        this.moveHeaders(this.dragColumns, col.key, this.pinSide(col));
      });
      const handle = cell.querySelector<HTMLElement>(".column-resize")!;
      handle.addEventListener("pointerdown", (event) => {
        event.preventDefault();
        event.stopPropagation();
        if (col.resizable === false) return;
        const startX = event.clientX;
        const width = this.width(col);
        const pinnedRoom =
          this.body.clientWidth -
          50 -
          this.display
            .filter((column) => this.pinSide(column))
            .reduce((sum, column) => sum + this.width(column), 0);
        const next = this.display[displayIndex + 1];
        const adjacent =
          event.shiftKey && next && this.pinSide(next) === this.pinSide(col)
            ? next
            : undefined;
        const adjacentWidth = adjacent ? this.width(adjacent) : 0;
        handle.setPointerCapture(event.pointerId);
        handle.onpointermove = (move) => {
          const movement =
            (move.clientX - startX) * (this.pinSide(col) === "right" ? -1 : 1);
          if (this.pinSide(col) && movement > pinnedRoom) return;
          const delta = Math.max(
            (col.minWidth ?? 50) - width,
            adjacent
              ? adjacentWidth - (adjacent.maxWidth ?? Number.POSITIVE_INFINITY)
              : Number.NEGATIVE_INFINITY,
            Math.min(
              (col.maxWidth ?? Number.POSITIVE_INFINITY) - width,
              adjacent
                ? adjacentWidth - (adjacent.minWidth ?? 50)
                : Number.POSITIVE_INFINITY,
              movement,
            ),
          );
          this.state.widths[col.key] = width + delta;
          if (adjacent) this.state.widths[adjacent.key] = adjacentWidth - delta;
          this.calculateFlexWidths();
          this.layoutWidths();
        };
        handle.onpointerup = () => {
          handle.onpointermove = null;
          void this.actions.change();
        };
      });
      handle.addEventListener("dblclick", (event) => {
        event.stopPropagation();
        if (
          (col as any).suppressAutoSize ??
          this.actions.capabilities?.suppressAutoSize
        )
          return;
        this.autosize(col.key, false);
        void this.actions.change();
      });
      inner.append(cell);
    }
    this.head.append(inner);
  }

  private focusGroup(key: string, level: number, anchor?: string) {
    const group = [
      ...this.head.querySelectorAll<HTMLElement>(
        ".grid-header-group-cell[role=columnheader]",
      ),
    ].find(
      (group) =>
        group.dataset.groupKey === key &&
        Number(group.dataset.level) === level &&
        (!anchor ||
          this.display
            .slice(Number(group.dataset.start), Number(group.dataset.end))
            .some((column) => column.key === anchor)),
    );
    if (group) {
      this.focusHeader(this.display[Number(group.dataset.start)].key);
      group.focus({ preventScroll: true });
    }
  }
  private groupHeaderKeydown(event: KeyboardEvent, header: HTMLElement) {
    const level = Number(header.dataset.level);
    const start = Number(header.dataset.start);
    const end = Number(header.dataset.end);
    const key = header.dataset.groupKey!;
    const columns = this.display.slice(start, end);
    const peers = [
      ...this.head.querySelectorAll<HTMLElement>(
        ".grid-header-group-cell[role=columnheader]",
      ),
    ].filter((group) => Number(group.dataset.level) === level);
    if (event.key === "Enter") {
      const toggle = header.querySelector<HTMLButtonElement>(".pivot-group-toggle");
      if (toggle) {
        event.preventDefault();
        this.state.pivotExpandedGroups = this.state.pivotExpandedGroups.includes(key)
          ? this.state.pivotExpandedGroups.filter((value) => value !== key)
          : [...this.state.pivotExpandedGroups, key];
        void this.actions
          .change()
          .then(() => this.focusGroup(key, level, columns[0].key));
      }
      return;
    }
    if (event.altKey && ["ArrowLeft", "ArrowRight"].includes(event.key)) {
      event.preventDefault();
      this.headerResizeMultiplier++;
      const widths = columns.map((column) => this.width(column));
      const total = widths.reduce((sum, width) => sum + width, 0);
      const delta =
        (event.key === "ArrowLeft" ? -1 : 1) *
        (this.pinSide(columns[0]) === "right" ? -1 : 1) *
        this.headerResizeMultiplier;
      this.setGroupWidths(columns, widths, total + delta);
      void this.actions
        .change()
        .then(() => this.focusGroup(key, level, columns[0].key));
      return;
    }
    if (event.shiftKey && ["ArrowLeft", "ArrowRight"].includes(event.key)) {
      event.preventDefault();
      const step = event.key === "ArrowLeft" ? -1 : 1;
      const target = this.display[step < 0 ? start - 1 : end];
      if (target)
        void Promise.resolve(
          this.moveHeaders(
            this.headerGroupKeys(start, end, level),
            target.key,
            this.pinSide(columns[0]),
            start + step,
          ),
        ).then(() => this.focusGroup(key, level, columns[0].key));
      return;
    }
    if (["ArrowLeft", "ArrowRight", "Home", "End", "Tab"].includes(event.key)) {
      event.preventDefault();
      const index = peers.indexOf(header);
      const step =
        event.key === "ArrowLeft" || (event.key === "Tab" && event.shiftKey) ? -1 : 1;
      const target =
        event.key === "Home"
          ? peers[0]
          : event.key === "End"
            ? peers.at(-1)
            : peers[index + step];
      if (target)
        this.focusGroup(
          target.dataset.groupKey!,
          level,
          this.display[Number(target.dataset.start)].key,
        );
      return;
    }
    if (event.key === "ArrowUp") {
      event.preventDefault();
      const parent = [
        ...this.head.querySelectorAll<HTMLElement>(
          ".grid-header-group-cell[role=columnheader]",
        ),
      ].find(
        (group) =>
          Number(group.dataset.level) === level - 1 &&
          Number(group.dataset.start) <= start &&
          Number(group.dataset.end) > start,
      );
      if (parent) this.focusGroup(parent.dataset.groupKey!, level - 1, columns[0].key);
      return;
    }
    if (event.key === "ArrowDown") {
      event.preventDefault();
      const child = [
        ...this.head.querySelectorAll<HTMLElement>(
          ".grid-header-group-cell[role=columnheader]",
        ),
      ].find(
        (group) =>
          Number(group.dataset.level) === level + 1 &&
          Number(group.dataset.start) <= start &&
          Number(group.dataset.end) > start,
      );
      if (child)
        this.focusGroup(
          child.dataset.groupKey!,
          level + 1,
          this.display[Number(child.dataset.start)].key,
        );
      else this.focusHeader(this.display[start].key);
    }
  }

  private focusHeader(key: string) {
    const index = this.display.findIndex((column) => column.key === key);
    const column = this.display[index];
    if (!column) return;
    if (!this.pinSide(column)) {
      const left = this.display
        .slice(0, index)
        .reduce((sum, column) => sum + this.width(column), 0);
      const leftPinned = this.display
        .filter((column) => this.pinSide(column) === "left")
        .reduce((sum, column) => sum + this.width(column), 0);
      const rightPinned = this.display
        .filter((column) => this.pinSide(column) === "right")
        .reduce((sum, column) => sum + this.width(column), 0);
      if (left < this.body.scrollLeft + leftPinned)
        this.body.scrollLeft = left - leftPinned;
      if (
        left + this.width(column) >
        this.body.scrollLeft + this.body.clientWidth - rightPinned
      )
        this.body.scrollLeft =
          left + this.width(column) - this.body.clientWidth + rightPinned;
    }
    this.head
      .querySelector<HTMLElement>(`[data-display-index="${index}"]`)
      ?.focus({ preventScroll: true });
  }

  private requestSort(field: string, multiple = false, direction?: "asc" | "desc") {
    if (
      this.engine.columns.find((column) => column.field === field)?.sortable === false
    )
      return;
    clearTimeout(this.sortTimer);
    this.sortTimer = setTimeout(() => void this.sort(field, multiple, direction), 200);
  }

  async sort(field: string, multiple = false, direction?: "asc" | "desc") {
    const fields =
      field === "__ROW_PATH__"
        ? [...this.state.group]
        : field.startsWith("__ROW_PATH__")
          ? [this.state.group[Number(field.replace("__ROW_PATH__", "")) || 0]]
          : [field];
    const current = this.state.sort.find((sort) => sort[0] === fields[0])?.[1];
    const next = direction
      ? direction === current
        ? null
        : direction
      : current === "asc"
        ? "desc"
        : current === "desc"
          ? null
          : "asc";
    this.state.sort = multiple
      ? this.state.sort.filter((sort) => !fields.includes(sort[0]))
      : [];
    if (next) for (const field of fields) this.state.sort.push([field, next]);
    this.page = 0;
    this.body.scrollTop = 0;
    await this.actions.change();
  }

  private scheduleBody() {
    if (this.disposed || this.scrollFrame !== undefined) return;
    this.scrollFrame = requestAnimationFrame(() => {
      this.scrollFrame = undefined;
      void this.renderBody().catch((error) => this.error(error));
    });
  }
  private availableRows() {
    return this.state.pagination
      ? Math.max(
          0,
          Math.min(
            this.state.pageSize,
            this.engine.total - this.page * this.state.pageSize,
          ),
        )
      : this.engine.total;
  }
  private modelHeight() {
    return this.availableRows() * this.rowHeight;
  }
  private stretchOffset() {
    const full = this.modelHeight();
    const physical = Math.min(full, maximumCanvasHeight(this.el.ownerDocument));
    const extra = full - physical;
    const range = physical - this.body.clientHeight;
    return extra > 0 && range > 0
      ? Math.round(Math.max(0, Math.min(1, this.body.scrollTop / range)) * extra)
      : 0;
  }
  private logicalScrollTop() {
    return this.body.scrollTop + this.stretchOffset();
  }
  private setLogicalScrollTop(top: number) {
    const full = this.modelHeight();
    const physical = Math.min(full, maximumCanvasHeight(this.el.ownerDocument));
    const logicalRange = Math.max(0, full - this.body.clientHeight);
    const physicalRange = Math.max(0, physical - this.body.clientHeight);
    this.body.scrollTop = logicalRange
      ? (Math.max(0, Math.min(logicalRange, top)) * physicalRange) / logicalRange
      : 0;
  }
  getScrollPosition() {
    return { top: this.logicalScrollTop(), left: this.body.scrollLeft };
  }
  getRenderedRowRange() {
    const range = this.bodyRange();
    return {
      first: range.pageStart + range.start,
      last: range.pageStart + range.end - 1,
      focused: this.focusedCell?.row,
    };
  }
  setScrollPosition(position: { top?: number; left?: number }) {
    if (position.top != null) this.setLogicalScrollTop(position.top);
    if (position.left != null) {
      this.body.scrollLeft = position.left;
      this.head.scrollLeft = this.body.scrollLeft;
    }
  }
  async ensureIndexVisible(
    index: number,
    position: "top" | "bottom" | "middle" | "auto" = "auto",
  ) {
    if (!Number.isInteger(index) || index < 0 || index >= this.engine.total)
      throw new Error(`Row index ${index} is outside the table.`);
    if (
      this.state.pagination &&
      this.page !== Math.floor(index / this.state.pageSize)
    ) {
      this.page = Math.floor(index / this.state.pageSize);
      await this.actions.change();
    }
    const local = index - (this.state.pagination ? this.page * this.state.pageSize : 0);
    const top = local * this.rowHeight;
    const height = this.body.clientHeight;
    const current = this.logicalScrollTop();
    if (position === "top") this.setLogicalScrollTop(top);
    else if (position === "bottom")
      this.setLogicalScrollTop(top + this.rowHeight - height);
    else if (position === "middle")
      this.setLogicalScrollTop(top - (height - this.rowHeight) / 2);
    else if (top < current) this.setLogicalScrollTop(top);
    else if (top + this.rowHeight > current + height)
      this.setLogicalScrollTop(top + this.rowHeight - height);
    await this.renderBody();
  }
  private bodyRange() {
    const pageStart = this.state.pagination ? this.page * this.state.pageSize : 0;
    const available = this.state.pagination
      ? Math.max(0, Math.min(this.state.pageSize, this.engine.total - pageStart))
      : this.engine.total;
    const start = Math.max(
      0,
      Math.floor(this.logicalScrollTop() / this.rowHeight) - 10,
    );
    const end = Math.min(
      available,
      Math.floor(
        (this.logicalScrollTop() + (this.body.clientHeight || 400)) / this.rowHeight,
      ) + 11,
    );
    return {
      pageStart,
      available,
      start: Math.min(start, end),
      end,
      stretch: this.stretchOffset(),
    };
  }
  private prepareBodyCache() {
    const key = `${this.bodyGeneration}:${this.engine.revision}:${this.state.pagination}:${this.state.pageSize}:${this.page}:${this.rowHeight}`;
    if (key !== this.bodyCacheKey) {
      this.bodyCacheKey = key;
      this.bodyCache.clear();
    }
    return key;
  }
  private cachedRange(range: ReturnType<WorkspaceGrid["bodyRange"]>) {
    for (const index of Array.from(
      { length: Math.max(0, range.end - range.start) },
      (_, offset) => range.pageStart + range.start + offset,
    ))
      if (!this.bodyCache.has(index)) return false;
    return true;
  }
  async renderBody() {
    if (
      this.disposed ||
      this.headerLoading ||
      !this.engine.view ||
      !this.el.isConnected
    )
      return;
    this.prepareBodyCache();
    const range = this.bodyRange();
    if (this.cachedRange(range)) {
      await this.paintRows(
        Array.from(
          { length: range.end - range.start },
          (_, index) => this.bodyCache.get(range.pageStart + range.start + index)!,
        ),
        range,
      );
      return;
    }
    this.bodyLoad ??= this.loadBody().finally(() => {
      this.bodyLoad = undefined;
    });
    await this.bodyLoad;
    if (!this.disposed && !this.headerLoading) {
      this.prepareBodyCache();
      if (!this.cachedRange(this.bodyRange())) await this.renderBody();
    }
  }
  private async loadBody() {
    while (!this.disposed && !this.headerLoading && this.el.isConnected) {
      const key = this.prepareBodyCache();
      const range = this.bodyRange();
      if (this.cachedRange(range)) {
        await this.paintRows(
          Array.from(
            { length: range.end - range.start },
            (_, index) => this.bodyCache.get(range.pageStart + range.start + index)!,
          ),
          range,
        );
        return;
      }
      // Fetch additional rows without mounting them so DOM scrolling can continue while the worker responds.
      const buffer = Math.max(
        100,
        Math.ceil((this.body.clientHeight || 400) / this.rowHeight) * 4,
      );
      const start = Math.max(0, range.start - buffer);
      const end = Math.min(range.available, range.end + buffer);
      const result = await this.engine.viewport(
        this.state,
        range.pageStart + start,
        range.pageStart + end,
      );
      if (this.disposed || this.headerLoading) return;
      if (key !== this.prepareBodyCache()) continue;
      await this.projectRows(result.rows);
      if (this.disposed || this.headerLoading) return;
      if (key !== this.prepareBodyCache()) continue;
      this.bodyCache.clear();
      for (const [index, row] of result.rows.entries())
        if (!row.__tablePending)
          this.bodyCache.set(range.pageStart + start + index, row);
      const current = this.bodyRange();
      if (this.cachedRange(current)) {
        await this.paintRows(
          Array.from(
            { length: current.end - current.start },
            (_, index) =>
              this.bodyCache.get(current.pageStart + current.start + index)!,
          ),
          current,
        );
        return;
      }
    }
  }
  private disposeCell(cell: RenderedCell) {
    cell.generation++;
    cell.dispose?.();
    cell.dispose = undefined;
    cell.refresh = undefined;
    cell.source = undefined;
    cell.sparkline = undefined;
    cell.checkbox = undefined;
    clearTimeout(cell.changeTimer);
    cell.changeTimer = undefined;
  }
  private disposeRow(row: RenderedRow) {
    for (const cell of row.cells.values()) this.disposeCell(cell);
    row.element.remove();
  }
  private async paintRows(
    rows: Row[],
    { pageStart, available, start, stretch }: ReturnType<WorkspaceGrid["bodyRange"]>,
  ) {
    if (this.disposed) return;
    this.start = pageStart + start;
    this.rows = rows;
    this.canvas.style.height = `${Math.min(available * this.rowHeight, maximumCanvasHeight(this.el.ownerDocument))}px`;
    this.canvas.style.width = `${this.totalWidth()}px`;
    const nextRows = new Set<string>();
    const jobs: (() => void | Promise<void>)[] = [];
    const columns = this.display.map((col) => {
      const side = this.pinSide(col);
      const pin = this.pinStyle(col);
      const width = `${this.width(col)}px`;
      return {
        side,
        width,
        left: side === "left" ? (pin.match(/left:([^;]+)/)?.[1] ?? "") : "",
        right: side === "right" ? (pin.match(/right:([^;]+)/)?.[1] ?? "") : "",
        signature: JSON.stringify([
          col,
          this.state.decimals,
          this.state.transpose,
          this.rowHeight,
          col.format === "sparkline" || col.sparkline ? this.width(col) : 0,
          col.format === "sparkline" || col.sparkline ? this.engine.revision : 0,
          col.key.startsWith("__ROW_PATH__") ? this.state.expandedGroups : undefined,
        ]),
      };
    });
    const visibleChangeKeys = new Set<string>();
    if (!this.engine.total) {
      for (const row of this.renderedRows.values()) this.disposeRow(row);
      this.renderedRows.clear();
      this.lastValues.clear();
      this.busy.hidden = false;
      this.busy.textContent = "No Rows To Show";
      return;
    }
    this.busy.hidden = true;
    for (const [index, row] of rows.entries()) {
      const absolute = this.start + index;
      const rowKey = this.rowKey(row);
      nextRows.add(rowKey);
      let rendered = this.renderedRows.get(rowKey);
      if (!rendered) {
        rendered = {
          element: document.createElement("div"),
          cells: new Map(),
          signature: "",
          version: 0,
        };
        this.renderedRows.set(rowKey, rendered);
      }
      const original = sourceRow(row);
      if (rendered.data !== row) {
        const signature = JSON.stringify([row, original], (_key, value) =>
          typeof value === "number" && !Number.isFinite(value)
            ? { __gridNumber: String(value) }
            : value,
        );
        if (rendered.signature !== signature) {
          rendered.signature = signature;
          rendered.version++;
        }
        rendered.data = row;
      }
      const el = rendered.element;
      if (el.dataset.selectionKey !== rowKey) el.dataset.selectionKey = rowKey;
      el.classList.add("grid-row");
      el.classList.toggle("odd", !!(absolute % 2));
      el.classList.toggle("even", !(absolute % 2));
      el.classList.toggle("row-selected", this.selectedRowKey === rowKey);
      el.setAttribute("aria-selected", String(this.selectedRowKey === rowKey));
      if (!el.hasAttribute("role")) el.setAttribute("role", "row");
      const rowIndex = String(absolute + 2);
      if (el.getAttribute("aria-rowindex") !== rowIndex)
        el.setAttribute("aria-rowindex", rowIndex);
      const top = `${(start + index) * this.rowHeight - stretch}px`;
      const height = `${this.rowHeight}px`;
      if (el.style.top !== top) el.style.top = top;
      if (el.style.height !== height) el.style.height = height;
      const path = row.__ROW_PATH__ as string[] | undefined;
      el.classList.toggle(
        "row-group",
        !!path && path.length <= this.state.group.length,
      );
      for (const [columnIndex, col] of this.display.entries()) {
        let record = rendered.cells.get(col.key);
        if (!record) {
          record = {
            element: document.createElement("div"),
            signature: "",
            kind: "",
            generation: 0,
          };
          rendered.cells.set(col.key, record);
        }
        const cell = record.element;
        const value =
          original === row ||
          col.key.includes("|") ||
          !Object.hasOwn(original, col.field)
            ? row[col.key]
            : original[col.field];
        const nativeBoolean =
          col.type === "boolean" && !col.renderFn?.length && !col.sparkline;
        const numeric =
          col.align === "right" ||
          (col.align === undefined && /float|integer/.test(col.type));
        cell.classList.add("grid-cell");
        cell.classList.toggle("native-pinned", !!this.pinSide(col));
        cell.classList.toggle("numeric", numeric);
        cell.classList.toggle("align-center", col.align === "center");
        if (!cell.hasAttribute("role")) cell.setAttribute("role", "gridcell");
        const rowIndex = String(absolute);
        const colIndex = String(columnIndex);
        const ariaIndex = String(columnIndex + 1);
        if (cell.getAttribute("aria-colindex") !== ariaIndex)
          cell.setAttribute("aria-colindex", ariaIndex);
        if (cell.dataset.row !== rowIndex) cell.dataset.row = rowIndex;
        if (cell.dataset.col !== colIndex) cell.dataset.col = colIndex;
        const layout = columns[columnIndex];
        for (const [key, value] of Object.entries({
          width: layout.width,
          position: layout.side ? "sticky" : "",
          left: layout.left,
          right: layout.right,
          zIndex: layout.side ? "3" : "",
        }))
          if (cell.style[key as "width"] !== value) cell.style[key as "width"] = value;
        const changeKey = `${original.id ?? original.symbol ?? absolute}:${col.key}`;
        if (col.enableCellChangeWs || col.renderFn?.includes("showCellChange"))
          visibleChangeKeys.add(changeKey);
        const kind = col.key.startsWith("__ROW_PATH__")
          ? "group"
          : path &&
              path.length <= this.state.group.length &&
              !this.state.aggregates[col.field]
            ? "empty"
            : nativeBoolean
              ? "checkbox"
              : col.renderFn?.includes("hoverCard") ||
                  col.renderFn?.includes("cellOnClick") ||
                  (typeof col.cellRenderer === "function" &&
                    !col.cellRenderer.prototype?.getGui)
                ? "source"
                : col.format === "sparkline" || col.sparkline
                  ? "sparkline"
                  : typeof value === "string" && value.startsWith("http")
                    ? "link"
                    : "text";
        const contentSignature = `${rendered.version}:${kind}:${columns[columnIndex].signature}:${kind === "group" ? absolute : 0}:${kind === "group" ? this.groupCounts.get(JSON.stringify(path)) : ""}`;
        if (
          cell.classList.contains("cell-editing") &&
          cell.querySelector(".native-cell-editor")
        )
          continue;
        if (record.signature === contentSignature) {
          continue;
        }
        record.signature = contentSignature;
        cell.classList.remove("cell-action");
        cell.onclick = null;
        cell.title = "";
        const sameKind = record.kind === kind;
        if (!sameKind) {
          this.disposeCell(record);
          cell.replaceChildren();
          cell.classList.remove("group-cell", "cell-action");
          cell.style.paddingLeft = "";
          cell.onclick = null;
          cell.title = "";
        }
        record.kind = kind;
        if (col.key.startsWith("__ROW_PATH__")) {
          const depth = path?.length ?? 0;
          cell.classList.add("group-cell");
          cell.style.paddingLeft = `calc(var(--table-cell-horizontal-padding,7px) - 1px + ${col.groupLevel === undefined ? Math.max(0, depth - 1) : 0} * var(--table-row-group-indent-size,28px))`;
          const key = JSON.stringify(path);
          const relevant = col.groupLevel === undefined || col.groupLevel === depth - 1;
          const expandable =
            relevant &&
            depth <= this.state.group.length &&
            (!this.state.pivotMode || depth < this.state.group.length);
          const expanded = this.state.expandedGroups.includes(key);
          const groupValue =
            relevant && depth <= this.state.group.length ? path?.at(-1) : "";
          const count = this.groupCounts.get(key);
          cell.innerHTML = `${expandable ? `<button class="group-toggle" aria-label="${expanded ? "Collapse" : "Expand"} ${escapeHtml(path?.at(-1) ?? "Total")}">${gridIcon(expanded ? "tree-open" : "tree-closed")}</button>` : '<span class="group-spacer"></span>'}<span class="group-value">${relevant && depth <= this.state.group.length ? escapeHtml(groupValue == null || groupValue === "" ? "-" : groupValue) : ""}</span>${relevant && count !== undefined ? `<span class="group-child-count">(${count})</span>` : ""}`;
          cell.querySelector("button")?.addEventListener("click", async (event) => {
            event.stopPropagation();
            await this.engine.toggleGroup(this.state, absolute, !expanded);
            await this.actions.change();
          });
        } else if (
          path &&
          path.length <= this.state.group.length &&
          !this.state.aggregates[col.field]
        )
          cell.textContent = nativeBoolean ? "" : "-";
        else if (nativeBoolean) {
          const disabled =
            !this.canEdit(original, col) ||
            (!!path && path.length <= this.state.group.length);
          const change = (value: boolean) => {
            void Promise.resolve(this.actions.edit?.(original, col, value))
              .then(async () => {
                await this.actions.change();
                this.el.focus({ preventScroll: true });
              })
              .catch((error) => this.error(error));
          };
          if (record.checkbox) record.checkbox.update(value, disabled, change);
          else {
            record.checkbox = mountGridCheckbox(cell, value, disabled, change);
            record.dispose = () => record!.checkbox?.dispose();
          }
        } else if (
          col.renderFn?.includes("hoverCard") ||
          col.renderFn?.includes("cellOnClick") ||
          (typeof col.cellRenderer === "function" &&
            !col.cellRenderer.prototype?.getGui)
        ) {
          let host = cell.querySelector<HTMLElement>(".source-hover-cell");
          if (!host) {
            host = document.createElement("span");
            host.className = "source-hover-cell";
            cell.append(host);
          }
          const current = record;
          current.refresh = () =>
            current.source?.update(
              col,
              original,
              this.engine.columns,
              this.state.decimals,
            );
          if (current.source) current.refresh();
          else if (!sameKind) {
            const generation = current.generation;
            const target = host;
            jobs.push(async () => {
              const { mountSourceHoverCell } = await import("./grid-source-cells");
              const mounted = await mountSourceHoverCell(
                target,
                col,
                original,
                this.engine.columns,
                this.state.decimals,
              );
              if (
                this.disposed ||
                current.generation !== generation ||
                !target.isConnected
              ) {
                mounted.dispose();
                return;
              }
              current.source = mounted;
              current.dispose = () => mounted.dispose();
              current.refresh?.();
            });
          }
        } else if (col.format === "sparkline" || col.sparkline) {
          if (record.sparkline)
            record.sparkline.update(
              col,
              original,
              this.width(col) - 12,
              this.rowHeight - 2,
            );
          else {
            const host = document.createElement("span");
            const current = record;
            cell.append(host);
            jobs.push(() => {
              if (!host.isConnected) return;
              current.sparkline = mountSparkline(
                host,
                col,
                original,
                this.width(col) - 12,
                this.rowHeight - 2,
              );
              current.dispose = () => current.sparkline?.destroy();
            });
          }
        } else if (typeof value === "string" && value.startsWith("http")) {
          cell.replaceChildren();
          const a = document.createElement("a");
          a.textContent = "Open link";
          a.href = value;
          a.target = "_blank";
          a.rel = "noopener noreferrer";
          cell.append(a);
          cell.title = value;
        } else {
          const formatColumn =
            this.state.transpose && col.field !== "Index"
              ? {
                  ...col,
                  ...this.state.transposeSource?.columns.find(
                    (column) => column.field === String(original.Index),
                  ),
                  field: String(original.Index ?? col.field),
                }
              : col;
          const text =
            cell.querySelector<HTMLSpanElement>(".cell-value") ??
            document.createElement("span");
          text.className = `cell-value${this.state.transpose && col.field === "Index" ? " transpose-index-value" : ""}`;
          const numericValue = sourceValue(value, formatColumn);
          const dateField =
            (String(original.Index ?? formatColumn.field).includes("date") ||
              formatColumn.cellDataType === "date") &&
            formatColumn.chartDataType !== "series";
          text.classList.toggle(
            "numeric-padding",
            typeof numericValue === "number" &&
              formatColumn.cellDataType !== "text" &&
              (!dateField ||
                !!formatColumn.formatterFn ||
                !!formatColumn.renderFn?.length),
          );
          text.style.cssText = "";
          Object.assign(text.style, cellColor(value, formatColumn, original));
          text.classList.toggle(
            "source-fill-hover",
            !!text.style.backgroundColor && text.style.color !== "rgb(0, 0, 0)",
          );
          const formatted =
            this.state.transpose && col.field === "Index"
              ? transposeIndexLabel(value, this.state.transposeSource?.columns)
              : (this.actions.formatCell?.(value, col, original) ??
                formatCell(value, formatColumn, this.state.decimals, original));
          text.textContent =
            formatted.length > 200 ? `${formatted.slice(0, 200)}...` : formatted;
          cell.append(text);
          text.onpointerenter = null;
          if (!(this.state.transpose && col.field === "Index"))
            text.onpointerenter = () => {
              const title = cellTitle(
                value,
                formatColumn,
                this.state.decimals,
                original,
              );
              cell.title =
                text.scrollWidth > text.clientWidth || formatted !== title ? title : "";
            };
          if (
            (col.action || col.renderFn?.includes("cellOnClick")) &&
            (!path || path.length > this.state.group.length)
          ) {
            cell.classList.add("cell-action");
            cell.onclick = (event) => {
              event.stopPropagation();
              if (!this.selectionMoved) this.actions.cell(original, col, { value });
            };
          }
          const number = sourceValue(value, col);
          if (
            (col.enableCellChangeWs || col.renderFn?.includes("showCellChange")) &&
            !col.renderFn?.some((fn) => fn === "hoverCard" || fn === "cellOnClick") &&
            typeof number === "number"
          ) {
            const key = `${original.id ?? original.symbol ?? absolute}:${col.key}`;
            const previous = this.lastValues.get(key);
            visibleChangeKeys.add(key);
            clearTimeout(record.changeTimer);
            cell.querySelector(".source-change-delta")?.remove();
            const wrapper =
              cell.querySelector<HTMLSpanElement>(".source-change-cell") ??
              document.createElement("span");
            wrapper.className = "source-change-cell";
            Object.assign(
              wrapper.style,
              cellColor(number, { ...col, color: true }, original),
            );
            if (!wrapper.style.color)
              wrapper.style.color = number > 0 ? "#22c55e" : "#ef4444";
            wrapper.title = String(number);
            if (!wrapper.isConnected) text.replaceWith(wrapper);
            wrapper.append(text);
            text.classList.add("source-change-value");
            text.textContent = formatCell(
              number,
              {
                ...col,
                formatterFn: undefined,
                prefix: undefined,
                suffix: undefined,
                format: undefined,
                cellDataType: undefined,
                chartDataType: undefined,
              },
              this.state.decimals,
            );
            text.onpointerenter = null;
            if (previous !== undefined && previous !== number) {
              const delta = document.createElement("span");
              const difference = Math.abs(number - previous);
              const precision =
                difference >= 1
                  ? 2
                  : difference >= 0.01
                    ? 4
                    : difference >= 0.0001
                      ? 6
                      : 8;
              delta.className = `source-change-delta ${number >= previous ? "up" : "down"}`;
              delta.textContent = `${number >= previous ? "↑" : "↓"}${difference.toLocaleString("en-US", { minimumFractionDigits: precision, maximumFractionDigits: precision })}`;
              wrapper.prepend(delta);
              if (previous) text.classList.add("source-change-highlight");
              record.changeTimer = setTimeout(() => {
                delta.remove();
                text.classList.remove("source-change-highlight");
              }, 2000);
            }
            this.lastValues.set(key, number);
          }
        }
      }
      const keys = new Set(this.display.map((column) => column.key));
      for (const [key, cell] of rendered.cells)
        if (!keys.has(key)) {
          this.disposeCell(cell);
          cell.element.remove();
          rendered.cells.delete(key);
        }
      let next = el.firstChild;
      for (const col of this.display) {
        const cell = rendered.cells.get(col.key)!.element;
        if (cell === next) next = next.nextSibling;
        else el.insertBefore(cell, next);
      }
    }
    for (const [key, rendered] of this.renderedRows)
      if (!nextRows.has(key)) {
        this.disposeRow(rendered);
        this.renderedRows.delete(key);
      }
    let next = this.canvas.firstChild;
    for (const row of rows) {
      const element = this.renderedRows.get(this.rowKey(row))!.element;
      if (element === next) next = next.nextSibling;
      else this.canvas.insertBefore(element, next);
    }
    for (const key of this.lastValues.keys())
      if (!visibleChangeKeys.has(key)) this.lastValues.delete(key);
    await Promise.all(jobs.map((job) => job()));
    this.paintSelection();
    if (this.ranges.length) await this.statistics();
  }

  private locate(target: EventTarget | null): Cell | undefined {
    const el = (target as Element | null)?.closest<HTMLElement>("[data-row][data-col]");
    return el
      ? { row: Number(el.dataset.row), col: Number(el.dataset.col) }
      : undefined;
  }

  private rowKey(row: Row) {
    if (row.__tableRowId) return String(row.__tableRowId);
    if (this.rowIndexRevision !== this.engine.revision) {
      for (const [index, row] of this.engine.rows.entries())
        this.rowIndexes.set(row, index);
      this.rowIndexRevision = this.engine.revision;
    }
    const path = row.__ROW_PATH__ as unknown[] | undefined;
    return path &&
      (this.state.group.length || this.state.pivotMode) &&
      path.length <= Math.max(1, this.state.group.length)
      ? `group:${JSON.stringify(path)}`
      : `row:${this.rowIndexes.get(sourceRow(row)) ?? -1}`;
  }
  private selectRow(index: number, toggle: boolean) {
    const row = this.rows[index - this.start];
    if (!row) return;
    const key = this.rowKey(row);
    this.selectedRowKey = toggle && this.selectedRowKey === key ? undefined : key;
  }

  private pointerDown(event: PointerEvent) {
    if (
      event.button !== 0 ||
      (event.target as Element).closest(
        'button,a,input,textarea,select,[contenteditable="true"]',
      )
    )
      return;
    const cell = this.locate(event.target);
    if (!cell) return;
    this.subtractingRange =
      !!(event.ctrlKey || event.metaKey) && this.selected(cell.row, cell.col);
    this.el.focus({ preventScroll: true });
    this.dragging = true;
    this.selectionMoved = false;
    this.selectionAnchor = cell;
    this.focusedCell = cell;
    if (this.actions.capabilities?.suppressCellSelection) {
      this.dragging = false;
      this.paintSelection();
      return;
    }
    event.preventDefault();
    if (event.shiftKey && this.ranges.length) {
      this.ranges.at(-1)!.end = cell;
      delete this.ranges.at(-1)!.columns;
    } else {
      if (!(event.ctrlKey || event.metaKey)) this.ranges = [];
      this.ranges.push({ start: cell, end: cell });
    }
    this.paintSelection();
  }

  private pointerOver(event: PointerEvent) {
    const cell = this.locate(event.target);
    if (!cell) return;
    if (this.dragging && event.buttons === 1) {
      this.selectionMoved ||=
        cell.row !== this.selectionAnchor?.row ||
        cell.col !== this.selectionAnchor?.col;
      this.ranges.at(-1)!.end = cell;
      delete this.ranges.at(-1)!.columns;
      this.focusedCell = cell;
      this.paintSelection();
      const rect = this.body.getBoundingClientRect();
      if (event.clientY >= rect.bottom - this.rowHeight)
        this.setLogicalScrollTop(this.logicalScrollTop() + this.rowHeight);
      else if (event.clientY <= rect.top + this.rowHeight)
        this.setLogicalScrollTop(Math.max(0, this.logicalScrollTop() - this.rowHeight));
      if (event.clientX > rect.right - 20) this.body.scrollLeft += 20;
      else if (event.clientX < rect.left + 20)
        this.body.scrollLeft = Math.max(0, this.body.scrollLeft - 20);
    }
  }

  selected(row: number, col: number) {
    return this.ranges.some(
      (range) =>
        row >= Math.min(range.start.row, range.end.row) &&
        row <= Math.max(range.start.row, range.end.row) &&
        rangeColumns(range).includes(col),
    );
  }

  private subtractLastRange() {
    const cut = this.ranges.at(-1);
    if (!cut) return;
    const top = Math.min(cut.start.row, cut.end.row);
    const bottom = Math.max(cut.start.row, cut.end.row);
    const removed = new Set(rangeColumns(cut));
    const next: Range[] = [];
    for (const range of this.ranges.slice(0, -1)) {
      const first = Math.min(range.start.row, range.end.row);
      const last = Math.max(range.start.row, range.end.row);
      const columns = rangeColumns(range);
      const remaining = columns.filter((column) => !removed.has(column));
      if (remaining.length === columns.length || last < top || bottom < first) {
        next.push(range);
        continue;
      }
      if (first < top)
        next.push({
          start: { row: first, col: cut.start.col },
          end: { row: top - 1, col: columns.at(-1)! },
          columns: [...columns],
        });
      if (remaining.length)
        next.push({
          start: {
            row: Math.max(top, first),
            col: remaining.includes(cut.start.col) ? cut.start.col : remaining[0],
          },
          end: { row: Math.min(bottom, last), col: remaining.at(-1)! },
          columns: remaining,
        });
      if (bottom < last)
        next.push({
          start: { row: bottom + 1, col: cut.start.col },
          end: { row: last, col: columns.at(-1)! },
          columns: [...columns],
        });
    }
    this.ranges = next;
  }

  private paintSelection() {
    for (const row of this.canvas.querySelectorAll<HTMLElement>(".grid-row")) {
      const selected = row.dataset.selectionKey === this.selectedRowKey;
      row.classList.toggle("row-selected", selected);
      row.setAttribute("aria-selected", String(selected));
    }
    for (const el of this.canvas.querySelectorAll<HTMLElement>('[role="gridcell"]')) {
      const row = Number(el.dataset.row);
      const col = Number(el.dataset.col);
      const selected = this.selected(row, col);
      el.classList.toggle("range-selected", selected);
      el.setAttribute("aria-selected", String(selected));
      const count = this.ranges.filter(
        (range) =>
          row >= Math.min(range.start.row, range.end.row) &&
          row <= Math.max(range.start.row, range.end.row) &&
          rangeColumns(range).includes(col),
      ).length;
      el.dataset.rangeCount = String(Math.min(4, count));
      el.classList.toggle(
        "range-single-cell",
        count === 1 &&
          this.ranges.length === 1 &&
          this.ranges[0].start.row === this.ranges[0].end.row &&
          this.ranges[0].start.col === this.ranges[0].end.col,
      );
      const range = this.ranges.at(-1);
      const focus = this.focusedCell ?? range?.end;
      el.classList.toggle(
        "cell-focused",
        !!focus && row === focus.row && col === focus.col,
      );
      const borders = new Set<string>();
      for (const selection of this.ranges) {
        const top = Math.min(selection.start.row, selection.end.row);
        const bottom = Math.max(selection.start.row, selection.end.row);
        const columns = rangeColumns(selection);
        if (row < top || row > bottom || !columns.includes(col)) continue;
        if (row === top) borders.add("top");
        if (row === bottom) borders.add("bottom");
        if (!columns.includes(col - 1)) borders.add("left");
        if (!columns.includes(col + 1)) borders.add("right");
      }
      el.style.removeProperty("box-shadow");
      for (const side of ["top", "right", "bottom", "left"])
        el.classList.toggle(`range-${side}`, borders.has(side));
    }
  }

  async projectRows(rows: Row[]): Promise<Row[]> {
    const depths = new Set(
      this.display.flatMap((column) => (column.totalDepth ? [column.totalDepth] : [])),
    );
    for (const depth of depths) {
      const totals = await this.engine.pivotTotals(this.state, depth);
      const byPath = new Map(
        totals.map((row) => [JSON.stringify(row.__ROW_PATH__ ?? []), row]),
      );
      for (const row of rows) {
        const total = byPath.get(JSON.stringify(row.__ROW_PATH__ ?? []));
        if (!total) continue;
        for (const column of this.display)
          if (column.totalDepth === depth)
            row[column.key] = total[column.totalSourceKey!];
      }
    }
    return rows;
  }

  async selectedData() {
    const all = await this.projectRows(await this.engine.visibleData(this.state));
    if (!this.ranges.length) return { rows: [] as Row[], columns: [] as string[] };
    const range = this.ranges.at(-1)!;
    const selectedRows = all.slice(
      Math.min(range.start.row, range.end.row),
      Math.max(range.start.row, range.end.row) + 1,
    );
    const columns = rangeColumns(range)
      .map((index) => this.display[index])
      .map((column) => column.key);
    return { rows: selectedRows, columns };
  }

  async selectedSourceData(
    isServerSide = this.engine.server,
  ): Promise<{ rows: (Row | undefined)[]; columns: string[] }> {
    const range = this.ranges.at(-1);
    if (!range) return { rows: [], columns: [] };
    const nodes = await this.engine.chartSelectionNodes(this.state, isServerSide);
    const byIndex = new Map(
      nodes
        .filter((node) => node.rowIndex !== null)
        .map((node) => [node.rowIndex, node.data]),
    );
    const first = Math.min(range.start.row, range.end.row);
    const last = Math.max(range.start.row, range.end.row);
    const columns = rangeColumns(range)
      .map((index) => this.display[index])
      .map((column) =>
        column.key.startsWith("__ROW_PATH__")
          ? isServerSide
            ? `ag-Grid-AutoColumn-${this.state.group[column.groupLevel ?? 0]}`
            : "ag-Grid-AutoColumn"
          : this.engine.chartFieldId(this.state, column.field, column.pivotPath),
      );
    return {
      rows: Array.from({ length: Math.max(0, last - first + 1) }, (_, index) =>
        byIndex.get(first + index),
      ),
      columns,
    };
  }

  clearSelection() {
    this.dragging = false;
    this.subtractingRange = false;
    this.selectionAnchor = undefined;
    this.ranges = [];
    this.statisticsKey = "";
    this.paintSelection();
    this.actions.stats("");
  }

  get hasCopySelection() {
    return !!this.ranges.length || !!this.focusedCell;
  }

  async copy(headers = false, groupHeaders = false) {
    if (!this.ranges.length && !this.focusedCell) return;
    const rows = await this.projectRows(await this.engine.visibleData(this.state));
    const blocks: string[] = [];
    const quote = (value: string) =>
      /[\t\n\r"]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value;
    const ranges = this.ranges.length
      ? this.ranges
      : [{ start: this.focusedCell!, end: this.focusedCell! }];
    const rowColumns = new Map<number, Set<number>>();
    for (const range of ranges)
      for (const row of Array.from(
        {
          length: Math.max(
            0,
            Math.min(rows.length - 1, Math.max(range.start.row, range.end.row)) -
              Math.min(range.start.row, range.end.row) +
              1,
          ),
        },
        (_, index) => Math.min(range.start.row, range.end.row) + index,
      )) {
        const selected = rowColumns.get(row) ?? new Set<number>();
        for (const index of rangeColumns(range)) selected.add(index);
        rowColumns.set(row, selected);
      }
    const signatures = [...rowColumns.values()].map((columns) =>
      JSON.stringify([...columns].sort((a, b) => a - b)),
    );
    const merge =
      ranges.length > 1 && signatures.every((value) => value === signatures[0]);
    const selections = merge
      ? [
          {
            rows: [...rowColumns.keys()].map((index) => rows[index]),
            columns: [...rowColumns.values()][0]
              ? [...[...rowColumns.values()][0]]
                  .sort((a, b) => a - b)
                  .map((index) => this.display[index])
              : [],
          },
        ]
      : ranges.map((range) => ({
          rows: rows.slice(
            Math.min(range.start.row, range.end.row),
            Math.max(range.start.row, range.end.row) + 1,
          ),
          columns: rangeColumns(range).map((index) => this.display[index]),
        }));
    for (const { rows: selectedRows, columns } of selections) {
      const lines = selectedRows.map((row) =>
        columns
          .map((column) => {
            const path = row.__ROW_PATH__ as unknown[] | undefined;
            const group = !!path && path.length <= this.state.group.length;
            if (column.key.startsWith("__ROW_PATH__"))
              return quote(
                group &&
                  (column.groupLevel === undefined ||
                    column.groupLevel === path!.length - 1)
                  ? String(path!.at(-1) ?? "")
                  : "",
              );
            if (this.state.transpose && column.field === "Index")
              return quote(
                transposeIndexLabel(
                  row[column.key],
                  this.state.transposeSource?.columns,
                ),
              );
            const value =
              group && !this.state.aggregates[column.field]
                ? undefined
                : row[column.key];
            return quote(
              this.actions.formatExport?.(value, column, sourceRow(row)) ??
                formatExportCell(value, column, this.state.decimals),
            );
          })
          .join("\t"),
      );
      if (headers)
        lines.unshift(columns.map((column) => quote(column.label)).join("\t"));
      if (groupHeaders) {
        const depth = Math.max(
          0,
          ...columns.map((column) => column.headerPath?.length ?? 0),
        );
        for (const level of Array.from(
          { length: depth },
          (_, index) => depth - index - 1,
        )) {
          let previous = "";
          lines.unshift(
            columns
              .map((column) => {
                const key = JSON.stringify(
                  column.headerPath?.slice(0, level + 1) ?? [],
                );
                const label =
                  key === previous ? "" : (column.headerPath?.[level] ?? "");
                previous = key;
                return quote(label);
              })
              .join("\t"),
          );
        }
      }
      blocks.push(lines.join("\r\n"));
    }
    await navigator.clipboard.writeText(blocks.join("\n"));
    for (const cell of this.canvas.querySelectorAll<HTMLElement>(".grid-cell"))
      if (rowColumns.get(Number(cell.dataset.row))?.has(Number(cell.dataset.col))) {
        for (const timer of this.copyFlashTimers.get(cell) ?? []) clearTimeout(timer);
        cell.classList.remove("table-cell-highlight-animation");
        cell.style.removeProperty("transition");
        cell.classList.add("table-cell-highlight");
        const fade = setTimeout(() => {
          cell.classList.remove("table-cell-highlight");
          cell.classList.add("table-cell-highlight-animation");
          cell.style.transition = "background-color 1000ms";
        }, 500);
        const end = setTimeout(() => {
          cell.classList.remove("table-cell-highlight-animation");
          cell.style.removeProperty("transition");
          this.copyFlashTimers.delete(cell);
        }, 1500);
        this.copyFlashTimers.set(cell, [fade, end]);
      }
  }

  async clearCells() {
    if (!this.actions.capabilities?.editable)
      throw new Error("This table is read-only.");
    const ranges = this.ranges.length
      ? this.ranges
      : this.focusedCell
        ? [{ start: this.focusedCell, end: this.focusedCell }]
        : [];
    for (const range of ranges) {
      const start = Math.min(range.start.row, range.end.row);
      const end = Math.max(range.start.row, range.end.row);
      const { rows } = await this.engine.viewport(this.state, start, end + 1);
      for (const row of rows) {
        const path = row.__ROW_PATH__ as unknown[] | undefined;
        if (path && path.length <= this.state.group.length) continue;
        for (const column of rangeColumns(range).map((index) => this.display[index]))
          if (
            !column.key.startsWith("__ROW_PATH__") &&
            this.canEdit(sourceRow(row), column)
          )
            await this.actions.edit?.(sourceRow(row), column, null);
      }
    }
    await this.actions.change();
  }

  async paste() {
    if (!this.actions.capabilities?.editable)
      throw new Error("This table is read-only.");
    const text = await navigator.clipboard.readText();
    const chars = [...text];
    const records: string[][] = [[]];
    let value = "";
    let quoted = false;
    let escaped = false;
    for (const [index, char] of chars.entries()) {
      if (escaped) {
        escaped = false;
        continue;
      }
      if (char === '"') {
        if (quoted && chars[index + 1] === '"') {
          value += '"';
          escaped = true;
        } else quoted = !quoted;
        continue;
      }
      if (!quoted && char === "\t") {
        records.at(-1)!.push(value);
        value = "";
        continue;
      }
      if (!quoted && (char === "\n" || char === "\r")) {
        records.at(-1)!.push(value);
        records.push([]);
        value = "";
        if (char === "\r" && chars[index + 1] === "\n") escaped = true;
        continue;
      }
      value += char;
    }
    records.at(-1)!.push(value);
    if (
      records.length > 1 &&
      records.at(-1)?.length === 1 &&
      records.at(-1)?.[0] === ""
    )
      records.pop();
    const anchor = this.focusedCell ?? this.ranges.at(-1)?.start;
    if (!anchor) throw new Error("Select a cell before pasting.");
    const { rows } = await this.engine.viewport(
      this.state,
      anchor.row,
      Math.min(this.engine.total, anchor.row + records.length),
    );
    for (const [index, row] of rows.entries())
      for (const [offset, text] of records[index].entries()) {
        const column = this.display[anchor.col + offset];
        if (
          !column ||
          !this.canEdit(sourceRow(row), column) ||
          column.key.startsWith("__ROW_PATH__") ||
          ((row.__ROW_PATH__ as unknown[] | undefined)?.length &&
            (row.__ROW_PATH__ as unknown[]).length <= this.state.group.length)
        )
          continue;
        const value = /float|integer/.test(column.type)
          ? text === ""
            ? null
            : Number(text)
          : column.type === "boolean"
            ? text.toLowerCase() === "true"
            : column.type === "date" || column.type === "datetime"
              ? text || null
              : text;
        await this.actions.edit?.(sourceRow(row), column, value);
      }
    await this.actions.change();
  }

  async statistics() {
    const dataKey = `${this.engine.revision}:${this.bodyGeneration}`;
    const key = JSON.stringify([
      dataKey,
      this.ranges,
      this.display.map((column) => [column.key, column.groupLevel]),
    ]);
    if (this.statisticsKey === key) {
      await this.statisticsTask;
      return;
    }
    this.statisticsKey = key;
    if (!this.ranges.length) {
      this.actions.stats("");
      return;
    }
    if (this.statisticsRows?.key !== dataKey)
      this.statisticsRows = {
        key: dataKey,
        rows: this.engine
          .visibleData(this.state)
          .then((rows) => this.projectRows(rows)),
      };
    const task = this.statisticsRows.rows.then((rows) => {
      if (this.disposed || this.statisticsKey !== key) return;
      let count = 0;
      let numericCount = 0;
      let sum = 0;
      let min: number | null = null;
      let max: number | null = null;
      for (const [rowIndex, row] of rows.entries()) {
        if (!row) continue;
        for (const [colIndex, column] of this.display.entries()) {
          if (!this.selected(rowIndex, colIndex)) continue;
          const path = row.__ROW_PATH__ as unknown[] | undefined;
          let value = column.key.startsWith("__ROW_PATH__")
            ? path &&
              path.length <= this.state.group.length &&
              (column.groupLevel === undefined || column.groupLevel === path.length - 1)
              ? String(path.at(-1) ?? "")
              : null
            : path &&
                path.length <= this.state.group.length &&
                !this.state.aggregates[column.field]
              ? null
              : row[column.key];
          if (value == null || value === "") continue;
          count++;
          if (typeof value === "object" && "value" in value)
            value = (value as { value: unknown }).value;
          if (value === "") continue;
          if (typeof value === "string") value = Number(value);
          if (typeof value !== "number" || Number.isNaN(value)) continue;
          numericCount++;
          sum += value;
          if (min === null || value < min) min = value;
          if (max === null || value > max) max = value;
        }
      }
      if (count <= 1) {
        this.actions.stats("");
        return;
      }
      if (numericCount <= 1) {
        this.actions.stats(`Count: ${formatWorkspaceStatistic(count)}`);
        return;
      }
      this.actions.stats(
        `Average: ${formatWorkspaceStatistic(sum / numericCount)}   Count: ${formatWorkspaceStatistic(count)}   Min: ${formatWorkspaceStatistic(min!)}   Max: ${formatWorkspaceStatistic(max!)}   Sum: ${formatWorkspaceStatistic(sum)}`,
      );
    });
    this.statisticsTask = task;
    await task;
  }

  private canEdit(row: Row, column: Column) {
    return (
      this.actions.isEditable?.(row, column) ?? !!this.actions.capabilities?.editable
    );
  }
  private beginEdit(cell: Cell, initial?: string) {
    if (!this.actions.capabilities?.editable) return;
    const column = this.display[cell.col];
    const row = this.rows[cell.row - this.start];
    const element = this.canvas.querySelector<HTMLElement>(
      `[data-row="${cell.row}"][data-col="${cell.col}"]`,
    );
    if (
      !column ||
      !row ||
      !this.canEdit(sourceRow(row), column) ||
      !element ||
      column.key.startsWith("__ROW_PATH__") ||
      element.querySelector(".native-cell-editor")
    )
      return;
    const path = row.__ROW_PATH__ as unknown[] | undefined;
    if (path && path.length <= this.state.group.length) return;
    const original = sourceRow(row);
    const value = original[column.field];
    const input = document.createElement("input");
    input.className = "native-cell-editor";
    input.setAttribute("aria-label", `Edit ${column.label || column.field}`);
    input.type = /float|integer/.test(column.type)
      ? "number"
      : column.type === "date" || column.type === "datetime"
        ? "date"
        : "text";
    if (input.type === "number") input.step = "any";
    input.value = initial ?? String(value ?? "");
    element.replaceChildren(input);
    element.classList.add("cell-editing");
    const rendered = this.renderedRows.get(this.rowKey(row))?.cells.get(column.key);
    let ended = false;
    const finish = async (save: boolean) => {
      if (ended) return;
      ended = true;
      try {
        if (save) {
          const value =
            input.type === "number"
              ? input.value === ""
                ? null
                : Number(input.value)
              : input.type === "date"
                ? input.value || null
                : column.type === "boolean"
                  ? input.value.toLowerCase() === "true"
                  : input.value;
          await this.actions.edit?.(original, column, value);
        }
        element.classList.remove("cell-editing");
        if (rendered) {
          this.disposeCell(rendered);
          rendered.kind = "";
          rendered.signature = "";
        }
        await this.actions.change();
        this.el.focus({ preventScroll: true });
      } catch (error) {
        this.error(error);
      }
    };
    input.onkeydown = (event) => {
      if (event.key === "Enter" || event.key === "Escape" || event.key === "Tab") {
        event.preventDefault();
        event.stopPropagation();
        const tab = event.key === "Tab";
        const shift = event.shiftKey;
        void finish(event.key !== "Escape").then(() => {
          if (tab)
            this.el.dispatchEvent(
              new KeyboardEvent("keydown", {
                key: "Tab",
                shiftKey: shift,
                bubbles: true,
                cancelable: true,
              }),
            );
        });
      }
    };
    input.onblur = () => void finish(true);
    input.focus();
    if (input.type !== "date") input.select();
  }

  private keydown(event: KeyboardEvent) {
    if ((event.target as Element).closest("button,input,select,textarea")) return;
    const group = (event.target as Element).closest<HTMLElement>(
      ".grid-header-group-cell",
    );
    if (group) {
      this.groupHeaderKeydown(event, group);
      return;
    }
    const header = (event.target as Element).closest<HTMLElement>(".grid-header-cell");
    if (header) {
      const index = Number(header.dataset.displayIndex);
      const column = this.display[index];
      if (event.key === "ArrowUp") {
        const parent = [
          ...this.head.querySelectorAll<HTMLElement>(
            ".grid-header-group-cell[role=columnheader]",
          ),
        ].find(
          (group) =>
            Number(group.dataset.level) === (column.headerPath?.length ?? 0) - 1 &&
            Number(group.dataset.start) <= index &&
            Number(group.dataset.end) > index,
        );
        if (parent) {
          event.preventDefault();
          this.focusGroup(
            parent.dataset.groupKey!,
            Number(parent.dataset.level),
            column.key,
          );
        }
        return;
      }
      if (
        (event.altKey && event.key === "ArrowDown") ||
        ((event.ctrlKey || event.metaKey) && event.key === "Enter")
      )
        return;
      if (
        (event.shiftKey || event.altKey) &&
        ["ArrowLeft", "ArrowRight"].includes(event.key)
      ) {
        event.preventDefault();
        if (event.altKey) {
          this.headerResizeMultiplier++;
          const width = this.width(column);
          const next = event.shiftKey ? this.display[index + 1] : undefined;
          const adjacent =
            next && this.pinSide(next) === this.pinSide(column) ? next : undefined;
          const adjacentWidth = adjacent ? this.width(adjacent) : 0;
          const sign =
            (event.key === "ArrowLeft" ? -1 : 1) *
            (this.pinSide(column) === "right" ? -1 : 1);
          const room = this.pinSide(column)
            ? Math.max(
                0,
                this.body.clientWidth -
                  50 -
                  this.display
                    .filter((column) => this.pinSide(column))
                    .reduce((sum, column) => sum + this.width(column), 0),
              )
            : Number.POSITIVE_INFINITY;
          const delta = Math.max(
            (column.minWidth ?? 50) - width,
            adjacent
              ? adjacentWidth - (adjacent.maxWidth ?? Number.POSITIVE_INFINITY)
              : Number.NEGATIVE_INFINITY,
            Math.min(
              (column.maxWidth ?? Number.POSITIVE_INFINITY) - width,
              room,
              adjacent
                ? adjacentWidth - (adjacent.minWidth ?? 50)
                : Number.POSITIVE_INFINITY,
              sign * this.headerResizeMultiplier,
            ),
          );
          this.state.widths[column.key] = width + delta;
          if (adjacent) this.state.widths[adjacent.key] = adjacentWidth - delta;
          void this.actions.change().then(() => this.focusHeader(column.key));
        } else {
          const next = this.display[index + (event.key === "ArrowLeft" ? -1 : 1)];
          if (next)
            void Promise.resolve(
              this.moveHeaders([column.key], next.key, this.pinSide(column)),
            ).then(() => this.focusHeader(column.key));
        }
        return;
      }
      if (["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) {
        event.preventDefault();
        const modifier = event.ctrlKey || event.metaKey;
        const next =
          event.key === "Home" || (modifier && event.key === "ArrowLeft")
            ? 0
            : event.key === "End" || (modifier && event.key === "ArrowRight")
              ? this.display.length - 1
              : Math.max(
                  0,
                  Math.min(
                    this.display.length - 1,
                    index + (event.key === "ArrowRight" ? 1 : -1),
                  ),
                );
        this.focusHeader(this.display[next].key);
        return;
      }
      if (event.key === "ArrowDown" || event.key === "Escape") {
        event.preventDefault();
        this.focusedCell = { row: this.focusedCell?.row ?? 0, col: index };
        this.ranges = this.actions.capabilities?.suppressCellSelection
          ? []
          : [{ start: this.focusedCell, end: this.focusedCell }];
        this.el.focus({ preventScroll: true });
        this.paintSelection();
        void this.statistics();
        return;
      }
      if (event.key === "Enter") {
        event.preventDefault();
        void this.sort(
          this.state.pivotMode && !column.key.startsWith("__ROW_PATH__")
            ? column.key
            : column.field,
          event.shiftKey,
        );
        return;
      }
      return;
    }
    const modifier = event.ctrlKey || event.metaKey;
    if (
      this.actions.capabilities?.editable &&
      !modifier &&
      (event.key === "F2" || (event.key.length === 1 && event.key !== " "))
    ) {
      const cell = this.focusedCell ?? this.ranges.at(-1)?.end;
      if (cell) {
        event.preventDefault();
        this.beginEdit(cell, event.key === "F2" ? undefined : event.key);
      }
      return;
    }
    if (
      modifier &&
      event.key.toLowerCase() === "x" &&
      this.actions.capabilities?.editable
    ) {
      event.preventDefault();
      void this.copy()
        .then(() => this.clearCells())
        .catch((error) => toast(String(error), true));
      return;
    }
    if (
      ["Delete", "Backspace"].includes(event.key) &&
      this.actions.capabilities?.editable
    ) {
      event.preventDefault();
      void this.clearCells().catch((error) => toast(String(error), true));
      return;
    }
    if (
      modifier &&
      event.key.toLowerCase() === "v" &&
      this.actions.capabilities?.editable
    ) {
      event.preventDefault();
      void this.paste().catch((error) => toast(String(error), true));
      return;
    }
    if (event.key === "Enter") {
      if (this.actions.capabilities?.editable) {
        const cell = this.focusedCell ?? this.ranges.at(-1)?.end;
        if (cell) {
          event.preventDefault();
          this.beginEdit(cell);
        }
        return;
      }
      const focus = this.focusedCell ?? this.ranges.at(-1)?.end;
      const column = focus ? this.display[focus.col] : undefined;
      const row = focus ? this.rows[focus.row - this.start] : undefined;
      const path = row?.__ROW_PATH__ as unknown[] | undefined;
      if (
        focus &&
        column?.key.startsWith("__ROW_PATH__") &&
        path &&
        path.length <= this.state.group.length &&
        (!this.state.pivotMode || path.length < this.state.group.length)
      ) {
        event.preventDefault();
        void this.engine
          .toggleGroup(
            this.state,
            focus.row,
            !this.state.expandedGroups.includes(JSON.stringify(path)),
          )
          .then(() => this.actions.change())
          .catch((error) => this.error(error));
      }
      return;
    }
    if (
      event.key === "ArrowUp" &&
      !event.shiftKey &&
      !modifier &&
      (this.focusedCell?.row ?? this.ranges.at(-1)?.end.row) ===
        (this.state.pagination ? this.page * this.state.pageSize : 0)
    ) {
      event.preventDefault();
      const index = this.focusedCell?.col ?? this.ranges.at(-1)!.end.col;
      this.head.querySelector<HTMLElement>(`[data-display-index="${index}"]`)?.focus();
      return;
    }
    if (modifier && event.key.toLowerCase() === "a") {
      event.preventDefault();
      if (this.actions.capabilities?.suppressCellSelection) return;
      this.ranges = [
        {
          start: { row: 0, col: 0 },
          end: { row: this.engine.total - 1, col: this.display.length - 1 },
        },
      ];
      this.paintSelection();
      void this.statistics();
    } else if (modifier && event.key.toLowerCase() === "c") {
      event.preventDefault();
      void this.copy(event.shiftKey).catch((error) => toast(String(error), true));
    } else if (event.key === "Escape") {
      this.clearSelection();
    } else if (event.key === " ") {
      if (this.actions.capabilities?.editable) {
        const focus = this.focusedCell ?? this.ranges.at(-1)?.end;
        if (focus && this.display[focus.col]?.type === "boolean") {
          event.preventDefault();
          this.canvas
            .querySelector<HTMLInputElement>(
              `.grid-cell[data-row="${focus.row}"][data-col="${focus.col}"] input[type=checkbox]`,
            )
            ?.click();
          return;
        }
      }
      event.preventDefault();
      const row = this.focusedCell?.row ?? this.ranges.at(-1)?.end.row;
      if (row !== undefined) this.selectRow(row, true);
      this.paintSelection();
    } else if (
      [
        "ArrowDown",
        "ArrowUp",
        "ArrowLeft",
        "ArrowRight",
        "Tab",
        "Enter",
        "Home",
        "End",
        "PageDown",
        "PageUp",
      ].includes(event.key)
    ) {
      event.preventDefault();
      if (!this.display.length || !this.engine.total) return;
      const firstRow = this.state.pagination ? this.page * this.state.pageSize : 0;
      const lastRow = Math.min(
        this.engine.total - 1,
        this.state.pagination
          ? firstRow + this.state.pageSize - 1
          : this.engine.total - 1,
      );
      const current = this.focusedCell ??
        this.ranges.at(-1)?.end ?? { row: firstRow, col: 0 };
      const end = { ...current };
      const page = Math.max(1, Math.floor(this.body.clientHeight / this.rowHeight) - 1);
      if (event.key === "ArrowDown") end.row = modifier ? lastRow : end.row + 1;
      if (event.key === "ArrowUp") end.row = modifier ? firstRow : end.row - 1;
      if (event.key === "ArrowRight")
        end.col = modifier ? this.display.length - 1 : end.col + 1;
      if (event.key === "ArrowLeft") end.col = modifier ? 0 : end.col - 1;
      if (event.key === "Home") {
        end.col = 0;
        if (modifier) end.row = firstRow;
      }
      if (event.key === "End") {
        end.col = this.display.length - 1;
        if (modifier) end.row = lastRow;
      }
      if (event.key === "PageDown") end.row += page;
      if (event.key === "PageUp") end.row -= page;
      if (event.key === "Enter") end.row += event.shiftKey ? -1 : 1;
      if (event.key === "Tab") {
        if (!this.ranges.length && !this.focusedCell) end.col = 0;
        else end.col += event.shiftKey ? -1 : 1;
        if (end.col >= this.display.length) {
          end.col = 0;
          end.row++;
        }
        if (end.col < 0) {
          end.col = this.display.length - 1;
          end.row--;
        }
        if (end.row < firstRow) {
          this.focusHeader(this.display.at(-1)!.key);
          return;
        }
        if (end.row > lastRow) {
          this.focusOutsideGrid();
          return;
        }
      }
      end.row = Math.max(firstRow, Math.min(lastRow, end.row));
      end.col = Math.max(0, Math.min(this.display.length - 1, end.col));
      if (this.actions.capabilities?.suppressCellSelection) this.ranges = [];
      else if (event.shiftKey && !["Tab", "Enter"].includes(event.key)) {
        if (this.ranges.length) {
          this.ranges.at(-1)!.end = end;
          delete this.ranges.at(-1)!.columns;
        } else this.ranges = [{ start: current, end }];
      } else this.ranges = [{ start: end, end }];
      this.focusedCell = end;
      const show = async () => {
        if (
          this.state.pagination &&
          this.page !== Math.floor(end.row / this.state.pageSize)
        ) {
          this.page = Math.floor(end.row / this.state.pageSize);
          this.body.scrollTop = 0;
          await this.actions.change();
        }
        const y =
          (end.row - (this.state.pagination ? this.page * this.state.pageSize : 0)) *
          this.rowHeight;
        if (y < this.logicalScrollTop()) this.setLogicalScrollTop(y);
        if (y + this.rowHeight > this.logicalScrollTop() + this.body.clientHeight)
          this.setLogicalScrollTop(y + this.rowHeight - this.body.clientHeight);
        const column = this.display[end.col];
        if (!this.pinSide(column)) {
          const left = this.display
            .slice(0, end.col)
            .reduce((sum, col) => sum + this.width(col), 0);
          const pinnedLeft = this.display
            .filter((col) => this.pinSide(col) === "left")
            .reduce((sum, col) => sum + this.width(col), 0);
          const pinnedRight = this.display
            .filter((col) => this.pinSide(col) === "right")
            .reduce((sum, col) => sum + this.width(col), 0);
          if (left < this.body.scrollLeft + pinnedLeft)
            this.body.scrollLeft = left - pinnedLeft;
          if (
            left + this.width(column) >
            this.body.scrollLeft + this.body.clientWidth - pinnedRight
          )
            this.body.scrollLeft =
              left + this.width(column) - this.body.clientWidth + pinnedRight;
        }
        await this.renderBody();
        this.paintSelection();
        await this.statistics();
      };
      void show().catch((error) => this.error(error));
    }
  }

  private focusOutsideGrid() {
    const scope = this.el.getRootNode() as Document | ShadowRoot;
    const candidates = [
      ...scope.querySelectorAll<HTMLElement>(
        "button,a[href],input,select,textarea,[tabindex]",
      ),
    ].filter(
      (element) =>
        element.tabIndex >= 0 &&
        !element.matches(":disabled") &&
        element.getClientRects().length &&
        !this.el.contains(element),
    );
    const next = candidates.find(
      (element) =>
        !!(this.el.compareDocumentPosition(element) & Node.DOCUMENT_POSITION_FOLLOWING),
    );
    if (next) next.focus();
    else {
      const guard = document.createElement("span");
      guard.tabIndex = -1;
      this.el.after(guard);
      guard.focus();
      setTimeout(() => guard.remove(), 0);
    }
  }

  autosize(field?: string, includeGroups = true) {
    const fontOf = (element: Element) => {
      const style = getComputedStyle(element);
      return `${style.fontStyle} ${style.fontWeight} ${style.fontSize}/${style.lineHeight} ${style.fontFamily}`;
    };
    const measure = document.createElement("span");
    const cache = new Map<string, number>();
    const font = fontOf(this.canvas.querySelector(".cell-value") ?? this.el);
    const headerFont = fontOf(this.head.querySelector(".column-label") ?? this.el);
    measure.style.cssText =
      'position:fixed;left:-100000px;top:0;width:max-content;white-space:pre;visibility:hidden;font-variant-numeric:tabular-nums;font-feature-settings:"tnum";';
    document.body.append(measure);
    const textWidth = (text: string, header = false) => {
      const key = `${header}:${text}`;
      if (cache.has(key)) return cache.get(key)!;
      measure.style.font = header ? headerFont : font;
      measure.style.fontVariantNumeric = header ? "normal" : "tabular-nums";
      measure.style.fontFeatureSettings = header ? "normal" : '"tnum"';
      measure.textContent = text;
      const width = measure.getBoundingClientRect().width;
      cache.set(key, width);
      return width;
    };
    const completed = new Set<string>();
    let changed = true;
    while (changed) {
      changed = false;
      const pinnedWidth = this.display
        .filter((column) => this.pinSide(column))
        .reduce((sum, column) => sum + this.width(column), 0);
      const left = this.body.scrollLeft - 200;
      const right = this.body.scrollLeft + this.body.clientWidth - pinnedWidth + 200;
      let offset = 0;
      const rendered = new Set(
        this.display
          .filter((column) => {
            if (this.pinSide(column)) return true;
            const start = offset;
            offset += this.width(column);
            return offset >= left && start <= right;
          })
          .map((column) => column.key),
      );
      for (const [index, col] of this.display.entries()) {
        if (
          (field && col.key !== field && col.field !== field) ||
          completed.has(col.key) ||
          !rendered.has(col.key)
        )
          continue;
        completed.add(col.key);
        changed = true;
        const headerCell = this.head.querySelector<HTMLElement>(
          `[data-display-index="${index}"]`,
        )!;
        const headerStyle = getComputedStyle(headerCell);
        const padding =
          Number.parseFloat(headerStyle.paddingLeft) +
          Number.parseFloat(headerStyle.paddingRight);
        const header =
          textWidth(col.label, true) +
          padding +
          (this.actions.capabilities?.suppressHeaderMenuButton ? 12 : 32);
        const values = [
          ...this.canvas.querySelectorAll<HTMLElement>(
            `.grid-cell[data-col="${index}"]`,
          ),
        ];
        const content = Math.max(
          0,
          ...values.map((cell) => {
            if (cell.querySelector(".native-sparkline")) return 0;
            const text =
              cell.querySelector<HTMLElement>(".cell-value") ??
              cell
                .querySelector(".source-hover-cell")
                ?.shadowRoot?.querySelector<HTMLElement>("p");
            if (text)
              return (
                textWidth(text.textContent ?? "") +
                padding +
                (this.state.transpose && col.field === "Index" ? 0 : 4)
              );
            const style = getComputedStyle(cell);
            const outerPadding =
              Number.parseFloat(style.paddingLeft) +
              Number.parseFloat(style.paddingRight) +
              Number.parseFloat(style.borderLeftWidth) +
              Number.parseFloat(style.borderRightWidth);
            const toggle = cell.querySelector<HTMLElement>(
              ".group-toggle,.group-spacer",
            );
            const label = cell.querySelector<HTMLElement>(".group-value");
            const count = cell.querySelector<HTMLElement>(".group-child-count");
            const toggleStyle = toggle ? getComputedStyle(toggle) : undefined;
            return (
              textWidth(cell.textContent ?? "") +
              outerPadding +
              (toggleStyle
                ? Number.parseFloat(toggleStyle.width) +
                  Number.parseFloat(toggleStyle.marginRight)
                : 0) +
              (label ? Number.parseFloat(getComputedStyle(label).paddingLeft) : 0) +
              (count ? Number.parseFloat(getComputedStyle(count).marginLeft) : 0)
            );
          }),
        );
        this.state.widths[col.key] = Math.min(
          col.maxWidth ?? Number.POSITIVE_INFINITY,
          Math.max(col.minWidth ?? 50, Math.round(Math.max(header, content)) + 20),
        );
      }
    }
    if (includeGroups) {
      const groups = [
        ...this.head.querySelectorAll<HTMLElement>(
          ".grid-header-group-cell:not(.grid-header-group-padding)",
        ),
      ]
        .filter((group) => {
          const children = this.display.slice(
            Number(group.dataset.start),
            Number(group.dataset.end),
          );
          return children.some((column) => completed.has(column.key));
        })
        .reverse();
      for (const group of groups) {
        const columns = this.display.slice(
          Number(group.dataset.start),
          Number(group.dataset.end),
        );
        const widths = columns.map((column) => this.width(column));
        const current = widths.reduce((sum, width) => sum + width, 0);
        const style = getComputedStyle(group);
        measure.style.font = fontOf(group);
        measure.textContent = group.firstChild?.textContent ?? "";
        const preferred =
          Math.round(
            measure.getBoundingClientRect().width +
              Number.parseFloat(style.paddingLeft) +
              Number.parseFloat(style.paddingRight) +
              (group.querySelector(".pivot-group-toggle") ? 28 : 0),
          ) + 20;
        if (preferred > current) this.setGroupWidths(columns, widths, preferred);
      }
    }
    measure.remove();
  }

  async resetColumns(autosize = true) {
    clearTimeout(this.sortTimer);
    const columns = this.engine.columns;
    this.state.secondaryOrder = undefined;
    this.state.flexPinnedWidths = {};
    this.state.order = [
      ...columns.map((column) => column.field),
      ...this.state.formulas.map((formula) => formula.name),
    ];
    this.state.hidden = columns
      .filter((column) => column.hide)
      .map((column) => column.field);
    this.state.widths = {};
    this.state.pinned = Object.fromEntries(
      columns.flatMap((column) =>
        column.field.toLowerCase() === "index"
          ? [[column.field, "left" as const]]
          : column.pinned
            ? [[column.field, column.pinned]]
            : [],
      ),
    );
    this.state.sort = [];
    this.state.group = columns
      .filter((column) => column.rowGroup)
      .map((column) => column.field);
    this.state.pivot = [];
    this.state.aggregates = Object.fromEntries(
      columns
        .filter((column) => column.aggFunc)
        .map((column) => [column.field, column.aggFunc!]),
    );
    this.state.expandedGroups = [];
    this.state.pivotExpandedGroups = [];
    await this.render(true);
    if (autosize) this.autosize();
    await this.actions.change();
  }

  get modernColumnMenu() {
    return this.actions.capabilities?.columnMenuMode === "new";
  }

  columnMenu(col: DisplayColumn, x: number, y: number) {
    this.popup?.close();
    this.popup = columnPopup(this, col, x, y);
  }

  filterDialog(column: Column) {
    const header = [...this.head.querySelectorAll<HTMLElement>("[data-column]")].find(
      (cell) => cell.dataset.column === column.field,
    );
    const rect = header?.getBoundingClientRect() ?? this.el.getBoundingClientRect();
    this.popup?.close();
    this.popup = columnPopup(this, column, rect.left + 12, rect.top + 16, "filter");
  }

  dispose() {
    for (const timers of this.copyFlashTimers.values())
      for (const timer of timers) clearTimeout(timer);
    this.copyFlashTimers.clear();
    this.removeTheme();
    this.disposed = true;
    this.renderVersion++;
    if (this.scrollFrame !== undefined) cancelAnimationFrame(this.scrollFrame);
    for (const row of this.renderedRows.values()) this.disposeRow(row);
    this.renderedRows.clear();
    this.bodyCache.clear();
    this.statisticsRows = undefined;
    this.statisticsKey = "";
    this.popup?.close();
    clearTimeout(this.sortTimer);
    this.headerTooltips.abort();
    this.pointerController.abort();
    this.resize.disconnect();
  }
}
