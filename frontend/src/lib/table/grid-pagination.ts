import "./grid-pagination.css";
import { inheritTableTheme } from "./theme";
import { escape } from "./ui";

type Pagination = {
  page: number;
  total: number;
  pageSize: number;
  options: number[];
};
const mounts = new WeakMap<HTMLElement, () => void>();
let sequence = 0;
const icon = (name: string) =>
  `<span class="table-pagination-icon table-pagination-icon-${name}" aria-hidden="true"></span>`;
export function mountPagination(
  host: HTMLElement,
  state: Pagination,
  actions: { page: (page: number) => void; pageSize: (size: number) => void },
) {
  const restoreFocus = host.contains(document.activeElement);
  mounts.get(host)?.();
  const pages = Math.max(0, Math.ceil(state.total / state.pageSize)),
    page = Math.max(0, Math.min(state.page, pages - 1)),
    numeric = (value: number) =>
      `<span class="table-page-number">${value.toLocaleString("en-US")}</span>`,
    listId = `table-page-size-${++sequence}`;
  const nav = (action: string, label: string, disabled: boolean) =>
    `<button type="button" data-page="${action}" aria-label="${label}" aria-disabled="${disabled}">${icon(action)}</button>`;
  host.classList.add("table-pagination");
  host.innerHTML = `<span class="table-page-size"><span aria-hidden="true">Page Size:</span><div class="table-page-picker" tabindex="0" role="combobox" aria-label="Page Size" aria-expanded="false" aria-controls="${listId}"><span class="table-page-display">${state.options.includes(state.pageSize) ? escape(state.pageSize) : ""}</span>${icon("small-down")}</div></span><span class="table-page-summary">${numeric(state.total ? page * state.pageSize + 1 : 0)} to ${numeric(Math.min(state.total, (page + 1) * state.pageSize))} of ${numeric(state.total)}</span><span class="table-page-navigation">${nav("first", "First Page", page === 0)}${nav("previous", "Previous Page", page === 0)}<span class="table-page-description">Page ${numeric(pages ? page + 1 : 0)} of ${numeric(pages)}</span>${nav("next", "Next Page", !pages || page === pages - 1)}${nav("last", "Last Page", !pages || page === pages - 1)}</span>`;
  const picker = host.querySelector<HTMLElement>(".table-page-picker")!;
  let list: HTMLDivElement | undefined,
    uninherit: (() => void) | undefined,
    active = Math.max(0, state.options.indexOf(state.pageSize));
  const close = (focus = false) => {
    list?.remove();
    list = undefined;
    uninherit?.();
    uninherit = undefined;
    picker.setAttribute("aria-expanded", "false");
    picker.removeAttribute("aria-activedescendant");
    if (focus) picker.focus({ preventScroll: true });
  };
  const select = (index: number) => {
    const size = state.options[index];
    close(true);
    if (size > 0 && size !== state.pageSize) actions.pageSize(size);
  };
  const markActive = (index: number) => {
    active = Math.max(0, Math.min(index, state.options.length - 1));
    for (const [position, option] of Array.from(list?.children ?? []).entries())
      option.classList.toggle("table-page-active", position === active);
    picker.setAttribute("aria-activedescendant", `${listId}-${active}`);
    list?.children[active]?.scrollIntoView({ block: "nearest" });
  };
  const position = () => {
    if (!list) return;
    const box = picker.getBoundingClientRect();
    list.style.width = `${box.width}px`;
    list.style.left = `${Math.max(0, Math.min(box.left, window.innerWidth - box.width))}px`;
    list.style.top = `${Math.min(box.bottom + 4, window.innerHeight - list.offsetHeight)}px`;
  };
  const open = () => {
    if (list) return;
    list = document.createElement("div");
    list.id = listId;
    list.className = "table-page-list";
    list.setAttribute("role", "listbox");
    list.setAttribute("aria-label", "Select Field");
    list.innerHTML = state.options
      .map(
        (size, index) =>
          `<div id="${listId}-${index}" role="option" aria-posinset="${index + 1}" aria-setsize="${state.options.length}" ${size === state.pageSize ? 'aria-selected="true"' : ""}>${escape(size)}</div>`,
      )
      .join("");
    document.body.append(list);
    uninherit = inheritTableTheme(list, host);
    list.addEventListener("pointerdown", (event) => event.preventDefault());
    for (const [index, option] of Array.from(list.children).entries()) {
      option.addEventListener("mouseenter", () => markActive(index));
      option.addEventListener("click", () => select(index));
    }
    picker.setAttribute("aria-expanded", "true");
    markActive(state.options.indexOf(state.pageSize));
    position();
  };
  picker.onclick = () => (list ? close() : open());
  picker.onkeydown = (event) => {
    if (
      ["ArrowDown", "ArrowUp", "Home", "End", "Enter", " ", "Escape"].includes(
        event.key,
      )
    )
      event.preventDefault();
    if (event.key === "Escape") return close(true);
    if (event.key === "Tab") return close();
    if (["Enter", " "].includes(event.key))
      return list ? select(active) : open();
    if (["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) {
      if (!list) return open();
      markActive(
        event.key === "Home"
          ? 0
          : event.key === "End"
            ? state.options.length - 1
            : active + (event.key === "ArrowDown" ? 1 : -1),
      );
    } else if (/^\d$/.test(event.key)) {
      if (!list) open();
      const next = state.options.findIndex(
        (value, index) => index > active && String(value).startsWith(event.key),
      );
      markActive(
        next < 0
          ? state.options.findIndex((value) =>
              String(value).startsWith(event.key),
            )
          : next,
      );
    }
  };
  const outside = (event: PointerEvent) => {
    if (
      !picker.contains(event.target as Node) &&
      !list?.contains(event.target as Node)
    )
      close();
  };
  document.addEventListener("pointerdown", outside, true);
  window.addEventListener("resize", position);
  window.addEventListener("scroll", position, true);
  for (const button of host.querySelectorAll<HTMLButtonElement>("[data-page]"))
    button.onclick = () => {
      if (button.getAttribute("aria-disabled") === "true") return;
      actions.page(
        button.dataset.page === "first"
          ? 0
          : button.dataset.page === "last"
            ? pages - 1
            : page + (button.dataset.page === "next" ? 1 : -1),
      );
    };
  if (restoreFocus) picker.focus({ preventScroll: true });
  const dispose = () => {
    close();
    document.removeEventListener("pointerdown", outside, true);
    window.removeEventListener("resize", position);
    window.removeEventListener("scroll", position, true);
    mounts.delete(host);
  };
  mounts.set(host, dispose);
  return { dispose };
}
