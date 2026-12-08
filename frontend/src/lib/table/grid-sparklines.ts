import { sparklineMarkup } from "./grid-cells";
import type { Column, Row } from "./model";
export function mountSparkline(
  host: HTMLElement,
  column: Column,
  row: Row,
  width: number,
  height: number,
) {
  const update = (column: Column, row: Row, width: number, height: number) => {
    host.className = "native-sparkline";
    host.style.cssText = `display:block;width:${Math.max(1, width)}px;height:${Math.max(1, height)}px`;
    host.innerHTML = sparklineMarkup(
      row[column.sparkline?.dataField ?? column.field],
      Number(row.change ?? 0),
      column.sparkline,
      { width: Math.max(1, width), height: Math.max(1, height) },
    );
    host.setAttribute("aria-label", `${column.label} trend`);
  };
  update(column, row, width, height);
  return { update, destroy: () => host.replaceChildren() };
}
