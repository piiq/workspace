import type { Condition, State } from "./engine";
import "./filter-banner.css";
import type { Column } from "./model";
import { escape, icon, toast } from "./ui";

const labels: Record<string, string> = {
  "==": "=",
  "!=": "≠",
  ">": ">",
  ">=": "≥",
  "<": "<",
  "<=": "≤",
  contains: "contains",
  "not contain": "does not contain",
  "not contains": "does not contain",
  "begins with": "starts with",
  "ends with": "ends with",
  "is null": "is blank",
  "is not null": "is not blank",
  empty: "is empty",
  between: "in range",
};

function conditionLabel(condition: Condition, column?: Column) {
  if (column?.type === "boolean" && condition.operator === "==")
    return `${condition.value} \"\"`;
  const operator = labels[condition.operator] ?? condition.operator;
  if (["is null", "is not null", "empty"].includes(condition.operator))
    return operator;
  const date = column?.type === "date" || column?.type === "datetime",
    number = /float|integer/.test(column?.type ?? "");
  const format = (value: string | undefined) =>
    date
      ? String(value ?? "").split(" ")[0]
      : number &&
          value !== "" &&
          value !== undefined &&
          Number.isFinite(Number(value))
        ? Number(value).toLocaleString()
        : String(value ?? "");
  if (condition.operator === "between")
    return `${format(condition.value)} – ${format(condition.value2)}`;
  return `${operator} ${!date && !number ? `"${format(condition.value)}"` : format(condition.value)}`.trim();
}

export function filterLabel(conditions: Condition[], column?: Column) {
  const set = conditions.find(
    (condition) =>
      condition.operator === "in" || condition.operator === "not in",
  );
  if (set) {
    const values = (
        set.values ??
        set.value
          .split("\n")
          .map((value) =>
            value === "null" || value === "(Blanks)" ? null : value,
          )
      ).map((value) =>
        value == null || value === "" ? "(blank)" : String(value),
      ),
      full = values.join(", ");
    return {
      display: !values.length
        ? "(blank)"
        : values.length > 2
          ? `${values.slice(0, 2).join(", ")} +${values.length - 2} more`
          : full,
      full: values.length ? full : "(blank)",
    };
  }
  const joined = conditions
    .map((condition) => conditionLabel(condition, column))
    .join(` ${(conditions[0]?.join ?? "and").toUpperCase()} `);
  return { display: joined, full: joined };
}

const mounted = new WeakMap<HTMLElement, () => void>();

export function mountFilterBanner(
  host: HTMLElement,
  columns: Column[],
  state: State,
  { changed }: { changed: () => Promise<void> },
) {
  mounted.get(host)?.();
  const cleanup: (() => void)[] = [];
  mounted.set(host, () => cleanup.forEach((close) => close()));
  const grouped = new Map<string, Condition[]>();
  for (const condition of state.filters)
    if (columns.some((column) => column.field === condition.column))
      grouped.set(condition.column, [
        ...(grouped.get(condition.column) ?? []),
        condition,
      ]);
  host.hidden = !grouped.size;
  host.classList.add("native-filter-banner");
  host.dataset.testid = "_active-filters-banner";
  if (!grouped.size) {
    host.replaceChildren();
    return;
  }
  const change = async () => {
    try {
      await changed();
    } catch (error) {
      toast(error instanceof Error ? error.message : String(error), true);
    }
  };
  host.innerHTML = `<span class="native-filters-icon" title="Active filters">${icon("filter")}</span><div class="native-filter-chips"></div><button type="button" class="native-filter-clear-all" aria-label="Clear all filters" title="Clear all filters" data-testid="_active-filters-clear-all">${icon("x-close")}</button>`;
  for (const [field, conditions] of grouped) {
    const column = columns.find((column) => column.field === field)!,
      label = filterLabel(conditions, column),
      chip = document.createElement("span");
    chip.className = "native-filter-chip BB-Tag";
    chip.innerHTML = `<span class="native-filter-text"><span class="native-filter-name">${escape(column.label)}:</span> ${escape(label.display)}</span><button type="button" aria-label="Clear ${escape(column.label)} filter" data-testid="_active-filter-clear-${escape(field)}">${icon("x-close")}</button>`;
    chip.querySelector("button")!.onclick = () => {
      state.filters = state.filters.filter(
        (condition) => condition.column !== field,
      );
      void change();
    };
    if (label.display !== label.full) {
      let timer: ReturnType<typeof setTimeout>,
        tooltip: HTMLElement | undefined;
      const close = () => {
        clearTimeout(timer);
        tooltip?.remove();
      };
      const show = () => {
        clearTimeout(timer);
        timer = setTimeout(() => {
          tooltip?.remove();
          tooltip = document.createElement("div");
          tooltip.className = "native-filter-tooltip";
          tooltip.setAttribute("role", "tooltip");
          tooltip.textContent = `${column.label}: ${label.full}`;
          document.body.append(tooltip);
          const rect = chip.getBoundingClientRect();
          tooltip.style.left = `${Math.max(4, Math.min(rect.left + (rect.width - tooltip.offsetWidth) / 2, innerWidth - tooltip.offsetWidth - 4))}px`;
          tooltip.style.top = `${Math.min(rect.bottom + 5, innerHeight - tooltip.offsetHeight - 4)}px`;
        }, 700);
      };
      chip.onpointerenter = show;
      chip.onpointerleave = close;
      chip.addEventListener("focusin", show);
      chip.addEventListener("focusout", close);
      cleanup.push(close);
    }
    host.querySelector(".native-filter-chips")!.append(chip);
  }
  host.querySelector<HTMLButtonElement>(".native-filter-clear-all")!.onclick =
    () => {
      state.filters = [];
      void change();
    };
}
