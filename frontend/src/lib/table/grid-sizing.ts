import type { State } from "./engine";
import type { DisplayColumn } from "./grid-model";

export type ColumnGeometry = {
  width: (column: DisplayColumn) => number;
  pinSide: (column: DisplayColumn) => "left" | "right" | undefined;
};

export function setColumnGroupWidths(
  columns: DisplayColumn[],
  initial: number[],
  target: number,
  widths: Record<string, number>,
) {
  const weights = new Map(columns.map((column, index) => [column.key, initial[index]]));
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
        widths[column.key] = next - used;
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
      widths[column.key] = width;
      remaining -= width;
    }
    pending = pending.filter((column) => !constrained.includes(column));
  }
}
export function allocateFlexWidths(
  flexible: DisplayColumn[],
  remaining: number,
): Map<string, number> {
  const widths = new Map<string, number>();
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
        widths.set(column.key, width);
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
      widths.set(column.key, width);
      remaining = Math.max(0, remaining - width);
    }
    pending = pending.filter((column) => !constrained.includes(column));
  }
  return widths;
}
export function autosizeColumns(
  elements: {
    root: HTMLElement;
    head: HTMLElement;
    body: HTMLElement;
    canvas: HTMLElement;
  },
  columns: DisplayColumn[],
  state: Pick<State, "widths" | "transpose">,
  geometry: ColumnGeometry,
  settings: {
    field?: string;
    includeGroups: boolean;
    suppressHeaderMenuButton?: boolean;
  },
) {
  const { field, includeGroups } = settings;
  const fontOf = (element: Element) => {
    const style = getComputedStyle(element);
    return `${style.fontStyle} ${style.fontWeight} ${style.fontSize}/${style.lineHeight} ${style.fontFamily}`;
  };
  const measure = document.createElement("span");
  const cache = new Map<string, number>();
  const font = fontOf(elements.canvas.querySelector(".cell-value") ?? elements.root);
  const headerFont = fontOf(
    elements.head.querySelector(".column-label") ?? elements.root,
  );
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
    const pinnedWidth = columns
      .filter((column) => geometry.pinSide(column))
      .reduce((sum, column) => sum + geometry.width(column), 0);
    const left = elements.body.scrollLeft - 200;
    const right =
      elements.body.scrollLeft + elements.body.clientWidth - pinnedWidth + 200;
    let offset = 0;
    const rendered = new Set(
      columns
        .filter((column) => {
          if (geometry.pinSide(column)) return true;
          const start = offset;
          offset += geometry.width(column);
          return offset >= left && start <= right;
        })
        .map((column) => column.key),
    );
    for (const [index, col] of columns.entries()) {
      if (
        (field && col.key !== field && col.field !== field) ||
        completed.has(col.key) ||
        !rendered.has(col.key)
      )
        continue;
      completed.add(col.key);
      changed = true;
      const headerCell = elements.head.querySelector<HTMLElement>(
        `[data-display-index="${index}"]`,
      )!;
      const headerStyle = getComputedStyle(headerCell);
      const padding =
        Number.parseFloat(headerStyle.paddingLeft) +
        Number.parseFloat(headerStyle.paddingRight);
      const header =
        textWidth(col.label, true) +
        padding +
        (settings.suppressHeaderMenuButton ? 12 : 32);
      const values = [
        ...elements.canvas.querySelectorAll<HTMLElement>(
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
              (state.transpose && col.field === "Index" ? 0 : 4)
            );
          const style = getComputedStyle(cell);
          const outerPadding =
            Number.parseFloat(style.paddingLeft) +
            Number.parseFloat(style.paddingRight) +
            Number.parseFloat(style.borderLeftWidth) +
            Number.parseFloat(style.borderRightWidth);
          const toggle = cell.querySelector<HTMLElement>(".group-toggle,.group-spacer");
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
      state.widths[col.key] = Math.min(
        col.maxWidth ?? Number.POSITIVE_INFINITY,
        Math.max(col.minWidth ?? 50, Math.round(Math.max(header, content)) + 20),
      );
    }
  }
  if (includeGroups) {
    const groups = [
      ...elements.head.querySelectorAll<HTMLElement>(
        ".grid-header-group-cell:not(.grid-header-group-padding)",
      ),
    ]
      .filter((group) => {
        const children = columns.slice(
          Number(group.dataset.start),
          Number(group.dataset.end),
        );
        return children.some((column) => completed.has(column.key));
      })
      .reverse();
    for (const group of groups) {
      const groupColumns = columns.slice(
        Number(group.dataset.start),
        Number(group.dataset.end),
      );
      const widths = groupColumns.map((column) => geometry.width(column));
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
      if (preferred > current)
        setColumnGroupWidths(groupColumns, widths, preferred, state.widths);
    }
  }
  measure.remove();
}
