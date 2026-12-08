import { mountColumnsPanel } from "./columns-panel";
import type { Condition, DataEngine, State } from "./engine";
import { columnChooser } from "./grid-column-chooser";
import { columnAllowsGroup, columnAllowsValue } from "./grid-columns";
import { gridIcon } from "./grid-icons";
import type { Column } from "./model";
import { inheritTableTheme } from "./theme";
import { closeMenu, escapeHtml, icon, option, toast } from "./ui";

type MenuColumn = Column & {
  key?: string;
  groupLevel?: number;
  filterType?: "text" | "number" | "date" | "set";
};
type MenuHost = {
  el: HTMLElement;
  engine: DataEngine;
  state: State;
  page: number;
  modernColumnMenu?: boolean;
  autosize: (field?: string) => void;
  resetColumns: (autosize?: boolean) => Promise<void>;
  actions: {
    change: () => Promise<void>;
    capabilities?: {
      suppressHeaderFilterButton?: boolean;
    };
  };
};
type Item =
  | {
      label: string;
      icon?: string;
      checked?: boolean;
      disabled?: boolean;
      action?: () => unknown;
      children?: Item[];
    }
  | "separator";
export type ColumnPopup = { el: HTMLElement; close: () => void };

export function columnFilterKind(
  column: Column,
): "text" | "number" | "date" | "set" | "boolean" {
  if (column.filterType) return column.filterType;
  if (column.cellDataType === "boolean" || column.type === "boolean") return "boolean";
  const dataType =
    column.cellDataType ??
    (column.chartDataType === "category"
      ? "text"
      : /float|integer/.test(column.type)
        ? "number"
        : column.type === "date" || column.type === "datetime"
          ? "date"
          : undefined);
  if (dataType === "number") return "number";
  if (dataType === "date" || column.label.toLocaleLowerCase().includes("date"))
    return "date";
  if (dataType) return "text";
  return /float|integer/.test(column.type)
    ? "number"
    : column.type === "date" || column.type === "datetime"
      ? "date"
      : "text";
}

