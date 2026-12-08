import { createElement, useLayoutEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

import { toast } from "sonner";
import type { Column, Row } from "./model";
type Entry = { host: HTMLElement; node: ReactNode };
export class TableCellPortals {
  api?: import("./types").WorkspaceTableApi;
  entries = new Map<HTMLElement, Entry>();
  listeners = new Set<() => void>();
  version = 0;
  set(host: HTMLElement, node: ReactNode) {
    this.entries.set(host, { host, node });
    this.changed();
  }
  delete(host: HTMLElement) {
    this.entries.delete(host);
    this.changed();
  }
  changed() {
    this.version++;
    for (const listener of this.listeners) listener();
  }
}
const owners = new WeakMap<HTMLElement, TableCellPortals>();
export const registerTableCellPortals = (
  element: HTMLElement,
  portals: TableCellPortals,
) => {
  owners.set(element, portals);
  return () => owners.delete(element);
};
export function TableCellPortalOutlet({ portals }: { portals: TableCellPortals }) {
  const [, update] = useState(0);
  useLayoutEffect(() => {
    const listener = () => update(portals.version);
    portals.listeners.add(listener);
    return () => {
      portals.listeners.delete(listener);
    };
  }, [portals]);
  return (
    <>
      {[...portals.entries.values()].map(({ host, node }) => createPortal(node, host))}
    </>
  );
}
export async function mountSourceHoverCell(
  host: HTMLElement,
  column: Column,
  row: Row,
  columns: Column[],
  decimals: number,
) {
  const grid = host.closest<HTMLElement>(".workspace-grid"),
    owner = grid && owners.get(grid);
  if (!owner) throw new Error("The table cell React context is unavailable.");
  const source =
    typeof column.cellRenderer === "function"
      ? undefined
      : await import("~/components/General/Table/AgGrid");
  const update = (column: Column, row: Row, columns: Column[], decimals: number) => {
    const metadata = Object.fromEntries(
        columns.map((column) => [
          column.field,
          { ...column, headerName: column.label },
        ]),
      ),
      base = {
        value:
          row[(column as any).key ?? column.field] ??
          row[owner.api?.engine.sourceKey((column as any).key ?? column.field)] ??
          row[column.field],
        data: row,
        colDef: {
          ...column,
          headerName: column.label,
          field: column.field,
          colId:
            owner.api?.getColumn((column as any).key ?? column.field)?.getColId() ??
            column.field,
        },
        column: owner.api?.getColumn(column.field),
        api: owner.api,
        valueFormatted:
          typeof (column as any).valueFormatter === "function"
            ? (column as any).valueFormatter({
                value:
                  row[(column as any).key ?? column.field] ??
                  row[
                    owner.api?.engine.sourceKey((column as any).key ?? column.field)
                  ] ??
                  row[column.field],
                data: row,
                colDef: column,
                api: owner.api,
              })
            : undefined,
      },
      extra =
        typeof column.cellRendererParams === "function"
          ? column.cellRendererParams(base)
          : column.cellRendererParams,
      params = {
        ...base,
        widgetColDefs: metadata,
        decimalPlacesToUse: decimals,
        hoverCard: column.renderFnParams?.hoverCard,
        ...extra,
      },
      Component =
        typeof column.cellRenderer === "function"
          ? column.cellRenderer
          : source!.HoverCardCellRenderer;
    owner.set(host, createElement(Component, params));
  };
  update(column, row, columns, decimals);
  return { update, dispose: () => owner.delete(host) };
}
export function showSelectionLimit(count: number) {
  toast.error(
    `Selection exceeds the ${(500000).toLocaleString()} cell limit (${count.toLocaleString()} cells).`,
  );
}
