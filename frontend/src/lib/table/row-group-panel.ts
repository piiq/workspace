import type { DataEngine, State } from "./engine";
import { columnAllowsGroup } from "./grid-columns";
import {
  bindGridDrag,
  clearRoleDropPreview,
  dragColumnVisibility,
  previewRoleDrop,
} from "./grid-drag";
import { gridIcon } from "./grid-icons";
import "./row-group-panel.css";
import { escape, toast } from "./ui";

export function mountRowGroupPanel(
  host: HTMLElement,
  engine: DataEngine,
  state: State,
  { changed }: { changed: () => Promise<void> },
) {
  host.classList.add("native-row-group-panel");
  host.setAttribute("role", "presentation");
  const change = () =>
    void changed().catch((error) => toast(String(error), true));
  const remove = (field: string) => {
    state.group = state.group.filter((value) => value !== field);
    state.hidden = state.hidden.filter((value) => value !== field);
    change();
  };
  const sort = (field: string, multiple = false) => {
    const current = state.sort.find((sort) => sort[0] === field)?.[1],
      next =
        current === "asc" ? "desc" : current === "desc" ? undefined : "asc";
    state.sort = multiple ? state.sort.filter((sort) => sort[0] !== field) : [];
    if (next) state.sort.push([field, next]);
    change();
  };
  const fields = (event: DragEvent): string[] => {
    try {
      const group = event.dataTransfer?.getData("application/x-openbb-columns");
      if (group) return JSON.parse(group);
    } catch {}
    return [event.dataTransfer?.getData("text/plain") ?? ""];
  };
  const drop = (event: DragEvent, index = state.group.length) => {
    event.preventDefault();
    event.stopPropagation();
    const position = host.querySelector<HTMLElement>(".native-row-group-list")!
      .dataset.dropIndex;
    pendingVisibility.clear();
    clearRoleDropPreview(list);
    const accepted = fields(event).filter((field) => {
      const column = engine.columns.find((column) => column.field === field);
      return column && columnAllowsGroup(column);
    });
    if (!accepted.length) return;
    const remaining = state.group.filter((field) => !accepted.includes(field));
    remaining.splice(
      Math.min(
        position !== undefined ? Number(position) : index,
        remaining.length,
      ),
      0,
      ...accepted,
    );
    state.group = remaining;
    for (const field of accepted)
      if (!state.hidden.includes(field)) state.hidden.push(field);
    change();
  };
  host.innerHTML = `${gridIcon("group")}<div class="native-row-group-list" role="${state.group.length ? "listbox" : "presentation"}" aria-label="Row Groups">${state.group.length ? "" : '<span class="native-row-group-hint">Drag here to set row groups</span>'}</div>`;
  const list = host.querySelector<HTMLElement>(".native-row-group-list")!,
    pendingVisibility = new Set<string>();
  for (const [index, field] of state.group.entries()) {
    const column = engine.columns.find((column) => column.field === field),
      direction = state.sort.find((sort) => sort[0] === field)?.[1],
      pill = document.createElement("span");
    pill.className = "native-row-group-pill";
    pill.setAttribute("role", "option");
    pill.setAttribute(
      "aria-label",
      `${column?.label ?? field}. Press ENTER to sort. Press DELETE to remove`,
    );
    pill.setAttribute("aria-posinset", String(index + 1));
    pill.setAttribute("aria-setsize", String(state.group.length));
    pill.tabIndex = 0;
    pill.draggable = true;
    pill.dataset.field = field;
    pill.innerHTML = `${gridIcon("grip")}<span class="native-row-group-label">${escape(column?.label ?? field)}</span>${direction ? gridIcon(direction) : ""}<button type="button" aria-label="Remove ${escape(column?.label ?? field)} from Row Groups">${gridIcon("cross")}</button>`;
    pill.querySelector("button")!.onclick = (event) => {
      event.stopPropagation();
      remove(field);
    };
    pill.onclick = (event) => sort(field, event.shiftKey);
    pill.onkeydown = (event) => {
      if (event.key === "Delete") {
        event.preventDefault();
        remove(field);
      }
      if (event.key === "Enter") {
        event.preventDefault();
        sort(field, event.shiftKey);
      }
      if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
        event.preventDefault();
        const next = index + (event.key === "ArrowRight" ? 1 : -1);
        if (next < 0 || next >= state.group.length) return;
        if (event.shiftKey) {
          const groups = [...state.group];
          groups.splice(index, 1);
          groups.splice(next, 0, field);
          state.group = groups;
          void changed()
            .then(() =>
              host
                .querySelector<HTMLElement>(
                  `.native-row-group-pill[data-field="${CSS.escape(field)}"]`,
                )
                ?.focus(),
            )
            .catch((error) => toast(String(error), true));
        } else (list.children[next] as HTMLElement)?.focus();
      }
    };
    pill.ondragstart = (event) => {
      event.dataTransfer?.setData("text/plain", field);
      event.dataTransfer?.setData(
        "application/x-openbb-columns",
        JSON.stringify([field]),
      );
    };
    pill.ondragover = (event) => event.preventDefault();
    pill.ondrop = (event) => drop(event, index);
    list.append(pill);
    let removed = false;
    bindGridDrag(
      pill.querySelector<HTMLElement>(".table-icon-grip") ??
        (pill.firstElementChild as HTMLElement),
      {
        scope: host.closest<HTMLElement>(".grid-frame") ?? host,
        label: column?.label ?? field,
        fields: [field],
        zone: "group",
        move: (point) => {
          if (!removed && !point.target?.closest(".native-row-group-panel")) {
            removed = true;
            state.group = state.group.filter((value) => value !== field);
            state.hidden = state.hidden.filter((value) => value !== field);
            change();
          }
          const zone = point.target?.closest<HTMLElement>(
            ".native-column-drop-section",
          )?.dataset.zone;
          return point.target?.closest(".native-row-group-panel") ||
            zone === "group"
            ? "group"
            : point.accepted
              ? "move"
              : "hide";
        },
      },
    );
  }
  host.ondragover = (event) => {
    const incoming = fields(event).filter((field) => {
      const column = engine.columns.find((column) => column.field === field);
      return column && columnAllowsGroup(column);
    });
    if (
      incoming.length ||
      (!event.dataTransfer?.getData("text/plain") &&
        event.dataTransfer?.types.includes("text/plain"))
    ) {
      event.preventDefault();
      const newlyHidden = incoming.filter(
        (field) =>
          !state.group.includes(field) && !pendingVisibility.has(field),
      );
      if (newlyHidden.length) {
        for (const field of newlyHidden) pendingVisibility.add(field);
        dragColumnVisibility(state, newlyHidden, false, host);
      }
      previewRoleDrop(
        list,
        event,
        incoming,
        (field) => {
          const pill = document.createElement("span");
          pill.className = "native-row-group-pill";
          pill.innerHTML = `${gridIcon("grip")}<span class="native-row-group-label">${escape(engine.columns.find((column) => column.field === field)?.label ?? field)}</span><button>${gridIcon("cross")}</button>`;
          return pill;
        },
        true,
      );
    }
  };
  host.ondragleave = (event) => {
    if (!host.contains(event.relatedTarget as Node)) {
      clearRoleDropPreview(list);
      if (pendingVisibility.size) {
        dragColumnVisibility(state, [...pendingVisibility], true, host);
        pendingVisibility.clear();
      }
    }
  };
  host.ondrop = (event) => drop(event);
}