export function columnPopup(
  host: MenuHost,
  column: MenuColumn,
  x: number,
  y: number,
  initial: "general" | "filter" | "columns" = "general",
  filterOnly = false,
): ColumnPopup {
  closeMenu();
  document
    .querySelectorAll<HTMLElement>(".grid-column-popup")
    .forEach((el) => el.dispatchEvent(new Event("grid-popup-close")));
  const controller = new AbortController();
  const previous = document.activeElement as HTMLElement | null;
  const el = document.createElement("div");
  el.className = "grid-column-popup openbb-context-menu obb-dropdown-container";
  el.setAttribute("role", "dialog");
  el.setAttribute("aria-label", "Column Menu");
  const tabs = document.createElement("div");
  tabs.className = "grid-popup-tabs";
  tabs.setAttribute("role", "tablist");
  const body = document.createElement("div");
  body.className = "grid-popup-body";
  let removeTheme = () => {};
  const close = () => {
    removeTheme();
    controller.abort();
    el.remove();
    previous?.focus({ preventScroll: true });
  };
  el.addEventListener("grid-popup-close", close, { signal: controller.signal });
  const position = () => {
    el.style.left = `${Math.max(4, Math.min(x, innerWidth - el.offsetWidth - 4))}px`;
    el.style.top = `${Math.max(4, Math.min(y, innerHeight - el.offsetHeight - 4))}px`;
  };
  const act = async (action?: () => unknown) => {
    try {
      await action?.();
    } catch (error) {
      toast(error instanceof Error ? error.message : String(error), true);
    }
  };
  const change = () => host.actions.change();
  function populateMenu(container: HTMLElement, items: Item[]) {
    container.setAttribute("role", "menu");
    container.classList.add("grid-native-menu");
    for (const item of items) {
      if (item === "separator") {
        const line = document.createElement("hr");
        line.className = "obb-divider border-0";
        line.setAttribute("role", "separator");
        container.append(line);
        continue;
      }
      const wrapper = document.createElement("div");
      wrapper.className = "grid-native-item menu-item-wrap";
      const button = document.createElement("button");
      button.type = "button";
      button.className = "obb-dropdown-item";
      button.setAttribute(
        "role",
        item.checked !== undefined ? "menuitemcheckbox" : "menuitem",
      );
      if (item.checked) button.setAttribute("aria-checked", "true");
      button.setAttribute("aria-label", item.label);
      button.disabled = !!item.disabled;
      button.innerHTML = `<span class="check">${item.checked ? icon("check") : item.icon ? gridIcon(item.icon) || icon(item.icon) : ""}</span><span class="menu-label">${escapeHtml(item.label)}</span><span class="submenu-arrow">${item.children ? icon("chevron-right") : ""}</span>`;
      wrapper.append(button);
      if (item.children) {
        button.setAttribute("aria-haspopup", "menu");
        button.setAttribute("aria-expanded", "false");
        const sub = document.createElement("div");
        sub.className =
          "grid-native-submenu submenu openbb-context-submenu obb-dropdown-container";
        sub.setAttribute("aria-label", item.label);
        populateMenu(sub, item.children);
        wrapper.append(sub);
        const reveal = () => {
          wrapper.classList.add("submenu-open");
          button.setAttribute("aria-expanded", "true");
          sub.style.left = "";
          if (sub.getBoundingClientRect().right > innerWidth - 4)
            sub.style.left = `${2 - sub.offsetWidth}px`;
        };
        let openTimer: ReturnType<typeof setTimeout>;
        let closeTimer: ReturnType<typeof setTimeout>;
        button.addEventListener("pointerenter", () => {
          clearTimeout(closeTimer);
          openTimer = setTimeout(reveal, 300);
        });
        wrapper.addEventListener("pointerleave", () => {
          clearTimeout(openTimer);
          closeTimer = setTimeout(() => {
            wrapper.classList.remove("submenu-open");
            button.setAttribute("aria-expanded", "false");
          }, 80);
        });
        wrapper.addEventListener("pointerenter", () => clearTimeout(closeTimer));
        button.onclick = reveal;
        button.onkeydown = (event) => {
          if (
            event.key === "ArrowRight" ||
            event.key === "Enter" ||
            event.key === " "
          ) {
            event.preventDefault();
            reveal();
            sub.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus();
          }
        };
      } else
        button.onclick = () => {
          close();
          void act(item.action);
        };
      container.append(wrapper);
    }
    container.onkeydown = (event) => {
      if (!["ArrowDown", "ArrowUp", "ArrowLeft", "Home", "End"].includes(event.key))
        return;
      event.preventDefault();
      event.stopPropagation();
      if (
        event.key === "ArrowLeft" &&
        container.classList.contains("grid-native-submenu")
      ) {
        const wrapper = container.parentElement!;
        wrapper.classList.remove("submenu-open");
        wrapper.querySelector<HTMLButtonElement>(":scope > button")?.focus();
        return;
      }
      const buttons = [
        ...container.querySelectorAll<HTMLButtonElement>(
          ":scope > .grid-native-item > button:not(:disabled)",
        ),
      ];
      const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
      const next =
        event.key === "Home"
          ? 0
          : event.key === "End"
            ? buttons.length - 1
            : (index + (event.key === "ArrowUp" ? buttons.length - 1 : 1)) %
              buttons.length;
      buttons[next]?.focus();
    };
  }
  function general() {
    const state = host.state;
    const field = column.field;
    const pinKey = column.key ?? field;
    const hideKey = state.pivotMode ? `__pivot_hidden__:${column.key ?? field}` : field;
    const modern = !!host.modernColumnMenu;
    const items: Item[] = modern
      ? [
          ...(state.sort.find((sort) => sort[0] === field)?.[1] !== "asc"
            ? [
                {
                  label: "Sort Ascending",
                  icon: "asc",
                  action: () => {
                    state.sort = [[field, "asc"]];
                    return change();
                  },
                },
              ]
            : []),
          ...(state.sort.find((sort) => sort[0] === field)?.[1] !== "desc"
            ? [
                {
                  label: "Sort Descending",
                  icon: "desc",
                  action: () => {
                    state.sort = [[field, "desc"]];
                    return change();
                  },
                },
              ]
            : []),
          ...(state.sort.some((sort) => sort[0] === field)
            ? [
                {
                  label: "Clear Sort",
                  icon: "none",
                  action: () => {
                    state.sort = state.sort.filter((sort) => sort[0] !== field);
                    return change();
                  },
                },
              ]
            : []),
          "separator",
          ...(host.actions.capabilities?.suppressHeaderFilterButton
            ? ([
                {
                  label: "Column Filter",
                  icon: "filter",
                  action: () => columnPopup(host, column, x, y, "filter", true),
                },
                "separator",
              ] as Item[])
            : []),
        ]
      : [];
    items.push({
      label: "Pin Column",
      icon: "pin",
      children: [
        {
          label: "No Pin",
          checked: !state.pinned[pinKey],
          action: () => {
            delete state.pinned[pinKey];
            return change();
          },
        },
        {
          label: "Pin Left",
          checked: state.pinned[pinKey] === "left",
          action: () => {
            state.pinned[pinKey] = "left";
            return change();
          },
        },
        {
          label: "Pin Right",
          checked: state.pinned[pinKey] === "right",
          action: () => {
            state.pinned[pinKey] = "right";
            return change();
          },
        },
      ],
    });
    const secondary =
      state.pivotMode &&
      !!column.key?.includes("|") &&
      !column.key.startsWith("__ROW_PATH__");
    if (
      secondary ||
      ((state.advanced || column.enableValue === true) &&
        state.group.length &&
        columnAllowsValue(column))
    ) {
      const labels: Record<string, string> = {
        sum: "Sum",
        min: "Min",
        max: "Max",
        avg: "Average",
        count: "Count",
        first: "First",
        last: "Last",
      };
      items.push({
        label: "Value Aggregation",
        icon: "aggregation",
        children: [
          {
            label: "None",
            checked: !state.aggregates[field],
            action: () => {
              delete state.aggregates[field];
              return change();
            },
          },
          ...(
            column.allowedAggFuncs ?? [
              "sum",
              "min",
              "max",
              "avg",
              "count",
              "first",
              "last",
            ]
          ).map((agg) => ({
            label: labels[agg],
            checked: state.aggregates[field] === agg,
            action: () => {
              state.aggregates[field] = agg;
              return change();
            },
          })),
        ],
      });
    }
    items.push(
      "separator",
      {
        label: "Autosize This Column",
        action: () => {
          host.autosize(column.key);
          return change();
        },
      },
      {
        label: "Autosize All Columns",
        action: () => {
          host.autosize();
          return change();
        },
      },
      "separator",
    );
    const auto = !!column.key?.startsWith("__ROW_PATH__");
    if (
      auto ||
      ((state.advanced || column.enableRowGroup === true) && columnAllowsGroup(column))
    ) {
      const level = column.groupLevel;
      const all = auto && level === undefined;
      const groupField = auto ? state.group[level ?? 0] : field;
      const groupLabel = auto
        ? (host.engine.columns.find((column) => column.field === groupField)?.label ??
          groupField)
        : column.label;
      const grouped = all || state.group.includes(groupField);
      items.push(
        {
          label: all
            ? "Un-Group All"
            : `${grouped ? "Un-Group by" : "Group by"} ${groupLabel}`,
          icon: "group",
          action: () => {
            const fields = all ? [...state.group] : [groupField];
            if (grouped) {
              state.group = state.group.filter((field) => !fields.includes(field));
              state.hidden = state.hidden.filter((field) => !fields.includes(field));
            } else {
              state.group.push(groupField);
              if (!state.hidden.includes(groupField)) state.hidden.push(groupField);
            }
            return change();
          },
        },
        "separator",
      );
    }
    if (modern)
      items.push({
        label: "Choose Columns",
        icon: "columns",
        action: () => columnChooser(host),
      });
    const sourceCustom = !modern;
    items.push({
      label: "Reset Columns",
      action: () => host.resetColumns(sourceCustom),
    });
    if (state.group.length > (state.pivotMode ? 1 : 0))
      items.push(
        {
          label: "Expand All Row Groups",
          action: async () => {
            await host.engine.setDepth(state, state.group.length + 1);
            await change();
          },
        },
        {
          label: "Collapse All Row Groups",
          action: async () => {
            await host.engine.setDepth(state, 0);
            await change();
          },
        },
      );
    if (sourceCustom) {
      items.splice(4, 0, {
        label: "Hide Column",
        action: () => {
          if (!state.hidden.includes(hideKey)) state.hidden.push(hideKey);
          return change();
        },
      });
      if (
        (state.widths[column.key ?? field] ?? state.widths[field] ?? column.width) > 200
      )
        items.splice(4, 0, {
          label: "Minimize Column",
          action: () => {
            state.widths[column.key ?? field] = 150;
            return change();
          },
        });
    }
    populateMenu(body, items);
    body.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus();
  }
  function filter() {
    el.classList.add("grid-popup-filter");
    const type = columnFilterKind(column);
    const current = host.state.filters.filter((f) => f.column === column.field);
    const form = document.createElement("form");
    form.className = "grid-native-filter";
    const content = document.createElement("div");
    content.className = "grid-filter-content";
    const footer = document.createElement("div");
    footer.className = "grid-filter-buttons";
    const errors = document.createElement("div");
    errors.className = "grid-filter-error";
    errors.setAttribute("role", "alert");
    const date = type === "date";
    const numeric = type === "number";
    const boolean = type === "boolean";
    let join: "and" | "or" = current[0]?.join ?? "and";
    const operatorOptions = boolean
      ? [
          ["empty", "Choose one"],
          ["true", "True"],
          ["false", "False"],
        ]
      : type === "text"
        ? [
            ["contains", "Contains"],
            ["not contains", "Not contains"],
            ["==", "Equals"],
            ["!=", "Not equal"],
            ["begins with", "Begins with"],
            ["ends with", "Ends with"],
            ["is null", "Blank"],
            ["is not null", "Not blank"],
          ]
        : date
          ? [
              ["==", "Equals"],
              ["!=", "Not equal"],
              ["<", "Before"],
              [">", "After"],
              ["between", "In range"],
              ["is null", "Blank"],
              ["is not null", "Not blank"],
            ]
          : [
              ["==", "Equals"],
              ["!=", "Not equal"],
              [">", "Greater than"],
              [">=", "Greater than or equal to"],
              ["<", "Less than"],
              ["<=", "Less than or equal to"],
              ["between", "In range"],
              ["is null", "Blank"],
              ["is not null", "Not blank"],
            ];
    const defaultOperator = date ? "between" : operatorOptions[0][0];
    const getConditions = (): Condition[] =>
      [...content.querySelectorAll<HTMLElement>(".grid-filter-condition")].flatMap(
        (row) => {
          const select = row.querySelector<HTMLSelectElement>("select")!;
          const inputs = row.querySelectorAll<HTMLInputElement>("input");
          if (boolean)
            return select.value === "true" || select.value === "false"
              ? [
                  {
                    column: column.field,
                    operator: "==",
                    value: select.value,
                    join,
                  },
                ]
              : [];
          const value = inputs[0].value;
          const value2 = inputs[1].value;
          return /null/.test(select.value) ||
            (value !== "" && (select.value !== "between" || value2 !== ""))
            ? [
                {
                  column: column.field,
                  operator: select.value,
                  value,
                  value2,
                  join,
                },
              ]
            : [];
        },
      );
    const joinControls = () => {
      for (const radio of content.querySelectorAll<HTMLInputElement>(
        ".grid-filter-join input",
      ))
        radio.checked = radio.value === join;
    };
    function appendCondition(condition?: Condition) {
      const index = content.querySelectorAll(".grid-filter-condition").length;
      if (index >= (boolean ? 1 : 5)) return;
      if (index) {
        const connector = document.createElement("div");
        connector.className = "grid-filter-join";
        connector.innerHTML = `<label><input type="radio" name="join-${index}" value="and" ${join === "and" ? "checked" : ""}>AND</label><label><input type="radio" name="join-${index}" value="or" ${join === "or" ? "checked" : ""}>OR</label>`;
        connector.querySelectorAll<HTMLInputElement>("input").forEach(
          (input) =>
            (input.onchange = () => {
              join = input.value as "and" | "or";
              joinControls();
            }),
        );
        content.append(connector);
      }
      const row = document.createElement("div");
      row.className = "grid-filter-condition";
      const operation = boolean
        ? (condition?.value ?? "empty")
        : condition?.operator === "not contain"
          ? "not contains"
          : (condition?.operator ?? defaultOperator);
      row.innerHTML = `<select aria-label="Filtering operator">${operatorOptions.map(([value, label]) => option(value, label, value === operation)).join("")}</select><div class="grid-filter-values"><div class="grid-filter-input">${!date ? icon("search") : ""}<input aria-label="Filter Value" type="${date ? "date" : numeric ? "number" : "text"}" ${numeric ? 'step="any"' : ""} placeholder="${date ? "yyyy-mm-dd" : "Filter..."}" value="${escapeHtml(condition?.value ?? "")}"></div><div class="grid-filter-input"><input aria-label="Filter to Value" type="${date ? "date" : numeric ? "number" : "text"}" ${numeric ? 'step="any"' : ""} placeholder="To" value="${escapeHtml(condition?.value2 ?? "")}"></div></div>`;
      const select = row.querySelector("select")!;
      const inputs = row.querySelectorAll<HTMLInputElement>("input");
      const update = () => {
        row.querySelector<HTMLElement>(".grid-filter-values")!.hidden =
          boolean || /null/.test(select.value);
        inputs[1].parentElement!.hidden = select.value !== "between";
        const complete =
          /null/.test(select.value) ||
          (inputs[0].value !== "" &&
            (select.value !== "between" || inputs[1].value !== ""));
        if (
          !boolean &&
          complete &&
          row === content.querySelector(".grid-filter-condition:last-child") &&
          content.querySelectorAll(".grid-filter-condition").length < 5
        )
          appendCondition();
        errors.textContent = "";
        position();
      };
      const dropdown = () => {
        el.querySelector(".grid-filter-options")?.remove();
        const list = document.createElement("div");
        list.className = "grid-filter-options";
        list.setAttribute("role", "listbox");
        list.setAttribute("aria-label", "Filtering operator options");
        const selected = select.value;
        for (const [value, label] of operatorOptions) {
          const item = document.createElement("button");
          item.type = "button";
          item.textContent = label;
          item.setAttribute("role", "option");
          item.setAttribute("aria-selected", String(value === selected));
          item.onclick = () => {
            select.value = value;
            list.remove();
            select.focus();
            update();
          };
          list.append(item);
        }
        const rect = select.getBoundingClientRect();
        const parent = el.getBoundingClientRect();
        list.style.left = `${rect.left - parent.left}px`;
        list.style.top = `${rect.top - parent.top}px`;
        list.style.width = `${rect.width}px`;
        el.append(list);
        list.querySelector<HTMLButtonElement>('[aria-selected="true"]')?.focus();
        list.onkeydown = (event) => {
          const buttons = [...list.querySelectorAll<HTMLButtonElement>("button")];
          const current = buttons.indexOf(document.activeElement as HTMLButtonElement);
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            buttons[
              (current + (event.key === "ArrowDown" ? 1 : buttons.length - 1)) %
                buttons.length
            ]?.focus();
          }
          if (event.key === "Escape") {
            event.preventDefault();
            event.stopPropagation();
            list.remove();
            select.focus();
          }
        };
      };
      select.onpointerdown = (event) => {
        event.preventDefault();
        dropdown();
      };
      select.onkeydown = (event) => {
        if ([" ", "Enter", "ArrowDown", "ArrowUp"].includes(event.key)) {
          event.preventDefault();
          dropdown();
        }
      };
      select.onchange = update;
      inputs.forEach((input) => (input.oninput = update));
      content.append(row);
      row.querySelector<HTMLElement>(".grid-filter-values")!.hidden =
        boolean || /null/.test(select.value);
      inputs[1].parentElement!.hidden = select.value !== "between";
    }
    let setValues: (string | number | boolean | null)[] = [];
    if (type === "set") {
      content.classList.add("grid-set-filter");
      const active = current.find((condition) => condition.operator === "in");
      const selected = active?.values ?? active?.value.split("\n");
      const normalized = host.engine.rows.flatMap((row) => {
        const raw = row[column.field];
        const value =
          raw instanceof Date
            ? raw.getTime()
            : raw !== null && typeof raw === "object"
              ? (raw as Record<string, unknown>)[
                  column.renderFnParams?.hoverCard?.cellField ?? "value"
                ]
              : raw;
        return (Array.isArray(value) ? value : [value]).map((item) =>
          item == null || item === ""
            ? null
            : typeof item === "number" || typeof item === "boolean"
              ? item
              : String(item),
        );
      });
      setValues = [...new Set(normalized)].sort((a, b) =>
        a == null
          ? 1
          : b == null
            ? -1
            : typeof a === "number" && typeof b === "number"
              ? a - b
              : String(a).toLowerCase().localeCompare(String(b).toLowerCase()),
      );
      const selectedKey = (value: unknown) =>
        value === null ? "null" : String(value).toLowerCase();
      content.innerHTML = `<div class="grid-set-mini">${gridIcon("search")}<input type="search" aria-label="Search filter values" placeholder="Search..."></div><div class="grid-set-list" role="listbox" aria-label="Filter values"><label class="grid-set-all"><input type="checkbox">(Select All)</label><div class="grid-set-values">${setValues.map((value, index) => `<label role="option"><input type="checkbox" value="${index}" ${!selected || selected.some((item) => selectedKey(item) === selectedKey(value)) ? "checked" : ""}>${value == null ? "(Blanks)" : escapeHtml(value)}</label>`).join("")}</div><div class="grid-set-no-matches" hidden>No matches.</div>`;
      const all = content.querySelector<HTMLInputElement>(".grid-set-all input")!;
      const checkboxes = [
        ...content.querySelectorAll<HTMLInputElement>(".grid-set-values input"),
      ];
      const searchInput = content.querySelector<HTMLInputElement>('[type="search"]')!;
      const visible = () => checkboxes.filter((input) => !input.parentElement!.hidden);
      const updateAll = () => {
        const inputs = visible();
        all.checked = !!inputs.length && inputs.every((input) => input.checked);
        all.indeterminate = !all.checked && inputs.some((input) => input.checked);
      };
      updateAll();
      checkboxes.forEach((input) => (input.onchange = updateAll));
      all.onchange = () => {
        visible().forEach((input) => (input.checked = all.checked));
        updateAll();
      };
      searchInput.oninput = () => {
        const search = searchInput.value.toLowerCase();
        checkboxes.forEach(
          (input) =>
            (input.parentElement!.hidden = !input
              .parentElement!.textContent!.toLowerCase()
              .includes(search)),
        );
        const matches = visible().length;
        content.querySelector<HTMLElement>(".grid-set-list")!.hidden = !matches;
        content.querySelector<HTMLElement>(".grid-set-no-matches")!.hidden = !!matches;
        all.parentElement!.lastChild!.textContent = search
          ? "(Select All Search Results)"
          : "(Select All)";
        updateAll();
      };
      searchInput.onkeydown = (event) => {
        if (event.key !== "Enter") return;
        event.preventDefault();
        checkboxes.forEach((input) => (input.checked = !input.parentElement!.hidden));
        updateAll();
        void act(() => apply());
      };
    } else {
      for (const condition of current.filter(
        (c) => c.operator !== "in" && c.operator !== "not in",
      ))
        appendCondition(condition);
      if (
        !content.children.length ||
        (current.length < 5 &&
          getConditions().length === current.length &&
          current.length > 0)
      )
        appendCondition();
    }
    const apply = async (clear = false) => {
      const selected = [
        ...content.querySelectorAll<HTMLInputElement>(".grid-set-values input:checked"),
      ].map((input) => setValues[Number(input.value)]);
      const conditions: Condition[] = clear
        ? []
        : type === "set"
          ? selected.length === setValues.length
            ? []
            : [
                {
                  column: column.field,
                  operator: "in",
                  value: "",
                  values: selected,
                  join,
                },
              ]
          : getConditions();
      if (!clear && type !== "set") {
        const invalid = [...content.querySelectorAll<HTMLInputElement>("input")].find(
          (input) => !input.validity.valid,
        );
        if (invalid) {
          errors.textContent = "Enter a valid filter value.";
          invalid.focus();
          return;
        }
        const range = conditions.find(
          (condition) =>
            condition.operator === "between" &&
            (date
              ? condition.value > (condition.value2 ?? "")
              : Number(condition.value) > Number(condition.value2)),
        );
        if (range) {
          errors.textContent = "The lower bound must not exceed the upper bound.";
          return;
        }
      }
      host.state.filters = [
        ...host.state.filters.filter((f) => f.column !== column.field),
        ...conditions,
      ];
      host.state.filterOp = "and";
      host.page = 0;
      await change();
      close();
    };
    for (const label of date
      ? ["Apply", "Clear"]
      : ["Apply", "Clear", "Reset", "Cancel"]) {
      const button = document.createElement("button");
      button.type = label === "Apply" ? "submit" : "button";
      button.textContent = label;
      if (label === "Clear")
        button.onclick = () => {
          if (type === "set") {
            content
              .querySelectorAll<HTMLInputElement>('input[type="checkbox"]')
              .forEach((input) => (input.checked = true));
            return;
          }
          content.replaceChildren();
          appendCondition();
          errors.textContent = "";
          position();
        };
      if (label === "Reset") button.onclick = () => void act(() => apply(true));
      if (label === "Cancel") button.onclick = close;
      footer.append(button);
    }
    form.onsubmit = (event) => {
      event.preventDefault();
      void act(() => apply());
    };
    form.append(content, errors);
    form.append(footer);
    body.append(form);
    content
      .querySelector<HTMLInputElement>(
        'input:not([type="radio"]):not([type="checkbox"])',
      )
      ?.focus();
  }
  function columns() {
    const content = document.createElement("div");
    content.className = "grid-popup-columns";
    body.append(content);
    mountColumnsPanel(content, host.engine, host.state, {
      changed: async () => {
        await change();
      },
      popup: true,
    });
  }

  const render = (tab: "general" | "filter" | "columns") => {
    removeTheme();
    body.onkeydown = null;
    el.classList.toggle("grid-popup-filter", tab === "filter");
    for (const button of tabs.querySelectorAll<HTMLButtonElement>("button")) {
      const active = button.dataset.tab === tab;
      button.setAttribute("aria-selected", String(active));
      button.tabIndex = active ? 0 : -1;
    }
    body.replaceChildren();
    body.className = "grid-popup-body";
    body.removeAttribute("role");
    removeTheme = tab === "general" ? () => {} : inheritTableTheme(body, host.el);
    if (tab === "general") general();
    else if (tab === "filter") filter();
    else columns();
    position();
  };
  for (const [tab, glyph, label] of [
    ["general", "hamburger-icon", "General"],
    ["filter", "filter", "Filter"],
    ["columns", "humbleicons-columns-three-thirds", "Columns"],
  ] as const) {
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.tab = tab;
    button.setAttribute("role", "tab");
    button.setAttribute("aria-label", tab);
    button.innerHTML = gridIcon(
      tab === "general" ? "menu" : tab === "filter" ? "filter" : "columns",
    );
    button.onclick = () => render(tab);
    tabs.append(button);
  }
  tabs.onkeydown = (event) => {
    if (!["ArrowLeft", "ArrowRight"].includes(event.key)) return;
    event.preventDefault();
    const buttons = [...tabs.querySelectorAll<HTMLButtonElement>("button")];
    const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
    const next = buttons[(index + (event.key === "ArrowRight" ? 1 : 2)) % 3];
    next.click();
    next.focus();
  };
  if (!host.modernColumnMenu && !filterOnly) el.append(tabs);
  else el.classList.add("grid-popup-modern");
  el.append(body);
  document.body.append(el);
  render(initial);
  document.addEventListener(
    "pointerdown",
    (event) => {
      if (!el.contains(event.target as Node)) close();
    },
    { signal: controller.signal },
  );
  document.addEventListener(
    "keydown",
    (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        close();
      }
    },
    { signal: controller.signal },
  );
  window.addEventListener("resize", position, { signal: controller.signal });
  return { el, close };
}
