import "./context-menu.css";
import { gridIcon } from "./grid-icons";
import { menuTooltip } from "./grid-tooltip";
export function escapeHtml(value: unknown): string {
  return String(value ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!,
  );
}

const icons: Record<string, string> = {
  "ellipsis-icon": "vertical-ellipsis-icon",
  "expand-icon": "maximize-icon",
  "grid-icon": "grid-01",
  "settings-icon": "settings-01",
  "folder-icon": "folder-open",
  "save-icon": "clipboard-icon",
  "pause-icon": "pause",
  "code-icon": "tabler-file-type-sql",
};
export const icon = (id: string) =>
  id === "pause-icon"
    ? '<svg aria-hidden="true" viewBox="0 0 24 24"><rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/></svg>'
    : `<svg aria-hidden="true"><use href="/assets/icons/sprite.svg#${escapeHtml(icons[id] ?? id)}"></use></svg>`;
export const option = (value: string, label = value, selected = false) =>
  `<option value="${escapeHtml(value)}" ${selected ? "selected" : ""}>${escapeHtml(label)}</option>`;

import { toast as notify } from "sonner";
export function toast(message: string, error: boolean | "warning" = false) {
  notify[error === "warning" ? "warning" : error ? "error" : "success"](message);
}

export type MenuItem =
  | {
      label: string;
      tooltip?: string;
      action?: () => unknown;
      checked?: boolean;
      disabled?: boolean;
      icon?: string;
      nativeIcon?: string;
      shortcut?: string;
      children?: MenuItem[];
    }
  | "separator";
