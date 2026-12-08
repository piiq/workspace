import type { State } from "./engine";
import type { DisplayColumn } from "./grid-model";
import { type ColumnGeometry, setColumnGroupWidths } from "./grid-sizing";
import { escapeHtml, icon } from "./ui";

type HeaderResize = {
  columns: () => DisplayColumn[];
  state: Pick<State, "widths">;
  geometry: ColumnGeometry;
  viewport: HTMLElement;
  layout: () => void;
  changed: () => Promise<void>;
};

export function bindHeaderGroupResize(
  handle: HTMLElement,
  column: DisplayColumn,
  start: number,
  end: number,
  level: number,
  resize: HeaderResize,
) {
  handle.onpointerdown = (event) => {
    event.preventDefault();
    const startX = event.clientX;
    const cols = resize.columns().slice(start, end);
    const widths = cols.map((c) => resize.geometry.width(c));
    const total = widths.reduce((sum, width) => sum + width, 0);
    let adjacent: DisplayColumn[] = [];
    if (event.shiftKey && end < resize.columns().length) {
      const next = resize.columns()[end];
      const prefix = next.headerPath?.slice(0, level + 1).join("\u0000");
      let nextEnd = end + 1;
      while (
        nextEnd < resize.columns().length &&
        prefix !== undefined &&
        resize
          .columns()
          [nextEnd].headerPath?.slice(0, level + 1)
          .join("\u0000") === prefix &&
        resize.geometry.pinSide(resize.columns()[nextEnd]) ===
          resize.geometry.pinSide(next)
      )
        nextEnd++;
      if (resize.geometry.pinSide(next) === resize.geometry.pinSide(column))
        adjacent = resize.columns().slice(end, nextEnd);
    }
    const adjacentWidths = adjacent.map((column) => resize.geometry.width(column));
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
        adjacent.length ? adjacentTotal - max(adjacent) : Number.NEGATIVE_INFINITY,
        Math.min(
          max(cols) - total,
          adjacent.length ? adjacentTotal - min(adjacent) : Number.POSITIVE_INFINITY,
          (move.clientX - startX) *
            (resize.geometry.pinSide(column) === "right" ? -1 : 1),
        ),
      );
      setColumnGroupWidths(cols, widths, total + delta, resize.state.widths);
      if (adjacent.length)
        setColumnGroupWidths(
          adjacent,
          adjacentWidths,
          adjacentTotal - delta,
          resize.state.widths,
        );
      resize.layout();
    };
    handle.onpointerup = () => {
      handle.onpointermove = null;
      void resize.changed();
    };
  };
}
export function bindHeaderColumnResize(
  handle: HTMLElement,
  col: DisplayColumn,
  displayIndex: number,
  resize: HeaderResize,
) {
  handle.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    event.stopPropagation();
    if (col.resizable === false) return;
    const startX = event.clientX;
    const width = resize.geometry.width(col);
    const pinnedRoom =
      resize.viewport.clientWidth -
      50 -
      resize
        .columns()
        .filter((column) => resize.geometry.pinSide(column))
        .reduce((sum, column) => sum + resize.geometry.width(column), 0);
    const next = resize.columns()[displayIndex + 1];
    const adjacent =
      event.shiftKey &&
      next &&
      resize.geometry.pinSide(next) === resize.geometry.pinSide(col)
        ? next
        : undefined;
    const adjacentWidth = adjacent ? resize.geometry.width(adjacent) : 0;
    handle.setPointerCapture(event.pointerId);
    handle.onpointermove = (move) => {
      const movement =
        (move.clientX - startX) * (resize.geometry.pinSide(col) === "right" ? -1 : 1);
      if (resize.geometry.pinSide(col) && movement > pinnedRoom) return;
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
      resize.state.widths[col.key] = width + delta;
      if (adjacent) resize.state.widths[adjacent.key] = adjacentWidth - delta;
      resize.layout();
    };
    handle.onpointerup = () => {
      handle.onpointermove = null;
      void resize.changed();
    };
  });
}
export function createColumnHeader(
  col: DisplayColumn,
  displayIndex: number,
  appearance: {
    width: number;
    height: number;
    pinned: boolean;
    pinStyle: string;
    sort?: State["sort"][number];
    menuVisible: boolean;
    filtered: boolean;
  },
): HTMLDivElement {
  const { width, height, pinned, pinStyle, sort, menuVisible, filtered } = appearance;
  const numeric =
    col.align === "right" ||
    (col.align === undefined && /float|integer/.test(col.type));
  const cell = document.createElement("div");
  cell.className = `grid-header-cell ${pinned ? "native-pinned" : ""} ${numeric ? "numeric" : ""}`;
  cell.setAttribute("role", "columnheader");
  cell.tabIndex = -1;
  cell.setAttribute("aria-label", col.label);
  cell.setAttribute(
    "aria-sort",
    sort ? (sort[1] === "asc" ? "ascending" : "descending") : "none",
  );
  cell.style.cssText = `width:${width}px;height:${height}px;${pinStyle}`;
  cell.draggable = true;
  cell.dataset.column = col.field;
  cell.dataset.displayIndex = String(displayIndex);
  const arrows =
    col.sortable === false
      ? ""
      : `<span class="sort-indicators ${sort ? "active" : ""}">${(["asc", "desc"] as const).map((direction) => `<button type="button" tabindex="-1" class="grid-sort-direction ${direction} ${sort?.[1] === direction ? "active" : ""}" aria-label="Sort ${escapeHtml(col.label)} ${direction === "asc" ? "ascending" : "descending"}" data-direction="${direction}">${icon("mdi-triangle-down")}</button>`).join("")}</span>`;
  const label = `<div class="column-label">${escapeHtml(col.label)}</div>`;
  const menu = !menuVisible
    ? ""
    : `<button type="button" tabindex="-1" class="column-menu ${filtered ? "filtered" : ""}" aria-label="${escapeHtml(col.label)} column menu">${icon("hamburger-icon")}</button>`;
  cell.innerHTML = `${numeric ? menu : ""}<div class="header-label-wrap">${numeric ? arrows + label : label + arrows}</div>${!numeric ? menu : ""}<span class="column-resize" aria-hidden="true"></span>`;
  return cell;
}
