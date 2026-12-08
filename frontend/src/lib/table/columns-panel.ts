import "./columns-panel.css";
import type { DataEngine, State } from "./engine";
import {
  columnAllowsGroup,
  columnAllowsPivot,
  columnAllowsValue,
} from "./grid-columns";
import {
  bindGridDrag,
  clearRoleDropPreview,
  dragColumnVisibility,
  previewRoleDrop,
} from "./grid-drag";
import { gridIcon } from "./grid-icons";
import type { Column } from "./model";
import { inheritTableTheme } from "./theme";
import { escape, icon, toast } from "./ui";

type PanelUI = {
  search: string;
  collapsed: Set<string>;
  scrollTop: number;
  closeMenu?: () => void;
};
type TreeNode = {
  label: string;
  path: string;
  children?: TreeNode[];
  column?: Column;
};
const panels = new WeakMap<HTMLElement, PanelUI>();

export function mountColumnsPanel(
  panel: HTMLElement,
  engine: DataEngine,
  state: State,
  { changed, popup = false }: { changed: () => Promise<void>; popup?: boolean },
): void {
  const ui = panels.get(panel) ?? {
    search: "",
    collapsed: new Set<string>(),
    scrollTop: 0,
  };
  ui.closeMenu?.();
  panels.set(panel, ui);
  const allColumns: Column[] = [
    ...engine.columns,
    ...(state.pivotMode ? [] : state.formulas).map((f) => ({
      field: f.name,
      label: f.name,
      type: "float" as const,
      width: 150,
    })),
  ];
  const ordered = [
    ...state.order,
    ...allColumns
      .map((c) => c.field)
      .filter((field) => !state.order.includes(field)),
  ]
    .map((field) => allColumns.find((c) => c.field === field))
    .filter((column): column is Column => !!column);
  const numeric = columnAllowsValue;
  const grouped = columnAllowsGroup;
  const selectable = (column: Column) =>
    !state.pivotMode ||
    numeric(column) ||
    grouped(column) ||
    columnAllowsPivot(column);
  const isSelected = (column: Column) =>
    state.pivotMode
      ? state.group.includes(column.field) ||
        Object.hasOwn(state.aggregates, column.field) ||
        state.pivot.includes(column.field)
      : !state.hidden.includes(column.field);
  const apply = async (focusField?: string) => {
    try {
      await changed();
      if (popup) mountColumnsPanel(panel, engine, state, { changed, popup });
      if (focusField)
        panel
          .querySelector<HTMLElement>(
            `[data-column-field="${CSS.escape(focusField)}"]`,
          )
          ?.focus();
    } catch (error) {
      toast(error instanceof Error ? error.message : String(error), true);
    }
  };
  const hide = (field: string, hidden: boolean) => {
    state.hidden = state.hidden.filter((value) => value !== field);
    if (hidden) state.hidden.push(field);
  };
  const bindDrag = (
    handle: HTMLElement,
    fields: string[],
    label: string,
    kind = "column",
  ) => {
    const scope = panel.closest<HTMLElement>(".grid-frame") ?? panel;
    let outside = false,
      removed = false,
      initialHidden: string[] = [];
    bindGridDrag(handle, {
      scope,
      label,
      fields,
      zone: kind,
      start: () => {
        initialHidden = [...state.hidden];
      },
      move: (point) => {
        const bounds = scope.getBoundingClientRect(),
          isOutside =
            point.event.clientX < bounds.left ||
            point.event.clientX > bounds.right ||
            point.event.clientY < bounds.top ||
            point.event.clientY > bounds.bottom;
        if (isOutside !== outside && kind === "column") {
          outside = isOutside;
          for (const field of fields) {
            hide(field, outside || initialHidden.includes(field));
            if (outside && state.pivotMode) {
              state.group = state.group.filter((value) => value !== field);
              state.pivot = state.pivot.filter((value) => value !== field);
              delete state.aggregates[field];
            }
          }
          void apply();
        }
        if (
          kind !== "column" &&
          !removed &&
          !point.target?.closest(
            `.native-column-drop-section[data-zone="${kind}"]`,
          )
        ) {
          removed = true;
          for (const field of fields) {
            if (kind === "group") {
              state.group = state.group.filter((value) => value !== field);
              hide(field, false);
            } else if (kind === "pivot")
              state.pivot = state.pivot.filter((value) => value !== field);
            else delete state.aggregates[field];
          }
          void apply();
        }
        const zone = point.target?.closest<HTMLElement>(
          ".native-column-drop-section",
        )?.dataset.zone;
        if (zone)
          return fields.some((field) => {
            const column = allColumns.find((column) => column.field === field);
            return (
              column &&
              (zone === "value"
                ? numeric(column)
                : zone === "pivot"
                  ? columnAllowsPivot(column)
                  : grouped(column))
            );
          })
            ? zone === "value"
              ? "aggregate"
              : zone === "pivot"
                ? "pivot"
                : "group"
            : "notAllowed";
        if (point.target?.closest(".native-row-group-panel")) return "group";
        return outside ? "hide" : point.accepted ? "move" : "notAllowed";
      },
    });
  };
  const select = (column: Column, selected: boolean) => {
    const field = column.field;
    if (!selectable(column)) return;
    if (!state.pivotMode) {
      hide(field, !selected);
      return;
    }
    if (!selected) {
      if (state.group.includes(field)) hide(field, false);
      state.group = state.group.filter((value) => value !== field);
      state.pivot = state.pivot.filter((value) => value !== field);
      delete state.aggregates[field];
    } else if (numeric(column)) state.aggregates[field] ??= "sum";
    else if (grouped(column)) {
      if (!state.group.includes(field)) {
        state.group.push(field);
        hide(field, true);
      }
    } else if (columnAllowsPivot(column) && !state.pivot.includes(field))
      state.pivot.push(field);
  };
  const root = document.createElement("div");
  root.className = `native-columns-panel ${popup ? "native-popup-columns-panel" : ""}`;
  root.innerHTML = `<div class="native-panel-resize" aria-hidden="true"></div><label class="native-pivot-mode"><input type="checkbox" class="native-pivot-input" aria-label="Pivot Mode" ${state.pivotMode ? "checked" : ""}><span>Pivot Mode</span></label><div class="native-column-select"><div class="native-column-select-header"><button type="button" class="native-tree-expand" aria-label="Expand or collapse all column groups">${gridIcon("tree-open")}</button><input type="checkbox" aria-label="Toggle All Columns Visibility"><div class="native-column-search table-column-select-header-filter-wrapper"><div class="table-wrapper table-input-wrapper table-text-field-input-wrapper"><input type="text" class="table-input-field-input table-text-field-input" data-column-search aria-label="Filter Columns Input" placeholder="Search..." value="${escape(ui.search)}"></div></div></div><div class="native-column-list" role="tree" aria-label="Column List ${allColumns.length} Columns"></div></div><div class="native-column-sections"></div>`;
  panel.replaceChildren(root);
  root.querySelector<HTMLInputElement>(".native-pivot-mode input")!.onchange = (
    event,
  ) => {
    state.pivotMode = (event.target as HTMLInputElement).checked;
    void apply();
  };
  const tree = root.querySelector<HTMLElement>(".native-column-list")!,
    toggleAll = root.querySelector<HTMLInputElement>(
      '[aria-label="Toggle All Columns Visibility"]',
    )!,
    expandAll = root.querySelector<HTMLButtonElement>(".native-tree-expand")!;
  const allWrapper = document.createElement("div");
  allWrapper.className =
    "table-wrapper table-input-wrapper table-checkbox-input-wrapper";
  toggleAll.className = "table-input-field-input table-checkbox-input";
  toggleAll.replaceWith(allWrapper);
  allWrapper.append(toggleAll);
  const treeNodes: TreeNode[] = [];
  for (const column of ordered) {
    let list = treeNodes,
      path = "";
    for (const group of column.groupPath ?? []) {
      path += `/${group}`;
      let node = list.find((node) => node.path === path);
      if (!node) {
        node = { label: group, path, children: [] };
        list.push(node);
      }
      list = node.children!;
    }
    list.push({ label: column.label, path: `${path}/${column.field}`, column });
  }
  const leaves = (node: TreeNode): Column[] =>
    node.column ? [node.column] : node.children!.flatMap(leaves);
  const matches = (column: Column) =>
    !ui.search ||
    `${column.groupPath?.join(" ") ?? ""} ${column.label}`
      .toLowerCase()
      .includes(ui.search.toLowerCase());
  const updateAll = () => {
    const filtered = ordered.filter(
      (column) => matches(column) && selectable(column),
    );
    toggleAll.disabled = !filtered.length;
    toggleAll.checked = filtered.length > 0 && filtered.every(isSelected);
    toggleAll.indeterminate = !toggleAll.checked && filtered.some(isSelected);
    allWrapper.classList.toggle("table-checked", toggleAll.checked);
    allWrapper.classList.toggle("table-indeterminate", toggleAll.indeterminate);
  };
  const setDragData = (event: DragEvent, fields: string[], kind = "column") => {
    event.dataTransfer?.setData("text/plain", fields[0]);
    event.dataTransfer?.setData(
      "application/x-openbb-columns",
      JSON.stringify(fields),
    );
    event.dataTransfer?.setData("application/x-openbb-zone", kind);
  };
  const dragFields = (event: DragEvent): string[] => {
    const json = event.dataTransfer?.getData("application/x-openbb-columns");
    if (json) {
      try {
        return JSON.parse(json) as string[];
      } catch {
        return [];
      }
    }
    const field = event.dataTransfer?.getData("text/plain");
    return field ? [field] : [];
  };
  const renderTree = () => {
    tree.replaceChildren();
    let visibleIndex = 0;
    const append = (nodes: TreeNode[], level = 1) => {
      for (const node of nodes) {
        const children = leaves(node).filter(matches);
        if (!children.length) continue;
        const group = !!node.children,
          open = !!ui.search || !ui.collapsed.has(node.path),
          row = document.createElement("div");
        row.className = `native-column-tree-row ${group ? "column-group" : ""}`;
        row.setAttribute("role", "treeitem");
        row.setAttribute("aria-level", String(level));
        row.setAttribute(
          "aria-label",
          `${node.label} ${group ? "Column Group" : "Column"}`,
        );
        row.tabIndex = visibleIndex++ === 0 ? 0 : -1;
        row.style.setProperty("--column-level", String(level - 1));
        row.draggable = true;
        if (node.column) row.dataset.columnField = node.column.field;
        else {
          row.dataset.groupPath = node.path;
          row.setAttribute("aria-expanded", String(open));
        }
        const allowed = children.filter(selectable),
          checked = allowed.length > 0 && allowed.every(isSelected),
          mixed = !checked && allowed.some(isSelected);
        if (!allowed.length) row.classList.add("column-readonly");
        row.innerHTML = `${group ? `<button type="button" class="native-node-expand" aria-label="${open ? "Collapse" : "Expand"} ${escape(node.label)}">${gridIcon(open ? "tree-open" : "tree-closed")}</button>` : ""}<input type="checkbox" aria-label="${escape(node.label)} ${state.pivotMode ? "selection" : "visibility"}" ${checked ? "checked" : ""} ${!allowed.length ? "disabled" : ""}><span class="native-column-grip" aria-hidden="true">${gridIcon("grip")}</span><span class="native-column-label">${escape(node.label)}</span>`;
        const checkbox = row.querySelector<HTMLInputElement>("input")!;
        checkbox.indeterminate = mixed;
        checkbox.tabIndex = -1;
        checkbox.onchange = () => {
          for (const column of children) select(column, checkbox.checked);
          updateAll();
          void apply(node.column?.field);
        };
        row
          .querySelector<HTMLButtonElement>(".native-node-expand")
          ?.addEventListener("click", () => {
            open ? ui.collapsed.add(node.path) : ui.collapsed.delete(node.path);
            renderTree();
          });
        row.ondragstart = (event) =>
          setDragData(
            event,
            children.map((c) => c.field),
          );
        bindDrag(
          row.querySelector<HTMLElement>(".native-column-grip")!,
          children.map((column) => column.field),
          node.label,
        );
        row.ondragover = (event) => {
          if (
            state.pivotMode ||
            event.dataTransfer?.getData("application/x-openbb-zone") ===
              "header"
          )
            return;
          event.preventDefault();
          row.classList.add("drop-target");
        };
        row.ondragleave = () => row.classList.remove("drop-target");
        row.ondrop = (event) => {
          if (
            state.pivotMode ||
            event.dataTransfer?.getData("application/x-openbb-zone") ===
              "header"
          )
            return;
          event.preventDefault();
          event.stopPropagation();
          const fields = dragFields(event),
            target = children[0].field;
          const order = [
            ...state.order,
            ...allColumns
              .map((c) => c.field)
              .filter((field) => !state.order.includes(field)),
          ].filter((field) => !fields.includes(field));
          const index = order.indexOf(target);
          order.splice(index < 0 ? order.length : index, 0, ...fields);
          state.order = order;
          void apply(fields[0]);
        };
        row.onkeydown = (event) => {
          if (event.key === " " && !checkbox.disabled) {
            event.preventDefault();
            checkbox.checked = !checkbox.checked;
            checkbox.dispatchEvent(new Event("change"));
          }
          if (event.key === "ArrowRight" && group && !open) {
            event.preventDefault();
            ui.collapsed.delete(node.path);
            renderTree();
          }
          if (event.key === "ArrowLeft" && group && open) {
            event.preventDefault();
            ui.collapsed.add(node.path);
            renderTree();
          }
          if (["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) {
            event.preventDefault();
            const rows = [
                ...tree.querySelectorAll<HTMLElement>('[role="treeitem"]'),
              ],
              index = rows.indexOf(row),
              next =
                event.key === "Home"
                  ? 0
                  : event.key === "End"
                    ? rows.length - 1
                    : Math.max(
                        0,
                        Math.min(
                          rows.length - 1,
                          index + (event.key === "ArrowDown" ? 1 : -1),
                        ),
                      );
            rows[next]?.focus();
          }
        };
        tree.append(row);
        if (group && open) append(node.children!, level + 1);
      }
    };
    append(treeNodes);
    expandAll.hidden = !treeNodes.some((node) => node.children);
    updateAll();
    tree.scrollTop = ui.scrollTop;
  };
  tree.onscroll = () => (ui.scrollTop = tree.scrollTop);
  root.querySelector<HTMLInputElement>("[data-column-search]")!.oninput = (
    event,
  ) => {
    ui.search = (event.target as HTMLInputElement).value;
    renderTree();
  };
  toggleAll.onchange = () => {
    for (const column of ordered.filter(matches))
      select(column, toggleAll.checked);
    void apply();
  };
  expandAll.onclick = () => {
    const groups: TreeNode[] = [];
    const visit = (nodes: TreeNode[]) => {
      for (const node of nodes)
        if (node.children) {
          groups.push(node);
          visit(node.children);
        }
    };
    visit(treeNodes);
    const collapse = groups.some((node) => !ui.collapsed.has(node.path));
    for (const node of groups)
      collapse ? ui.collapsed.add(node.path) : ui.collapsed.delete(node.path);
    expandAll.innerHTML = gridIcon(collapse ? "tree-closed" : "tree-open");
    renderTree();
  };
  renderTree();
  const remove = (field: string, kind: "group" | "value" | "pivot") => {
    if (kind === "group") {
      state.group = state.group.filter((value) => value !== field);
      hide(field, false);
    }
    if (kind === "value") delete state.aggregates[field];
    if (kind === "pivot")
      state.pivot = state.pivot.filter((value) => value !== field);
    void apply();
  };
  const aggregateMenu = (field: string, anchor: HTMLElement) => {
    const anchorWidth = anchor.clientWidth;
    ui.closeMenu?.();
    const controller = new AbortController(),
      menu = document.createElement("div");
    menu.className = "native-values-menu";
    menu.setAttribute("role", "listbox");
    menu.setAttribute("aria-label", "Aggregation function");
    let removeTheme = () => {};
    const close = () => {
      controller.abort();
      removeTheme();
      menu.remove();
    };
    ui.closeMenu = close;
    for (const value of allColumns.find((column) => column.field === field)
      ?.allowedAggFuncs ?? [
      "sum",
      "min",
      "max",
      "avg",
      "count",
      "first",
      "last",
    ]) {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = value;
      button.setAttribute("role", "option");
      button.setAttribute(
        "aria-selected",
        String(state.aggregates[field] === value),
      );
      button.onclick = () => {
        state.aggregates[field] = value;
        close();
        void apply();
      };
      menu.append(button);
    }
    document.body.append(menu);
    removeTheme = inheritTableTheme(menu, anchor);
    const rect = anchor.getBoundingClientRect(),
      bounds = (panel.closest(".grid-frame") ?? panel).getBoundingClientRect();
    menu.style.width = `${anchorWidth}px`;
    menu.style.left = `${Math.max(bounds.left, Math.min(rect.left, bounds.right - menu.offsetWidth))}px`;
    menu.style.top = `${rect.bottom + menu.offsetHeight <= bounds.bottom ? rect.bottom : Math.max(bounds.top, rect.top - menu.offsetHeight)}px`;
    menu.querySelector<HTMLElement>('[aria-selected="true"]')?.focus();
    document.addEventListener(
      "pointerdown",
      (event) => {
        if (!menu.contains(event.target as Node)) close();
      },
      { signal: controller.signal },
    );
    menu.addEventListener(
      "focusout",
      (event) => {
        if (!menu.contains(event.relatedTarget as Node)) close();
      },
      { signal: controller.signal },
    );
    menu.onkeydown = (event) => {
      const buttons = [...menu.querySelectorAll<HTMLButtonElement>("button")],
        index = buttons.indexOf(document.activeElement as HTMLButtonElement);
      if (event.key === "Escape") {
        event.preventDefault();
        close();
        anchor.focus();
      }
      if (["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) {
        event.preventDefault();
        const next =
          event.key === "Home"
            ? 0
            : event.key === "End"
              ? buttons.length - 1
              : Math.max(
                  0,
                  Math.min(
                    buttons.length - 1,
                    index + (event.key === "ArrowDown" ? 1 : -1),
                  ),
                );
        buttons[next]?.focus();
      }
      if (event.key === " ") {
        event.preventDefault();
        buttons[index]?.click();
      }
    };
  };
  for (const [kind, label, hint, symbol] of [
    ["group", "Row Groups", "Drag here to set row groups", "grouping"],
    ["value", "Values", "Drag here to aggregate", "sum"],
    ...(state.pivotMode
      ? [
          [
            "pivot",
            "Column Labels",
            "Drag here to set column labels",
            "humbleicons-columns-three-thirds",
          ],
        ]
      : []),
  ] as const) {
    const section = document.createElement("section");
    section.className = "native-column-drop-section";
    section.dataset.zone = kind;
    section.setAttribute("aria-label", label);
    const fields = (
      kind === "group"
        ? state.group
        : kind === "pivot"
          ? state.pivot
          : Object.keys(state.aggregates)
    ).filter((field) => allColumns.some((column) => column.field === field));
    section.innerHTML = `<header><span class="native-section-icon">${gridIcon(kind === "group" ? "group" : kind === "value" ? "aggregation" : "pivot") || icon(symbol)}</span><span>${label}</span></header><div class="native-drop-list" role="list" aria-label="${label}">${fields.length ? "" : `<div class="native-drop-empty">${hint}</div>`}</div>`;
    const list = section.querySelector<HTMLElement>(".native-drop-list")!,
      pendingVisibility = new Set<string>();
    for (const [fieldIndex, field] of fields.entries()) {
      const column = allColumns.find((c) => c.field === field);
      if (!column) continue;
      const pill = document.createElement("div");
      pill.className = "native-column-pill";
      pill.draggable = true;
      pill.dataset.field = field;
      pill.dataset.index = String(fieldIndex);
      pill.setAttribute("role", "listitem");
      const text =
        kind === "value"
          ? `${state.aggregates[field]}(${column.label})`
          : column.label;
      pill.innerHTML = `<span class="native-column-grip" aria-hidden="true">${gridIcon("grip")}</span><button type="button" class="native-pill-label" aria-label="${escape(kind === "value" ? `${column.label} aggregation` : column.label)}">${escape(text)}</button><button type="button" class="native-pill-remove" aria-label="Remove ${escape(column.label)} from ${label}">${gridIcon("cross")}</button>`;
      pill.ondragstart = (event) => setDragData(event, [field], kind);
      bindDrag(
        pill.querySelector<HTMLElement>(".native-column-grip")!,
        [field],
        text,
        kind,
      );
      pill.tabIndex = 0;
      for (const button of pill.querySelectorAll("button"))
        button.tabIndex = -1;
      const sort = async (multiple: boolean) => {
        const current = state.sort.find(([column]) => column === field)?.[1],
          direction =
            current === "asc" ? "desc" : current === "desc" ? undefined : "asc";
        state.sort = multiple
          ? state.sort.filter(([column]) => column !== field)
          : [];
        if (direction) state.sort.push([field, direction]);
        await apply();
      };
      pill.querySelector<HTMLButtonElement>(".native-pill-remove")!.onclick = (
        event,
      ) => {
        event.stopPropagation();
        remove(field, kind as "group" | "value" | "pivot");
      };
      pill.onclick = (event) => {
        if (kind === "value") aggregateMenu(field, pill);
        if (kind === "group") void sort(event.shiftKey);
      };
      pill.onkeydown = (event) => {
        if (event.key === "Delete") {
          event.preventDefault();
          remove(field, kind as "group" | "value" | "pivot");
        }
        if (event.key === "Enter") {
          event.preventDefault();
          if (kind === "value") aggregateMenu(field, pill);
          if (kind === "group") void sort(event.shiftKey);
        }
        if (["ArrowUp", "ArrowDown"].includes(event.key)) {
          event.preventDefault();
          const index = fields.indexOf(field),
            next = index + (event.key === "ArrowDown" ? 1 : -1);
          if (next < 0 || next >= fields.length) return;
          if (!event.shiftKey) {
            (list.children[next] as HTMLElement)?.focus();
            return;
          }
          const ordered = [...fields];
          ordered.splice(index, 1);
          ordered.splice(next, 0, field);
          if (kind === "group") state.group = ordered;
          else if (kind === "pivot") state.pivot = ordered;
          else
            state.aggregates = Object.fromEntries(
              ordered.map((field) => [field, state.aggregates[field]]),
            );
          void apply().then(() =>
            panel
              .querySelector<HTMLElement>(
                `.native-column-drop-section[data-zone="${kind}"] .native-column-pill[data-field="${CSS.escape(field)}"]`,
              )
              ?.focus(),
          );
        }
      };
      list.append(pill);
    }
    list.ondragover = (event) => {
      const incoming = dragFields(event).filter((field) => {
        const col = allColumns.find((c) => c.field === field);
        return (
          col &&
          (kind === "value"
            ? numeric(col)
            : kind === "group"
              ? grouped(col)
              : columnAllowsPivot(col))
        );
      });
      if (incoming.length || !dragFields(event).length) {
        event.preventDefault();
        if (kind === "group") {
          const newlyHidden = incoming.filter(
            (field) =>
              !state.group.includes(field) && !pendingVisibility.has(field),
          );
          if (newlyHidden.length) {
            for (const field of newlyHidden) pendingVisibility.add(field);
            dragColumnVisibility(state, newlyHidden, false, panel);
            updateAll();
          }
        }
        previewRoleDrop(list, event, incoming, (field) => {
          const column = allColumns.find((column) => column.field === field)!,
            pill = document.createElement("div");
          pill.className = "native-column-pill";
          pill.innerHTML = `<span class="native-column-grip">${gridIcon("grip")}</span><span class="native-pill-label">${escape(kind === "value" ? `${state.aggregates[field] ?? "sum"}(${column.label})` : column.label)}</span><span class="native-pill-remove">${gridIcon("cross")}</span>`;
          return pill;
        });
      }
    };
    list.ondragleave = (event) => {
      if (!list.contains(event.relatedTarget as Node)) {
        clearRoleDropPreview(list);
        if (pendingVisibility.size) {
          dragColumnVisibility(state, [...pendingVisibility], true, panel);
          pendingVisibility.clear();
          updateAll();
        }
      }
    };
    list.ondrop = (event) => {
      event.preventDefault();
      const incoming = dragFields(event).filter((field) => {
        const col = allColumns.find((c) => c.field === field);
        return (
          col &&
          (kind === "value"
            ? numeric(col)
            : kind === "group"
              ? grouped(col)
              : columnAllowsPivot(col))
        );
      });
      if (!incoming.length) return;
      const target = (event.target as Element).closest<HTMLElement>(
        ".native-column-pill",
      )?.dataset.field;
      const values =
          kind === "group"
            ? state.group
            : kind === "pivot"
              ? state.pivot
              : Object.keys(state.aggregates),
        next = values.filter((field) => !incoming.includes(field));
      pendingVisibility.clear();
      const index =
        list.dataset.dropIndex !== undefined
          ? Number(list.dataset.dropIndex)
          : target
            ? next.indexOf(target)
            : -1;
      clearRoleDropPreview(list);
      next.splice(index < 0 ? next.length : index, 0, ...incoming);
      if (kind === "group") {
        state.group = next;
        for (const field of incoming) hide(field, true);
      } else if (kind === "pivot") state.pivot = next;
      else
        state.aggregates = Object.fromEntries(
          next.map((field) => [field, state.aggregates[field] ?? "sum"]),
        );
      void apply();
    };
    root.querySelector(".native-column-sections")!.append(section);
  }
  const resize = root.querySelector<HTMLElement>(".native-panel-resize")!;
  resize.onpointerdown = (event) => {
    event.preventDefault();
    const start = event.clientX,
      width = panel.getBoundingClientRect().width;
    resize.setPointerCapture(event.pointerId);
    resize.onpointermove = (move) =>
      panel.style.setProperty(
        "--columns-panel-width",
        `${Math.max(200, Math.min(800, width + start - move.clientX))}px`,
      );
    resize.onpointerup = () => (resize.onpointermove = null);
  };
}