let menuController: AbortController | undefined;
let restoreMenuFocus: HTMLElement | null = null;
export function closeMenu(restoreFocus = false) {
  menuController?.abort();
  menuController = undefined;
  document.querySelectorAll(".popup-menu").forEach((el) => el.remove());
  if (restoreFocus) restoreMenuFocus?.focus({ preventScroll: true });
}
export function menu(
  items: MenuItem[],
  x: number,
  y: number,
  options?: { source?: HTMLElement },
) {
  closeMenu();
  restoreMenuFocus = document.activeElement as HTMLElement | null;
  const controller = new AbortController();
  menuController = controller;
  options?.source?.classList.add("native-context-open");
  controller.signal.addEventListener("abort", () =>
    options?.source?.classList.remove("native-context-open"),
  );
  const root = document.createElement("div");
  root.className = "popup-menu openbb-context-menu obb-dropdown-container";
  root.setAttribute("role", "menu");
  const pending = new Set<ReturnType<typeof setTimeout>>();
  controller.signal.addEventListener("abort", () => {
    for (const timer of pending) clearTimeout(timer);
  });
  const schedule = (run: () => void, delay: number) => {
    const timer = setTimeout(() => {
      pending.delete(timer);
      run();
    }, delay);
    pending.add(timer);
    return timer;
  };
  function populate(container: HTMLElement, entries: MenuItem[]) {
    const buttons: HTMLButtonElement[] = [];
    for (const item of entries) {
      if (item === "separator") {
        const separator = document.createElement("hr");
        separator.className = "obb-divider border-0";
        separator.setAttribute("role", "separator");
        container.append(separator);
        continue;
      }
      const wrapper = document.createElement("div");
      wrapper.className = "menu-item-wrap";
      const button = document.createElement("button");
      button.type = "button";
      button.className = "obb-dropdown-item";
      button.setAttribute(
        "role",
        item.checked !== undefined ? "menuitemcheckbox" : "menuitem",
      );
      if (item.checked) button.setAttribute("aria-checked", "true");
      button.setAttribute(
        "aria-label",
        item.shortcut ? `${item.label} ${item.shortcut}` : item.label,
      );
      button.setAttribute("aria-disabled", String(!!item.disabled));
      button.disabled = !!item.disabled;
      button.tabIndex = -1;
      button.innerHTML = `<span class="check">${item.checked ? icon("check") : item.nativeIcon ? gridIcon(item.nativeIcon) : item.icon && ["copy", "save"].includes(item.icon) ? icon(item.icon === "copy" ? "copy-03" : "download-icon") : item.icon && ["cut", "paste"].includes(item.icon) ? gridIcon(item.icon) : item.icon ? icon(item.icon) : item.label === "Copy with Headers" || item.label === "Copy with Group Headers" ? icon("copy-03") : item.label === "Export" ? icon("download-icon") : item.label === "CSV Export" || item.label === "Excel Export" ? icon("file-02") : ""}</span><span class="menu-label">${escapeHtml(item.label)}</span><span class="menu-shortcut">${escapeHtml(item.shortcut ?? "")}</span><span class="submenu-arrow">${item.children ? icon("chevron-right") : ""}</span>`;
      wrapper.append(button);
      buttons.push(button);
      if (item.tooltip && options?.source)
        menuTooltip(wrapper, item.tooltip, options.source, controller.signal);
      let submenu: HTMLElement | undefined;
      let openTimer: ReturnType<typeof setTimeout> | undefined;
      let closeTimer: ReturnType<typeof setTimeout> | undefined;
      const close = () => {
        clearTimeout(openTimer);
        wrapper.classList.remove("submenu-open");
        button.setAttribute("aria-expanded", "false");
      };
      const open = (focus = false) => {
        if (!submenu || item.disabled) return;
        clearTimeout(closeTimer);
        for (const other of container.querySelectorAll<HTMLElement>(
          ":scope > .menu-item-wrap.submenu-open",
        ))
          if (other !== wrapper) {
            other.classList.remove("submenu-open");
            other.querySelector("button")?.setAttribute("aria-expanded", "false");
          }
        wrapper.classList.add("submenu-open");
        button.setAttribute("aria-expanded", "true");
        submenu.style.left = "";
        submenu.style.right = "";
        submenu.style.top = "0px";
        const rect = submenu.getBoundingClientRect();
        if (rect.right > innerWidth - 4) {
          submenu.style.left = "auto";
          submenu.style.right = "calc(100% - 2px)";
        }
        if (rect.bottom > innerHeight - 4)
          submenu.style.top = `${-(rect.bottom - innerHeight + 4)}px`;
        if (focus)
          submenu
            .querySelector<HTMLButtonElement>(
              ":scope > .menu-item-wrap > button:not(:disabled)",
            )
            ?.focus();
      };
      if (item.children) {
        submenu = document.createElement("div");
        submenu.className = "submenu openbb-context-submenu obb-dropdown-container";
        submenu.setAttribute("role", "menu");
        submenu.setAttribute("aria-label", item.label);
        populate(submenu, item.children);
        wrapper.append(submenu);
        button.setAttribute("aria-haspopup", "menu");
        button.setAttribute("aria-expanded", "false");
      }
      button.onclick = () => {
        if (item.disabled) return;
        if (submenu) {
          open(true);
          return;
        }
        closeMenu();
        try {
          Promise.resolve(item.action?.()).catch((error) => toast(String(error), true));
        } catch (error) {
          toast(String(error), true);
        }
      };
      wrapper.onpointerenter = () => {
        clearTimeout(closeTimer);
        if (item.disabled) return;
        button.focus({ preventScroll: true });
        if (submenu) openTimer = schedule(() => open(), 300);
        else
          for (const other of container.querySelectorAll<HTMLElement>(
            ":scope > .menu-item-wrap.submenu-open",
          )) {
            other.classList.remove("submenu-open");
            other.querySelector("button")?.setAttribute("aria-expanded", "false");
          }
      };
      wrapper.onpointerleave = () => {
        clearTimeout(openTimer);
        if (submenu) closeTimer = schedule(close, 80);
      };
      button.onkeydown = (event) => {
        if (event.key === "ArrowRight" && submenu) {
          event.preventDefault();
          event.stopPropagation();
          open(true);
        }
        if (event.key === "ArrowLeft" && container !== root) {
          event.preventDefault();
          event.stopPropagation();
          const owner = container.parentElement!;
          owner.classList.remove("submenu-open");
          const parent = owner.querySelector<HTMLButtonElement>(":scope > button")!;
          parent.setAttribute("aria-expanded", "false");
          parent.focus();
        }
        if (["ArrowUp", "ArrowDown", "Home", "End"].includes(event.key)) {
          event.preventDefault();
          event.stopPropagation();
          const enabled = buttons.filter((button) => !button.disabled);
          const index = enabled.indexOf(button);
          enabled[
            event.key === "Home"
              ? 0
              : event.key === "End"
                ? enabled.length - 1
                : (index + (event.key === "ArrowDown" ? 1 : enabled.length - 1)) %
                  enabled.length
          ]?.focus();
        }
        if (event.key === "Escape" || event.key === "Tab") {
          event.preventDefault();
          event.stopPropagation();
          closeMenu(true);
        }
      };
      container.append(wrapper);
    }
  }
  populate(root, items);
  document.body.append(root);
  root.style.left = `${Math.max(4, Math.min(x, innerWidth - root.offsetWidth - 8))}px`;
  root.style.top = `${Math.max(4, Math.min(y, innerHeight - root.offsetHeight - 8))}px`;
  root
    .querySelector<HTMLButtonElement>(
      ":scope > .menu-item-wrap > button:not(:disabled)",
    )
    ?.focus({ preventScroll: true });
  document.addEventListener(
    "pointerdown",
    (event) => {
      if (!root.contains(event.target as Node)) closeMenu();
    },
    { signal: controller.signal },
  );
  document.addEventListener(
    "keydown",
    (event) => {
      if (event.key === "Escape") closeMenu(true);
    },
    { signal: controller.signal },
  );
  window.addEventListener("resize", () => closeMenu(), {
    signal: controller.signal,
  });
}

export function download(data: BlobPart, filename: string, mime = "text/plain") {
  const url = URL.createObjectURL(new Blob([data], { type: mime }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
